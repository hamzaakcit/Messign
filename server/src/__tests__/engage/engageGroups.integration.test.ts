/**
 * The groups of the Customers page (LW-05) on real Postgres and the real HTTP stack: how many people a group holds and how
 * many of them get emails, the list of its people, and changing and removing a group without losing what was sent to it.
 * ENGAGE_TEST_ADMIN_URL=postgresql://me@localhost:5432/scratch npx vitest run src/__tests__/engage/engageGroups.integration.test.ts
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { randomBytes } from 'crypto';
import { adminUrl, setupTenancyFixture, type TenancyFixture } from './helpers/tenancyFixture.js';
import { startEngageApp, token, type TestApp } from './helpers/httpApp.js';

const DAY = 86_400_000;
const bought = (op: string, value: number, field = 'count') => ({ field: `orders.${field}`, op, value });

describe.skipIf(!adminUrl)('groups (real Postgres, HTTP)', () => {
  let f: TenancyFixture;
  let app: TestApp;
  let P: typeof import('../../engage/profiles.js');
  let G: typeof import('../../engage/segments/groups.js');
  let J: typeof import('../../engage/journeys/journeys.js');
  let T: typeof import('../../engage/templates/templates.js');
  let E: typeof import('../../engage/customerData.js');
  const spies: Array<{ mockRestore: () => void }> = [];
  const u = () => Math.random().toString(36).slice(2, 10);
  const sql = (org: string, text: string, params: unknown[] = []) => f.engage.withEngageTenant(org, (c) => c.query(text, params));

  interface Tn { org: string; userId: string; admin: string; member: string }
  async function tenant(): Promise<Tn> {
    const t = await f.provisionTenant(`Groups ${u()}`);
    const org = t.organization.id;
    const member = `member-${u()}`;
    await f.admin.query(
      `INSERT INTO reimbursement_users (organization_id, tenant_id, auth_user_id, email, full_name, role, status) VALUES ($1, $1, $2, $3, 'Member', 'employee', 'active')`,
      [org, member, `${member}@example.com`]);
    return { org, userId: t.admin.userId, admin: token(t.admin.authUserId, org), member: token(member, org) };
  }
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type Reply = Promise<{ status: number; json: any }>;
  const call = (t: Tn, method: string, path: string, body?: unknown, as = t.admin) => app.http(path, { method, token: as, body }) as Reply;
  const get = (t: Tn, path: string) => call(t, 'GET', path);
  /** `orders`: how many days ago, and for how much. */
  async function person(t: Tn, id: string, o: { yes?: boolean; email?: null; first?: string; orders?: Array<[daysAgo: number, total?: number]> } = {}): Promise<string> {
    const p = await P.upsertProfile(t.org, { externalId: id, email: o.email === null ? null : `${id}-${u()}@example.com`, attributes: o.first ? { first_name: o.first } : {} });
    if (o.yes) await P.recordConsent(t.org, p.id, { channel: 'email', status: 'granted', source: 'web', evidence: { form: 'signup' } });
    for (const [days, total] of o.orders ?? []) {
      await sql(t.org, `INSERT INTO engage.events (organization_id, profile_id, name, properties, occurred_at, client_event_id) VALUES ($1, $2, 'order_completed', $3::jsonb, $4, $5)`,
        [t.org, p.id, JSON.stringify({ order_id: u(), currency: 'TRY', ...(total === undefined ? {} : { total }) }), new Date(Date.now() - days * DAY).toISOString(), u()]);
    }
    return p.id;
  }
  const shop = async (): Promise<Tn> => {
    const t = await tenant();
    await person(t, 'new-buyer', { yes: true, first: 'Ada', orders: [[3, 100]] });
    await person(t, 'regular', { yes: true, first: 'Can', orders: [[10, 900], [100, 900], [400, 900]] });
    await person(t, 'regular-silent', { orders: [[20, 5000], [30, 5000]] });
    await person(t, 'long-ago', { yes: true, orders: [[181, 50]] });
    await person(t, 'just-in-time', { orders: [[179, 50]] });
    await person(t, 'window-shopper', { yes: true, first: 'Ece' });
    await person(t, 'phone-only', { email: null });
    await E.eraseCustomer(t.org, await person(t, 'erased', { yes: true, orders: [[2, 10]] }), 'erased');
    return t;
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const groups = async (t: Tn): Promise<any[]> => (await get(t, '/segments/groups')).json.groups;
  const inGroup = async (t: Tn, ref: string, more = ''): Promise<string[]> =>
    ((await get(t, `/profiles?group=${ref}${more}`)).json.profiles as Array<{ externalId: string }>).map((p) => p.externalId).sort();
  const make = async (t: Tn, name: string, where: unknown): Promise<string> => (await call(t, 'POST', '/segments', { name, definition: { where } })).json.segment.id;

  beforeAll(async () => {
    process.env.ENGAGE_MASTER_KEY = randomBytes(32).toString('hex');
    process.env.ENGAGE_MASTER_KEY_ID = 'k1';
    delete process.env.ENGAGE_MASTER_KEYS_OLD;
    process.env.ENGAGE_PUBLIC_APP_URL = 'https://app.example.com';
    process.env.ENGAGE_PUBLIC_API_URL = 'https://api.example.com';
    f = await setupTenancyFixture();
    for (const m of ['log', 'info', 'warn', 'error', 'debug'] as const) spies.push(vi.spyOn(console, m).mockImplementation(() => undefined));
    P = await import('../../engage/profiles.js');
    G = await import('../../engage/segments/groups.js');
    J = await import('../../engage/journeys/journeys.js');
    T = await import('../../engage/templates/templates.js');
    E = await import('../../engage/customerData.js');
    app = await startEngageApp();
  }, 90_000);
  afterAll(async () => {
    spies.forEach((s) => s.mockRestore());
    await app?.close();
    await f?.teardown();
  });

  it('every shop has four groups; the three about orders hold each person exactly once', async () => {
    const t = await shop();
    const { json } = await get(t, '/segments/groups');
    expect(json).toMatchObject({ hasOrders: true, currency: 'TRY' });
    expect(json.groups.map((g: { ref: string; count: number; emailable: number }) => [g.ref, g.count, g.emailable])).toEqual([
      ['ready-everyone', 7, 4], ['ready-recent', 4, 2], ['ready-quiet', 1, 1], ['ready-never', 2, 1],
    ]);
    expect(await inGroup(t, 'ready-recent')).toEqual(['just-in-time', 'new-buyer', 'regular', 'regular-silent']);
    expect(await inGroup(t, 'ready-quiet')).toEqual(['long-ago']);
    expect(await inGroup(t, 'ready-never')).toEqual(['phone-only', 'window-shopper']);
    expect(await inGroup(t, 'ready-everyone')).toHaveLength(7);
    // Faces: only people who get the email and have a name.
    expect(json.groups[1].faces.map((x: { name: string }) => x.name).sort()).toEqual(['Ada', 'Can']);
  });

  it('a shop without a known order gets only "Everyone", because the others would say something we do not know', async () => {
    const t = await tenant();
    expect((await get(t, '/segments/groups')).json).toMatchObject({ hasOrders: false, currency: null, groups: [{ ref: 'ready-everyone', count: 0, emailable: 0, faces: [] }] });
  });

  it('the size of a rule, the card, the list and its parts all say the same numbers', async () => {
    const t = await shop();
    const rules: Array<[string, unknown, string[], number]> = [
      ['twice', bought('gte', 2), ['regular', 'regular-silent'], 1],
      ['half a year', bought('gte', 1, 'count_180d'), ['just-in-time', 'new-buyer', 'regular', 'regular-silent'], 2],
      ['spent', { all: [bought('gte', 1), bought('gt', 2500, 'total_spent')] }, ['regular', 'regular-silent'], 1],
      ['no orders asked', { field: 'consent.email', op: 'eq', value: 'granted' }, ['long-ago', 'new-buyer', 'regular', 'window-shopper'], 4],
    ];
    for (const [name, where, who, emailable] of rules) {
      expect((await call(t, 'POST', '/segments/size', { definition: { where } }, t.member)).json).toMatchObject({ count: who.length, emailable });
      const id = await make(t, name, where);
      expect((await groups(t)).find((g) => g.ref === id)).toMatchObject({ name, ready: false, count: who.length, emailable, usedBy: [] });
      expect(await inGroup(t, id)).toEqual(who);
      expect(await inGroup(t, id, '&who=yes')).toHaveLength(emailable);
      expect((await get(t, `/profiles/counts?group=${id}`)).json).toMatchObject({ all: who.length, yes: emailable });
    }
    expect((await call(t, 'POST', '/segments/size', { definition: { where: bought('gt', 1, 'revenue') } })).status).toBe(400);
  });

  it('searching and paging stay inside the group', async () => {
    const t = await shop();
    expect(await inGroup(t, 'ready-recent', '&q=regular')).toEqual(['regular', 'regular-silent']);
    expect(await inGroup(t, 'ready-never', '&q=regular')).toEqual([]);
    const seen: string[] = [];
    for (let cursor = ''; ;) {
      const { json } = await get(t, `/profiles?group=ready-recent&limit=1${cursor}`);
      seen.push(...json.profiles.map((p: { externalId: string }) => p.externalId));
      if (!json.nextCursor) break;
      cursor = `&cursor=${encodeURIComponent(json.nextCursor)}`;
    }
    expect(seen.sort()).toEqual(['just-in-time', 'new-buyer', 'regular', 'regular-silent']);
    for (const ref of ['ready-nothing', 'nope', '00000000-0000-4000-8000-000000000000']) {
      expect((await get(t, `/profiles?group=${ref}`)).status).toBe(404);
      expect((await get(t, `/profiles/counts?group=${ref}`)).status).toBe(404);
    }
  });

  it('a new name and a new rule are kept as versions; the old ones stay', async () => {
    const t = await shop();
    const id = await make(t, 'İyi müşteriler', bought('gte', 2));
    const key = (await get(t, `/segments/${id}`)).json.segment.key;
    expect(key).toMatch(/^iyi-musteriler-[0-9a-f]{8}$/);
    expect((await call(t, 'PUT', `/segments/${id}`, { name: 'Best people', definition: { where: bought('gte', 3) } })).json.segment).toMatchObject({ id, key, name: 'Best people', latestVersion: 2 });
    // The same again is not a change.
    expect((await call(t, 'PUT', `/segments/${id}`, { name: ' Best people ', definition: { where: bought('gte', 3) } })).json.segment.latestVersion).toBe(2);
    expect((await groups(t)).find((g) => g.ref === id)).toMatchObject({ name: 'Best people', count: 1, definition: { where: bought('gte', 3) } });
    expect((await get(t, '/segments')).json.segments).toMatchObject([{ id, name: 'Best people' }]);
    const { versions } = (await get(t, `/segments/${id}`)).json;
    expect(versions.map((v: { version: number; definition: unknown }) => [v.version, v.definition])).toEqual([[2, { where: bought('gte', 3) }], [1, { where: bought('gte', 2) }]]);
    // The old screen adds a version without a name: the name stays.
    await call(t, 'POST', `/segments/${id}/versions`, { definition: { where: bought('gte', 1) } });
    expect((await get(t, `/segments/${id}`)).json.segment).toMatchObject({ name: 'Best people', latestVersion: 3 });
    expect((await call(t, 'PUT', `/segments/${id}`, { name: ' ', definition: { where: bought('gte', 1) } })).status).toBe(400);
    expect((await call(t, 'PUT', `/segments/${id}`, { name: 'X', definition: { where: 1 } })).status).toBe(400);
  });

  it('a removed group is gone everywhere, and what it was stays on record', async () => {
    const t = await shop();
    const id = await make(t, 'Short lived', bought('gte', 2));
    expect((await call(t, 'DELETE', `/segments/${id}`)).status).toBe(200);
    expect((await groups(t)).map((g) => g.ref)).not.toContain(id);
    expect((await get(t, '/segments')).json.segments).toEqual([]);
    for (const [method, path, body] of [
      ['GET', `/segments/${id}`], ['GET', `/segments/${id}/versions/1/count`], ['GET', `/profiles?group=${id}`], ['DELETE', `/segments/${id}`],
      ['PUT', `/segments/${id}`, { name: 'Back', definition: { where: bought('gte', 2) } }], ['POST', `/segments/${id}/versions`, { definition: { where: bought('gte', 2) } }],
    ] as Array<[string, string, unknown?]>) expect([path, (await call(t, method, path, body)).status]).toEqual([path, 404]);
    const kept = (await sql(t.org, `SELECT version, definition, created_by FROM engage.segment_versions WHERE segment_id = $1 ORDER BY version`, [id])).rows;
    expect(kept).toMatchObject([{ version: 1 }, { version: 2, created_by: t.userId, definition: { where: bought('gte', 2), name: 'Short lived', removed: true } }]);
    // The same name can be used again.
    expect((await call(t, 'POST', '/segments', { name: 'Short lived', definition: { where: bought('gte', 2) } })).status).toBe(201);
  });

  it('a group that an automation goes to cannot be removed, and a removed one cannot get an automation', async () => {
    const t = await shop();
    await T.createTemplate(t.org, t.userId, { key: 'hello', name: 'Hello', subject: 'Hi', html: '<a href="{{unsubscribe_url}}">x</a>' });
    const id = await make(t, 'Quiet ones', bought('gte', 1));
    const { key } = (await get(t, `/segments/${id}`)).json.segment;
    const definition = {
      trigger: { type: 'segment', segment: key, segment_version: 1, every_days: 7, at_local_time: '10:00' },
      steps: [{ id: 'm', type: 'message', channel: 'email', template: 'hello', purpose: 'marketing' }],
    };
    const { journey } = await J.createJourney(t.org, t.userId, { key: `wb-${u()}`, name: 'Come back', definition: definition as never });
    await J.approveJourneyVersion(t.org, t.userId, journey.id, 1);
    expect((await groups(t)).find((g) => g.ref === id).usedBy).toEqual([]);
    await J.activateJourneyVersion(t.org, t.userId, journey.id, 1);
    expect((await groups(t)).find((g) => g.ref === id).usedBy).toEqual(['Come back']);
    expect(await call(t, 'DELETE', `/segments/${id}`)).toMatchObject({ status: 409, json: { error: '“Come back” goes to this group. Turn that off first.' } });
    // A new rule makes a new version; the automation keeps the one it was approved with, and still uses the group.
    await call(t, 'PUT', `/segments/${id}`, { name: 'Quiet ones', definition: { where: bought('gte', 5) } });
    expect((await call(t, 'DELETE', `/segments/${id}`)).status).toBe(409);
    await J.deactivateJourney(t.org, t.userId, journey.id);
    expect((await call(t, 'DELETE', `/segments/${id}`)).status).toBe(200);
    await expect(J.createJourney(t.org, t.userId, { key: `wb-${u()}`, name: 'Again', definition: definition as never })).rejects.toThrow();
    await expect(J.activateJourneyVersion(t.org, t.userId, journey.id, 1)).rejects.toThrow();
  });

  it('a group that every shop has can be written to, once under one key, and cannot be changed', async () => {
    const t = await shop();
    const first = (await call(t, 'POST', '/segments/ready/ready-quiet', {})).json.segment;
    const again = (await call(t, 'POST', '/segments/ready/ready-quiet', {})).json.segment;
    expect(again).toEqual(first);
    expect(first).toMatchObject({ key: 'ready-quiet', name: 'Have not bought for six months', latestVersion: 1 });
    expect((await get(t, `/segments/${first.id}/versions/1/count`)).json.count).toBe(1);
    // It is not listed twice.
    expect((await groups(t)).map((g) => g.ref)).toEqual(G.READY_GROUPS.map((g) => g.key));
    expect((await call(t, 'DELETE', `/segments/${first.id}`)).status).toBe(409);
    expect((await call(t, 'PUT', `/segments/${first.id}`, { name: 'Mine', definition: { where: bought('gte', 1) } })).status).toBe(409);
    expect((await call(t, 'POST', '/segments/ready/other', {})).status).toBe(404);
    expect((await call(t, 'POST', '/segments', { key: 'ready-mine', name: 'Mine', definition: { where: bought('gte', 1) } })).status).toBe(400);
    // Two people press at the same moment.
    const both = await Promise.all([1, 2, 3].map(() => call(t, 'POST', '/segments/ready/ready-never', {})));
    expect(new Set(both.map((r) => `${r.status} ${r.json.segment.id} ${r.json.segment.latestVersion}`)).size).toBe(1);
  });

  it('members look, admins change, and nobody sees another shop', async () => {
    const [a, b] = [await shop(), await tenant()];
    const id = await make(a, 'Mine', bought('gte', 2));
    const change = { name: 'X', definition: { where: bought('gte', 1) } };
    expect((await call(a, 'GET', '/segments/groups', undefined, a.member)).status).toBe(200);
    expect((await call(a, 'PUT', `/segments/${id}`, change, a.member)).status).toBe(403);
    expect((await call(a, 'DELETE', `/segments/${id}`, undefined, a.member)).status).toBe(403);
    expect((await call(a, 'POST', '/segments/ready/ready-quiet', {}, a.member)).status).toBe(403);
    expect((await call(b, 'PUT', `/segments/${id}`, change)).status).toBe(404);
    expect((await call(b, 'DELETE', `/segments/${id}`)).status).toBe(404);
    expect((await get(b, `/profiles?group=${id}`)).status).toBe(404);
    expect((await groups(b)).map((g) => [g.ref, g.count])).toEqual([['ready-everyone', 0]]);
    expect((await call(b, 'POST', '/segments/size', { definition: { where: bought('eq', 0) } })).json).toEqual({ count: 0, emailable: 0, faces: [] });
  });
});
