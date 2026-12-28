/**
 * Phase 7f: one path through the whole stack, not the per-phase pieces this track already tests in
 * isolation (engageWebsitePush/PushDispatch/PushCampaigns.integration.test.ts). Those files are thorough on
 * their own layer, but no existing test ever runs the SDK's *actual bundled* pushSubscribe command against a
 * *real* server — engageWebsitePushCampaigns.integration.test.ts's own "end to end" test hand-crafts the
 * subscribe request body directly over HTTP (shaped like the SDK's, not issued by it), and
 * sdk/src/push.test.ts drives the real bundle but against a fully faked fetch handler, never a real server.
 * This file closes that seam: `sdk/src/runtime.ts`, built here with the exact esbuild options
 * client/scripts/build-sdk.mjs uses (only the API origin differs — see buildRuntime below), runs inside
 * jsdom and issues its own real HTTP requests at the real engage router, backed by real Postgres.
 *
 * What this still cannot exercise, and why: a real browser's Push API. jsdom has no ServiceWorkerRegistration
 * or PushManager, so `navigator.serviceWorker.register` and `registration.pushManager.subscribe` are stubbed
 * here exactly as sdk/src/push.test.ts already stubs them for the same reason — a genuine
 * `PushManager.subscribe()` call reaches live push-service infrastructure (FCM, Mozilla, Apple), which a CI
 * run must not depend on or contact. The architecture doc's own testing strategy (§12) chose jsdom plus
 * stubbed browser globals over a real-browser harness for exactly this reason; this file follows the same
 * choice for the one piece a real browser would add. See
 * docs/engagement-platform/website-push-architecture.md §14e for the manual walkthrough that covers that
 * remaining, deliberately-unscripted gap.
 *
 * Everything downstream of the stub is real: the actual HTTP handler (push.ts), the actual envelope
 * encryption and storage, the actual campaign/audience code (pushCampaigns.ts), and the actual dispatch job
 * (pushDispatch.ts) with only the outbound web-push network call swapped out (pushDispatchDeps.sendWebPush)
 * — the same substitution every other phase's own tests make, since a real send would otherwise require
 * live internet access to a push service in CI.
 *
 * Run: ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/engage_scratch npx vitest run src/__tests__/engage/engageWebsitePushE2E.integration.test.ts
 */
import { execFileSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM, type DOMWindow } from 'jsdom';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { takePushDispatchTurn } from './helpers/pushDispatchTurn.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';
import { clearWebsiteLimits } from '../../engage/website/limits.js';
import { decryptPushSubscription } from '../../engage/crypto.js';
import { pushDispatchDeps, runPushDispatch } from '../../engage/website/pushDispatch.js';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const TEXT = 'Subscribe to notifications from this shop.';

/**
 * Bundles the real sdk/src/runtime.ts with the same esbuild options client/scripts/build-sdk.mjs uses
 * (bundle, iife, browser, es2018), except `__MESSIGN_API_ORIGIN__` points at this test's own ephemeral
 * server rather than the baked-in production/dev origin a real build would choose — there is no other way
 * to make the built artifact talk to a port that is only known once the test server has already started.
 * `__MESSIGN_POPUP_CHUNK__` (Phase 8C) must also be defined, as the real build does, or the bundle throws
 * a ReferenceError on evaluation; this test never calls the `popups` command, so a stable placeholder
 * filename (not a real, fetchable chunk) is enough.
 */
