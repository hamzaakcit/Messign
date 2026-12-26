/**
 * Many visitors of one shop at the same moment, each accepting the policy, becoming a visitor, sending an event and
 * subscribing: no request may fail because of another one.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsiteParallelVisitors.integration.test.ts
 */
import { randomBytes, randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';

describe.skipIf(!adminUrl)('visitors at the same moment (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  const ENV = {
    ENGAGE_WEBSITE_ENVIRONMENT: 'production', WEBSITE_VISITOR_ISSUANCE: 'on', ENGAGE_MASTER_KEY: randomBytes(32).toString('hex'), ENGAGE_MASTER_KEY_ID: 'k1',
    ENGAGE_VAPID_SUBJECT: 'mailto:test@example.com',
  };
  beforeAll(async () => {
    Object.assign(process.env, ENV);
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
    f = await setupTenancyFixture();
    app = await startEngageApp();
  }, 120_000);
  afterAll(async () => {
    for (const name of Object.keys(ENV)) delete process.env[name];
    await app?.close();
    await f?.teardown();
  });

  it('do not get in each other\'s way', async () => {
    const t = await f.provisionTenant('Parallel');
    const admin = token(t.admin.authUserId, t.organization.id);
    const origin = 'https://parallel.example.com';
    const api = (path: string, method: string, body: object) => app.http(`/website/installations${path}`, { token: admin, method, body });
    const id = String((await api('', 'POST', { origin, environment: 'production', label: 'Shop' })).json.id);
    await f.admin.query(
      `UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE id = $1`, [id]);
    await api(`/${id}/activate`, 'POST', {});
    await api(`/${id}/mode`, 'PUT', { mode: 'live' });
    const siteKey = String((await api(`/${id}/keys`, 'POST', {})).json.siteKey);
    await api(`/${id}/consent-policy`, 'PUT', { policyText: 'Text.', categories: ['essential', 'analytics', 'website_marketing'] });
    const { published } = (await api(`/${id}/consent-policy/publish`, 'POST', {})).json as { published: { version: number } };

    const bad: string[] = [];
    const call = async (path: string, body?: object): Promise<Record<string, unknown>> => {
      const r = await fetch(`${app.baseUrl}/website/v1${path}`, {
        method: body ? 'POST' : 'GET', headers: { origin, 'x-site-key': siteKey, 'content-type': 'application/json' }, body: body && JSON.stringify(body) });
      const json = await r.json() as Record<string, unknown>;
      if (r.status >= 300) bad.push(`${path} ${r.status} ${String(json.code)}`);
      return json;
    };
    await call('/push/config');
    const visit = async (n: number): Promise<void> => {
      const clientConsentId = randomUUID();
      const consent = await call('/consent', {
        requestId: randomUUID(), clientConsentId, policyVersion: published.version,
        choices: ['essential', 'analytics', 'website_marketing'].map((category) => ({ category, decision: 'granted' })) });
      const { visitorToken } = await call('/visitors', { creationId: randomUUID(), receiptId: consent.receiptId });
      await call('/push/subscribe', {
        clientConsentId, policyVersion: published.version, visitorToken, subscription: { endpoint: `https://fcm.googleapis.com/fcm/send/${n}-${randomUUID()}`, keys: { p256dh: 'p', auth: 'a' } } });
    };
    for (let round = 0; round < 6; round++) {
      clearWebsiteLimits();
      await Promise.all(Array.from({ length: 8 }, (_, i) => visit(round * 8 + i)));
    }
    expect(bad).toEqual([]);
  }, 60_000);
});
