/**
 * Every route that takes a journey, a segment or a pop-up design refuses a request of almost 1 MB of nesting with one
 * message (WP-31f), on real Postgres and the real HTTP stack with the server's own body parser.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@127.0.0.1:5432/scratch npx vitest run src/__tests__/engage/engageNestedInput.integration.test.ts
 */
import { randomBytes } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';

const DEEP = 'conditions may nest at most 4 levels';
/*
 * The bodies are written as text: an object nested this deeply cannot be serialised again. Each is almost the 1 MB that a
 * request may have. A body is `{...fields, "<key>": <deep value>}`.
 */
const ROOM = 1024 * 1024 - 2048;
const repeated = (open: string, inner: string, close: string): string => {
  const n = Math.floor(ROOM / (open.length + close.length));
  return `${open.repeat(n)}${inner}${close.repeat(n)}`;
};
const notChain = repeated('{"not":', '{}', '}');
const journeyDefinition = `{"trigger":{"type":"event","event":"cart_updated","filter":${notChain}},"steps":[{"id":"e","type":"exit"}]}`;
const segmentDefinition = `{"where":${notChain}}`;
const design = `{"schemaVersion":"popup-v1","root":${repeated('{"id":"c","type":"container","props":{},"children":[', '', ']}')}}`;
const withDeep = (key: string, deep: string, fields: Record<string, unknown> = {}) =>
  `{${Object.entries(fields).map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)},`).join('')}${JSON.stringify(key)}:${deep}}`;

describe.skipIf(!adminUrl)('deeply nested input over HTTP', () => {
  let f: TenancyFixture;
  let app: TestApp;
  let admin: string;
  let org: string;

  beforeAll(async () => {
    process.env.ENGAGE_WEBSITE_ENVIRONMENT = 'production';
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex');
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    f = await setupTenancyFixture();
    app = await startEngageApp();
    const t = await f.provisionTenant(`Deep ${randomBytes(4).toString('hex')}`);
    org = t.organization.id;
    admin = token(t.admin.authUserId, org);
  }, 120_000);
  afterAll(async () => {
    delete process.env.ENGAGE_WEBSITE_ENVIRONMENT;
    delete process.env.ENGAGE_MASTER_KEY;
    delete process.env.ENGAGE_MASTER_KEY_ID;
    await app?.close();
    await f?.teardown();
  });

  const post = (path: string, body: unknown) => app.http(path, { token: admin, body });
  const send = async (path: string, text: string, method = 'POST') => {
    expect(text.length).toBeGreaterThan(0.99 * ROOM);
    const r = await fetch(app.baseUrl + path, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${admin}` }, body: text });
    return { status: r.status, json: await r.json() as Record<string, unknown> };
  };
  const journeyIssue = [{ path: `trigger.filter${'.not'.repeat(4)}`, message: DEEP }];
  const segmentIssue = [{ path: `where${'.not'.repeat(4)}`, message: DEEP }];

  it('journeys: check, create and new version', async () => {
    const checked = await send('/journeys/validate', withDeep('definition', journeyDefinition));
    expect(checked.status).toBe(200);
    expect(checked.json).toEqual({ ok: false, errors: journeyIssue });

    const refused = await send('/journeys', withDeep('definition', journeyDefinition, { key: 'deep', name: 'Deep' }));
    expect(refused.status).toBe(400);
    expect(refused.json.issues).toEqual(journeyIssue);

    const made = await post('/journeys', { key: 'flat', name: 'Flat', definition: { trigger: { type: 'api' }, steps: [{ id: 'e', type: 'exit' }] } });
    expect(made.status).toBe(201);
    const version = await send(`/journeys/${(made.json.journey as { id: string }).id}/versions`, withDeep('definition', journeyDefinition));
    expect(version.status).toBe(400);
    expect(version.json.issues).toEqual(journeyIssue);
  });

  it('segments: preview, create and new version', async () => {
    for (const [path, body] of [
      ['/segments/preview', withDeep('definition', segmentDefinition)],
      ['/segments', withDeep('definition', segmentDefinition, { key: 'deep', name: 'Deep' })],
    ] as const) {
      const r = await send(path, body);
      expect([path, r.status, r.json.issues]).toEqual([path, 400, segmentIssue]);
    }
    const made = await post('/segments', { key: 'flat', name: 'Flat', definition: { where: { field: 'attributes.city', op: 'exists' } } });
    expect(made.status).toBe(201);
    const version = await send(`/segments/${(made.json.segment as { id: string }).id}/versions`, withDeep('definition', segmentDefinition));
    expect(version.status).toBe(400);
    expect(version.json.issues).toEqual(segmentIssue);
  });

  it('pop-ups: create and save a draft', async () => {
    const origin = `https://shop-${randomBytes(4).toString('hex')}.example.com`;
    const site = await post('/website/installations', { origin, environment: 'production', label: 'Shop' });
    expect(site.status).toBe(201);
    const id = String(site.json.id);
    await f.admin.query(
      `UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days'
        WHERE organization_id = $1 AND id = $2`, [org, id]);
    expect((await post(`/website/installations/${id}/activate`, {})).status).toBe(200);
    const campaigns = `/website/installations/${id}/popup-campaigns`;
    const message = 'Invalid designDocument: components may nest at most 10 levels';

    const refused = await send(campaigns, withDeep('designDocument', design, { name: 'Deep', format: 'centered_modal' }));
    expect([refused.status, refused.json.code, refused.json.error]).toEqual([400, 'invalid_design', message]);

    const made = await post(campaigns, { name: 'Flat', format: 'centered_modal' });
    expect(made.status).toBe(201);
    const saved = await send(`${campaigns}/${String(made.json.id)}/draft`, withDeep('designDocument', design), 'PUT');
    expect([saved.status, saved.json.code, saved.json.error]).toEqual([400, 'invalid_design', message]);
  });
});