function buildRuntime(apiOrigin: string): string {
  return execFileSync('npx', [
    '--no-install', 'esbuild', 'sdk/src/runtime.ts',
    '--bundle', '--format=iife', '--platform=browser', '--target=es2018',
    `--define:__MESSIGN_API_ORIGIN__=${JSON.stringify(apiOrigin)}`,
    `--define:__MESSIGN_SDK_MAJOR__=${JSON.stringify('v1')}`,
    `--define:__MESSIGN_POPUP_CHUNK__=${JSON.stringify('messign-popups.test.js')}`,
  ], { cwd: repoRoot, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
}

/**
 * The loader snippet a tenant actually embeds, inlined here rather than read from
 * `client/public/sdk/v1/loader.js`: that file is a build artifact (`npm run build --workspace=sdk`), not
 * something committed or guaranteed to exist before this test runs in CI, and `client/scripts/
 * build-sdk.mjs`'s own `loaderSource()` is a small, stable template — reproduced verbatim here rather than
 * depending on a separate build step having already populated the client package's output directory. The
 * `runtimeFile` name only ever becomes the `src` of a dynamically created `<script>` this test's own
 * `appendChild` override intercepts before any real request happens, so its exact value doesn't matter.
 */
function loaderSource(runtimeFile: string): string {
  return `(function (script) {
  "use strict";
  var RUNTIME = ${JSON.stringify(runtimeFile)};
  var w = window;
  function stub() {
    (stub.q = stub.q || []).push([].slice.call(arguments));
  }
  if (typeof w.Messign !== "function") {
    stub.q = [];
    w.Messign = stub;
  }
  var key = script && script.getAttribute && script.getAttribute("data-site-key");
  if (typeof key === "string") key = key.trim();
  if (key) w.Messign("init", { siteKey: key });
  if (w.__messignLoaderV1) return;
  w.__messignLoaderV1 = true;
  var base = (script && script.src) || "https://www.messign.com/sdk/v1/loader.js";
  var el = document.createElement("script");
  el.async = true;
  el.src = new URL(RUNTIME, base).href;
  el.setAttribute("data-messign-runtime", "1");
  (document.head || document.documentElement).appendChild(el);
})(document.currentScript);
`;
}

interface Page { window: DOMWindow }

/** A fake PushSubscription, mirroring sdk/src/push.test.ts's fakeSubscription(). The endpoint is a real
 * push-service host so the server's own SSRF allowlist (exercised for real, not mocked, by this page's
 * real HTTP request) accepts it. */
function fakeSubscription(endpoint: string): Record<string, unknown> {
  return {
    endpoint,
    toJSON: () => ({ endpoint, keys: { p256dh: 'p256dh-value', auth: 'auth-value' } }),
    unsubscribe: async () => true,
  };
}

/** Opens a jsdom page at `origin` running the real bundled runtime, with `window.fetch` forwarded to the
 * real Node `fetch` (not a stub handler) against the real server — the one thing a real browser does that
 * this harness must do by hand is attach an `Origin` header to every cross-origin request; jsdom's own
 * networking stack is bypassed entirely here, so nothing does that for us. Only the genuinely
 * browser-native Push primitives (serviceWorker.register, Notification, PushManager) are stubbed. */
function openPage(origin: string, siteKey: string, runtime: string, pushEndpoint: string): Page {
  const loader = loaderSource('messign.e2e-test.js');
  const html = `<!DOCTYPE html><body><script data-site-key="${siteKey}">__LOADER__</script></body>`.split('__LOADER__').join(loader);
  const dom = new JSDOM(html, {
    url: `${origin}/`,
    runScripts: 'dangerously',
    beforeParse(window) {
      window.setTimeout = globalThis.setTimeout.bind(globalThis);
      window.clearTimeout = globalThis.clearTimeout.bind(globalThis);
      const cryptoHost = window as unknown as { crypto?: { randomUUID?: () => string } };
      if (typeof cryptoHost.crypto?.randomUUID !== 'function') {
        Object.defineProperty(window, 'crypto', { configurable: true, value: globalThis.crypto });
      }
      window.fetch = async (input: string | URL, init?: RequestInit) => {
        const headers = new Headers(init?.headers);
        if (!headers.has('origin')) headers.set('origin', origin);
        // jsdom's AbortController/AbortSignal live in jsdom's own realm; Node's real fetch rejects a
        // signal that isn't `instanceof` ITS OWN AbortSignal class. The request to a local test server
        // finishes well inside any real timeout, so dropping the (incompatible) signal costs nothing here.
        const { signal: _signal, ...rest } = init ?? {};
        return globalThis.fetch(input, { ...rest, headers });
      };

      let currentSubscription: Record<string, unknown> | null = null;
      const pushManager = {
        getSubscription: async () => currentSubscription,
        subscribe: async () => {
          currentSubscription = fakeSubscription(pushEndpoint);
          return currentSubscription;
        },
      };
      // Messign's own place on the shop's site, with its notification file running there (ADR-053).
      const registration = { pushManager, scope: `${window.location.origin}/messign-push/`, active: { scriptURL: `${window.location.origin}/messign-push-sw.js`, state: 'activated' } };
      Object.defineProperty(window.navigator, 'serviceWorker', {
        configurable: true,
        value: {
          register: async () => registration,
          ready: Promise.resolve(registration),
          getRegistration: async () => (currentSubscription ? registration : undefined),
        },
      });
      Object.defineProperty(window, 'Notification', {
        configurable: true,
        value: { permission: 'granted', requestPermission: async () => 'granted' },
      });
      Object.defineProperty(window, 'PushManager', { configurable: true, value: function PushManager() { /* stub */ } });

      // The loader downloads the hashed runtime file from the API origin; inline the one we just built
      // instead, the same substitution sdk/src/push.test.ts's own harness makes.
      const original: (node: unknown) => unknown = window.Element.prototype.appendChild;
      window.Element.prototype.appendChild = function append(this: unknown, node: Record<string, unknown>): unknown {
        if (node.nodeType === 1 && typeof node.getAttribute === 'function' && node.getAttribute('data-messign-runtime') === '1') {
          (node.removeAttribute as (name: string) => void)('src');
          const result = original.call(this, node);
          const inline = window.document.createElement('script');
          inline.textContent = runtime;
          original.call(window.document.body, inline);
          return result;
        }
        return original.call(this, node);
      };
    },
  });
  return { window: dom.window };
}

function messign(page: Page): (...args: unknown[]) => void {
  return (page.window as unknown as { Messign: (...args: unknown[]) => void }).Messign;
}

describe.skipIf(!adminUrl)('website push, end to end across the whole stack (real Postgres, real HTTP, the real SDK bundle)', () => {
  takePushDispatchTurn();
  let f: TenancyFixture;
  let app: TestApp;
  let runtime: string;
  const master = randomBytes(32).toString('hex');
  const real = pushDispatchDeps.sendWebPush;
  const u = () => Math.random().toString(36).slice(2, 10);
  const GOOD_ENDPOINT = () => `https://fcm.googleapis.com/fcm/send/${u()}${u()}`;

  interface Tn { org: string; admin: string }
  interface Inst { origin: string; id: string; siteKey: string; version: number }

  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`E2E ${u()}`);
    await f.admin.query('UPDATE engage.tenant_settings SET send_enabled = true WHERE organization_id = $1', [t.organization.id]);
    return { org: t.organization.id, admin: token(t.admin.authUserId, t.organization.id) };
  }

  async function install(t: Tn): Promise<Inst> {
    const origin = `https://shop-${u()}.example.com`;
    const created = await app.http('/website/installations', { token: t.admin, body: { origin, environment: 'production', label: 'Shop' } });
    expect(created.status).toBe(201);
    const id = String(created.json.id);
    await f.admin.query(
      `UPDATE engage.website_installations
          SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days',
              push_quiet_start = NULL, push_quiet_end = NULL -- or these tests fail at night
        WHERE organization_id = $1 AND id = $2`, [t.org, id]);
    expect((await app.http(`/website/installations/${id}/activate`, { token: t.admin, body: {} })).status).toBe(200);
    expect((await app.http(`/website/installations/${id}/mode`, { token: t.admin, method: 'PUT', body: { mode: 'live' } })).status).toBe(200);
    const key = await app.http(`/website/installations/${id}/keys`, { token: t.admin, body: {} });
    expect(key.status).toBe(201);
    const draft = await app.http(`/website/installations/${id}/consent-policy`, {
      token: t.admin, method: 'PUT', body: { policyText: TEXT, categories: ['essential', 'website_marketing'] },
    });
    expect(draft.status).toBe(200);
    const published = await app.http(`/website/installations/${id}/consent-policy/publish`, { token: t.admin, body: {} });
    expect(published.status).toBe(200);
    return { origin, id, siteKey: String(key.json.siteKey), version: Number((published.json as { published?: { version: number } }).published?.version) };
  }

  async function callPublic(method: string, path: string, origin: string, siteKey: string, body?: unknown) {
    const headers: Record<string, string> = { origin, 'x-site-key': siteKey };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const r = await fetch(`${app.baseUrl}/website/v1${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    const text = await r.text();
    let json: Record<string, unknown> = {};
    try { json = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { /* not JSON */ }
    return { status: r.status, json };
  }

  /** Grants marketing consent and creates a visitor over real HTTP — this track's already-proven path
   * (engageWebsitePush/PushCampaigns.integration.test.ts both do the same) — then seeds the jsdom page's
   * localStorage with those real values in the exact shape sdk/src/runtime.ts's own storage readers expect
   * (the same shape sdk/src/push.test.ts's grantConsent/storeVisitor helpers use, but with real values a
   * real server actually issued, not fixtures). This is the handoff point: everything before it is the
   * already-tested consent/visitor path; everything after it, starting with pushSubscribe, is new ground. */
  async function seedRealConsentAndVisitor(inst: Inst, page: Page, marketing: boolean): Promise<void> {
    const clientConsentId = randomUUID();
    const consented = await callPublic('POST', '/consent', inst.origin, inst.siteKey, {
      requestId: randomUUID(), clientConsentId, policyVersion: inst.version,
      choices: [{ category: 'essential', decision: 'granted' }, { category: 'website_marketing', decision: marketing ? 'granted' : 'denied' }],
    });
    expect(consented.status).toBe(200);
    const visitor = await callPublic('POST', '/visitors', inst.origin, inst.siteKey, { creationId: randomUUID(), receiptId: consented.json.receiptId });
    expect(visitor.status).toBe(201);

    const prefix = inst.siteKey.slice(0, 12);
    const consentKey = `msdk:v1:consent:${encodeURIComponent(inst.origin)}:${prefix}`;
    const visitorKey = `msdk:v1:visitor:${encodeURIComponent(inst.origin)}:${prefix}`;
    const future = '2099-01-01T00:00:00.000Z';
    page.window.localStorage.setItem(consentKey, JSON.stringify({
      v: 1, clientConsentId, policyVersion: inst.version,
      decisions: { essential: 'granted', website_marketing: marketing ? 'granted' : 'denied' },
      pending: null, receiptId: consented.json.receiptId, recordedAt: future, previous: null,
    }));
    page.window.localStorage.setItem(visitorKey, JSON.stringify({
      v: 1, state: 'stored', creationId: randomUUID(), visitorToken: visitor.json.visitorToken, expiresAt: future,
    }));
  }

  beforeAll(async () => {
    process.env.SEND_MODE = 'live';
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    process.env.WEBSITE_VISITOR_ISSUANCE = 'on';
    process.env.ENGAGE_MASTER_KEY = master;
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    process.env.ENGAGE_VAPID_SUBJECT = 'mailto:test@example.com';
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
    f = await setupTenancyFixture();
    app = await startEngageApp();
    runtime = buildRuntime(new URL(app.baseUrl).origin);
  }, 120_000);
  afterAll(async () => {
    delete process.env.SEND_MODE;
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    delete process.env.WEBSITE_VISITOR_ISSUANCE;
    delete process.env.ENGAGE_MASTER_KEY;
    delete process.env.ENGAGE_MASTER_KEY_ID;
    delete process.env.ENGAGE_VAPID_SUBJECT;
    await app?.close();
    await f?.teardown();
  });
  beforeEach(() => { clearWebsiteLimits(); });
  afterEach(() => { pushDispatchDeps.sendWebPush = real; });

  it('the real SDK bundle subscribes against the real server, and a real campaign reaches it through real dispatch', async () => {
    const t = await tenant();
    const inst = await install(t);
    const endpoint = GOOD_ENDPOINT();
    const page = openPage(inst.origin, inst.siteKey, runtime, endpoint);
    await seedRealConsentAndVisitor(inst, page, true);

    const outcome = await new Promise((resolve) => { messign(page)('pushSubscribe', { onResult: resolve }); });
    expect(outcome).toBe('subscribed');

    // The subscription the real server stored, encrypted, from the real SDK's real request.
    const row = await f.admin.query<{ id: string; status: string; endpoint_hash: string; secret_ciphertext: Buffer; key_id: string; visitor_id: string }>(
      `SELECT id, status, endpoint_hash, secret_ciphertext, key_id, visitor_id FROM engage.website_push_subscriptions WHERE installation_id = $1`,
      [inst.id],
    );
    expect(row.rows).toHaveLength(1);
    expect(row.rows[0]!.status).toBe('active');
    // Never the raw endpoint in the clear (architecture doc §10) — only its hash is indexable.
    const text = row.rows[0]!.secret_ciphertext.toString('latin1');
    expect(text.includes(endpoint)).toBe(false);
    const decrypted = decryptPushSubscription(row.rows[0]!.secret_ciphertext, row.rows[0]!.key_id, {
      organizationId: t.org, installationId: inst.id, visitorId: row.rows[0]!.visitor_id,
    });
    expect(decrypted).toEqual({ endpoint, p256dh: 'p256dh-value', auth: 'auth-value' });

    const campaign = await app.http(`/website/installations/${inst.id}/push-campaigns`, { token: t.admin, body: { name: 'E2E', title: 'Hello' } });
    expect(campaign.status).toBe(201);
    expect(campaign.json.recipientsQueued).toBe(1);
    const campaignId = (campaign.json.campaign as Record<string, unknown>).id as string;

    pushDispatchDeps.sendWebPush = async () => ({ statusCode: 201, body: '', headers: {} });
    await runPushDispatch();

    const send = await f.admin.query<{ status: string }>(
      `SELECT status FROM engage.website_push_sends WHERE campaign_id = $1 AND subscription_id = $2`, [campaignId, row.rows[0]!.id],
    );
    expect(send.rows[0]!.status).toBe('accepted');
    const events = await f.admin.query(`SELECT name FROM engage.website_events WHERE installation_id = $1 AND name = 'push_delivered'`, [inst.id]);
    expect(events.rows).toHaveLength(1);
  }, 30_000);

  it('the real SDK bundle reports consent_required against the real server when marketing consent was never granted', async () => {
    const t = await tenant();
    const inst = await install(t);
    const page = openPage(inst.origin, inst.siteKey, runtime, GOOD_ENDPOINT());
    await seedRealConsentAndVisitor(inst, page, false);

    const outcome = await new Promise((resolve) => { messign(page)('pushSubscribe', { onResult: resolve }); });
    expect(outcome).toBe('consent_required');

    const row = await f.admin.query(`SELECT 1 FROM engage.website_push_subscriptions WHERE installation_id = $1`, [inst.id]);
    expect(row.rowCount).toBe(0);
  }, 30_000);
});
