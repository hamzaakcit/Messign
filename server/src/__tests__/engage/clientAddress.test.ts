/**
 * Who a request limit counts. Behind Railway `req.ip` is one of Railway's own addresses, the same for every visitor, so
 * the limits must use the address its edge writes into `X-Real-IP` (ADR-038).
 */
import express from 'express';
import type { AddressInfo } from 'node:net';
import type { RequestHandler } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createFloodLimiter, createApiLimiter, createLoginLimiter, PRODUCTION_LIMITS } from '../../middleware/apiRateLimit.js';
import { clientAddress } from '../../engage/clientAddress.js';
import { engageIpRateLimit } from '../../engage/rateLimit.js';
import { handleWebsitePreflight, WEBSITE_PUSH_CLICK_PATH } from '../../engage/website/publicCors.js';
import { clearWebsiteLimits, optionsIpLimit } from '../../engage/website/limits.js';

const AYSE = '198.51.100.7';
const MEHMET = '203.0.113.9';
const closers: Array<() => void> = [];

beforeEach(() => { vi.stubEnv('NODE_ENV', 'production'); clearWebsiteLimits(); });
afterEach(() => { vi.unstubAllEnvs(); closers.splice(0).forEach((close) => close()); });

/** A server set up like index.ts. Every call arrives through the same proxy address, as on Railway. */
async function start(handler: RequestHandler): Promise<(visitor: string, method?: string) => Promise<number>> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(handler);
  app.use((_req, res) => void res.json({ ok: true }));
  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  closers.push(() => server.close());
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${WEBSITE_PUSH_CLICK_PATH}`;
  return async (visitor, method = 'GET') =>
    (await fetch(url, { method, headers: { 'x-real-ip': visitor, 'x-forwarded-for': `${visitor}, 100.64.0.3` } })).status;
}

async function allowedBeforeRefusal(call: () => Promise<number>, tries: number): Promise<number> {
  const codes = await Promise.all(Array.from({ length: tries }, call));
  return codes.filter((code) => code !== 429).length;
}

describe('clientAddress', () => {
  const req = (real: unknown, ip: string | undefined = '100.64.0.3'): Parameters<typeof clientAddress>[0] =>
    ({ ip, headers: { 'x-real-ip': real as string } });

  it('is the address the edge wrote, not the proxy in between', () => {
    expect(clientAddress(req(AYSE))).toBe(AYSE);
    expect(clientAddress(req('2001:db8::7'))).toBe('2001:db8::7');
    expect(clientAddress(req(`::ffff:${AYSE}`))).toBe(AYSE);
  });

  it('falls back when the header is missing or is not an address', () => {
    for (const bad of [undefined, '', 'me', `${AYSE}, ${MEHMET}`, [AYSE, MEHMET]]) expect(clientAddress(req(bad)), String(bad)).toBe('100.64.0.3');
    expect(clientAddress({ ip: undefined })).toBe('unknown');
  });

  it('ignores the header outside production, where anyone could have written it', () => {
    vi.stubEnv('NODE_ENV', 'development');
    expect(clientAddress(req(AYSE))).toBe('100.64.0.3');
  });
});

describe('two visitors who arrive through the same proxy', () => {
  it('each have their own sign-in tries', async () => {
    const call = await start(createLoginLimiter(false));
    expect(await allowedBeforeRefusal(() => call(AYSE), 12)).toBe(10);
    expect(await call(MEHMET)).toBe(200);
  });

  it('the number of the browser tests changes nothing in production', async () => {
    vi.stubEnv('E2E_LOGIN_LIMIT', '12');
    const live = await start(createLoginLimiter(false));
    expect(await allowedBeforeRefusal(() => live(AYSE), 14)).toBe(10);
    const tests = await start(createLoginLimiter(true));
    expect(await allowedBeforeRefusal(() => tests(AYSE), 14)).toBe(12);
  });

  it('each have their own bucket in the general limits', async () => {
    for (const limiter of [createFloodLimiter({ ...PRODUCTION_LIMITS, flood: 3 }), createApiLimiter({ ...PRODUCTION_LIMITS, anonymous: 3 })]) {
      const call = await start((req, res, next) => { req.originalUrl = '/api/auth/me'; limiter(req, res, next); });
      expect(await allowedBeforeRefusal(() => call(AYSE), 5)).toBe(3);
      expect(await call(MEHMET)).toBe(200);
    }
  });

  it('each have their own bucket in the engage limit', async () => {
    const call = await start(engageIpRateLimit);
    expect(await allowedBeforeRefusal(() => call(AYSE), 610)).toBe(600);
    expect(await call(MEHMET)).toBe(200);
  });

  it('each have their own preflights on the public website paths, and room for a shared address', async () => {
    const call = await start((req, res, next) => void (req.method === 'OPTIONS' ? handleWebsitePreflight(req, res) : next()));
    // Seven for a new visitor's browser. One office or mobile address may hold dozens of them in a minute.
    expect(optionsIpLimit()).toBeGreaterThanOrEqual(7 * 50);
    vi.stubEnv('ENGAGE_WEBSITE_OPTIONS_PER_IP', '30');
    expect(await allowedBeforeRefusal(() => call(AYSE, 'OPTIONS'), 40)).toBe(30);
    expect(await call(MEHMET, 'OPTIONS')).toBe(204);
  });
});
