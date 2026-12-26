/**
 * Fills a throwaway LOCAL database with one large synthetic shop and two small ones (WP-32, docs/quality/performance-baseline-wp32.md).
 * `npm run engage:load-bench` then measures on it.
 *
 *   createdb -h 127.0.0.1 messign_load
 *   MESSIGN_MIGRATE_LOCAL_DATABASE=messign_load DATABASE_MIGRATE_URL=postgresql://me@127.0.0.1:5432/messign_load npm run db:migrate:local
 *   LOAD_ADMIN_URL=postgresql://me@127.0.0.1:5432/messign_load npm run engage:load-fill
 *   dropdb -h 127.0.0.1 messign_load
 *
 *   --customers N       customers of the large shop                       (100000)
 *   --events N          its customer events, imported orders included     (1000000)
 *   --enrollments N     its customers now inside the cart journey         (50000)
 *   --website-events N  its website events (page views, pop-up events)    (500000)
 *
 * Customers and orders go through the real CSV import, which is timed. Settings, journey, segments, website and pop-up are
 * made with the real functions. Only history is written with SQL. Every customer is invented (@example.com), the only
 * sending account is the mock provider, and nothing is sent. It refuses any database that is not on this machine.
 */
import { randomUUID } from 'crypto';
import { performance } from 'perf_hooks';
import pg from 'pg';
import { allowEngageLogin, loadAdminUrl, newMasterKey, saveState, useLoadDatabase, type LoadShop, type LoadVisitor } from './engageLoadShared.js';

const argv = process.argv.slice(2);
const num = (name: string, fallback: number): number => {
  const i = argv.indexOf(`--${name}`);
  const v = i >= 0 ? Number(argv[i + 1]) : fallback;
  if (!Number.isInteger(v) || v < 1) { console.error(`--${name} needs a whole number above 0`); process.exit(2); }
  return v;
};
const LARGE = { customers: num('customers', 100_000), events: num('events', 1_000_000), enrollments: num('enrollments', 50_000), websiteEvents: num('website-events', 500_000) };
interface Size { customers: number; events: number; enrollments: number; websiteEvents: number }

const adminUrl = loadAdminUrl();
const masterKey = newMasterKey();
useLoadDatabase(adminUrl, masterKey);
for (const level of ['info', 'log'] as const) { // the engage code's own progress lines are not this script's output
  const real = console[level].bind(console);
  console[level] = (...a: unknown[]): void => { if (typeof a[0] !== 'string' || !a[0].startsWith('[engage]')) real(...a); };
}
const SQL_CHUNK = 100_000;
const log = (m: string): void => console.log(`[${new Date().toISOString().slice(11, 19)}] ${m}`);

async function main(): Promise<void> {
  const admin = new pg.Pool({ connectionString: adminUrl, max: 2 });
  const migrated = await admin.query(`SELECT to_regclass('engage.account_pace') AS t, to_regclass('public.load_baseline') AS filled`);
  if (!migrated.rows[0].t) throw new Error('Migrate this database first (npm run db:migrate:local).');
  if (migrated.rows[0].filled) throw new Error('This database is already filled. Drop it and create a new one.');
  await allowEngageLogin(admin);

  const { provisionOrganization } = await import('../engage/bootstrap/provisionOrganization.js');
  const { createAccount } = await import('../engage/credentials.js');
  const { closeEngagePool, withEngageTenant } = await import('../engage/db.js');
  const { createApiKey } = await import('../engage/apiKeyStore.js');
  const M = await import('../engage/messaging/index.js');
  const { generateSyntheticTenant } = await import('../engage/import/synthetic.js');
  const { runImport } = await import('../engage/import/run.js');
  const { createSegment } = await import('../engage/segments/segments.js');
  const { installCartAbandonment } = await import('../engage/journeys/cartAbandonment.js');
  const J = await import('../engage/journeys/journeys.js');
  const { createTemplate } = await import('../engage/templates/templates.js');
  const I = await import('../engage/website/installations.js');
  const { createSiteKey } = await import('../engage/website/siteKeys.js');
  const { saveConsentDraft, publishConsentDraft } = await import('../engage/website/consentAdmin.js');
  const P = await import('../engage/website/popupCampaigns.js');
  const { generateVisitorToken } = await import('../engage/website/tokens.js');

  const sql = await admin.connect();
  await sql.query('SET synchronous_commit = off');
  // Months in the past: the server makes a month's partition with its first event, so history needs its own.
  for (const f of ['ensure_event_partition', 'ensure_website_event_partition']) {
    await sql.query(`SELECT engage.${f}(m) FROM generate_series(now() - interval '200 days', now(), interval '20 days') m`);
  }

  const shop = async (name: string, kind: 'bookstore' | 'florist', size: Size): Promise<LoadShop> => {
    log(`${name}: ${size.customers} customers, ${size.events} events, ${size.enrollments} enrollments, ${size.websiteEvents} website events`);
    const t = await provisionOrganization(sql, { name: `Load ${name}`, slug: `load-${name}`, adminEmail: `admin@load-${name}.example.com`, adminFullName: 'Load Admin' });
    const org = t.organization.id; const userId = t.admin.userId;

    // Settings: a mock account that can only be used in sandbox mode, prices, budget.
    const account = (await createAccount(org, userId, { channel: 'email', provider: 'mock', mode: 'test', label: 'load', config: { max_per_second: 500 }, secrets: { webhook_secret: 'load' } })).id;
    await withEngageTenant(org, (c) => c.query(`UPDATE engage.tenant_settings SET send_enabled = true, frequency_cap_max = 1000, quiet_hours_start = NULL, quiet_hours_end = NULL WHERE organization_id = $1`, [org]));
    for (const category of ['marketing', 'transactional'] as const) await M.addRateCard(org, { channel: 'email', category, unitCostMinor: 1, currency: 'TRY' });
    await M.setBudgetCap(org, 'email', 1_000_000_000, 'TRY');
    const key = await createApiKey(org, { name: 'load', scopes: ['ingest', 'journeys:trigger'], createdBy: userId });
    await sql.query('UPDATE engage.api_keys SET rate_limit_per_min = 100000 WHERE id = $1', [key!.id]);

    // Customers and orders: the real import of the same files a shop hands over.
    const files = generateSyntheticTenant({ kind, profiles: size.customers, seed: 32 });
    for (const [what, csv] of [['profiles', files.profilesCsv], ['orders', files.ordersCsv]] as const) {
      const t0 = performance.now();
      const r = await runImport(org, what, csv);
      const s = (performance.now() - t0) / 1000;
      log(`${name}: import ${what}: ${r.rowsTotal} rows, ${(csv.length / 1048576).toFixed(1)} MB in ${s.toFixed(1)} s (${Math.round(r.rowsTotal / s)} rows a second)`);
    }

    // The generator leaves many customers without an answer; here everybody has one, 85 in 100 yes.
    await sql.query(
      `INSERT INTO engage.consents (organization_id, profile_id, channel, status, source, evidence, recorded_at)
       SELECT $1, p.id, 'email', CASE WHEN random() < 0.7 THEN 'granted' ELSE 'revoked' END, 'import', '{"ref":"load"}', now() - random() * interval '300 days'
         FROM engage.profiles p WHERE p.organization_id = $1
          AND NOT EXISTS (SELECT 1 FROM engage.consent_state s WHERE s.organization_id = $1 AND s.profile_id = p.id AND s.channel = 'email')`, [org]);
    await sql.query('BEGIN');
    await sql.query('SET LOCAL session_replication_role = replica'); // one audit entry per address is not what a shop has
    await sql.query(`INSERT INTO engage.send_allowlist (organization_id, channel, value_normalized)
                     SELECT DISTINCT $1::uuid, 'email', value_normalized FROM engage.identifiers WHERE organization_id = $1 AND type = 'email' AND is_active`, [org]);
    await sql.query('COMMIT');
    await sql.query('DROP TABLE IF EXISTS load_people');
    await sql.query(`CREATE TEMP TABLE load_people AS SELECT id, row_number() OVER (ORDER BY random())::int AS n FROM engage.profiles WHERE organization_id = $1`, [org]);
    await sql.query('ALTER TABLE load_people ADD PRIMARY KEY (n)');
    await sql.query('ANALYZE load_people');
    const people = Number((await sql.query('SELECT count(*) AS n FROM load_people')).rows[0].n);

    // Events of the last 180 days, a few customers far more active than most. Handled long ago: their outbox rows are done.
    const cartsInJourney = Math.min(size.enrollments, people);
    const have = Number((await sql.query('SELECT count(*) AS n FROM engage.events WHERE organization_id = $1', [org])).rows[0].n);
    const history = Math.max(0, size.events - have - cartsInJourney);
    for (let done = 0; done < history; done += SQL_CHUNK) {
      await sql.query(
        `WITH raw AS MATERIALIZED (
           SELECT g, 1 + floor(power(random(), 2) * $2::int)::int AS n, random() AS kind, now() - interval '26 hours' - random() * interval '179 days' AS at
             FROM generate_series($3::int, $4::int) g),
         ev AS (
           INSERT INTO engage.events (organization_id, profile_id, client_event_id, name, properties, occurred_at, received_at)
           SELECT $1, p.id, 'load-' || r.g,
                  CASE WHEN r.kind < 0.78 THEN 'product_viewed' WHEN r.kind < 0.95 THEN 'cart_updated' ELSE 'checkout_started' END,
                  jsonb_build_object('product_id', 'book-' || lpad((r.g % 5000)::text, 5, '0'), 'price', 20 + r.g % 400, 'currency', 'TRY', 'url', '/kitap/' || r.g % 5000), r.at, r.at
             FROM raw r JOIN load_people p ON p.n = r.n
           RETURNING id, client_event_id, occurred_at),
         k AS (INSERT INTO engage.event_keys (organization_id, client_event_id, event_id, occurred_at, created_at) SELECT $1, client_event_id, id, occurred_at, occurred_at FROM ev)
         INSERT INTO engage.trigger_outbox (organization_id, event_id, occurred_at, status, created_at, processed_at) SELECT $1, id, occurred_at, 'done', occurred_at, occurred_at FROM ev`,
        [org, people, done + 1, Math.min(done + SQL_CHUNK, history)]);
    }
    log(`${name}: events written`);

    // The cart journey: approved and activated as an admin does it, then customers spread evenly over its 25 hours.
    const cart = await installCartAbandonment(org, userId);
    await J.approveJourneyVersion(org, userId, cart.journeyId, cart.version);
    const active = await J.activateJourneyVersion(org, userId, cart.journeyId, cart.version);
    await sql.query('BEGIN');
    await sql.query('DROP TABLE IF EXISTS load_carts');
    await sql.query(
      `CREATE TEMP TABLE load_carts AS
         SELECT gen_random_uuid() AS enrollment_id, gen_random_uuid() AS event_id, gen_random_uuid() AS message_1, gen_random_uuid() AS message_2, p.id AS profile_id, p.n,
                running, CASE WHEN random() < 0.1 THEN 'holdout' ELSE 'treatment' END AS cohort, NOT running AND random() < 0.4 AS bought,
                CASE WHEN running THEN now() - interval '25 hours' * (p.n - 0.5) / $1::int ELSE now() - interval '3 days' - random() * interval '80 days' END AS at
           FROM load_people p CROSS JOIN (VALUES (true), (false)) v(running) WHERE p.n <= $1::int`, [cartsInJourney]);
    await sql.query(
      `WITH ev AS (
         INSERT INTO engage.events (organization_id, id, profile_id, client_event_id, name, properties, occurred_at, received_at)
         SELECT $1, event_id, profile_id, 'load-cart-' || n, 'cart_updated', '{"items":[{"product_id":"book-00001","quantity":1}],"total":120}', at, at FROM load_carts WHERE running
         RETURNING id, client_event_id, occurred_at),
       k AS (INSERT INTO engage.event_keys (organization_id, client_event_id, event_id, occurred_at, created_at) SELECT $1, client_event_id, id, occurred_at, occurred_at FROM ev)
       INSERT INTO engage.trigger_outbox (organization_id, event_id, occurred_at, status, created_at, processed_at) SELECT $1, id, occurred_at, 'done', occurred_at, occurred_at FROM ev`, [org]);
    await sql.query(
      `INSERT INTO engage.enrollments (id, organization_id, journey_id, journey_version_id, profile_id, trigger_kind, trigger_key, payload, entered_at, status, current_step, next_run_at,
                                       end_reason, created_at, updated_at, ended_at, cohort)
       SELECT enrollment_id, $1, $2, $3, profile_id, 'event', 'event:' || event_id, '{"items":[{"product_id":"book-00001","quantity":1}],"total":120}', at,
              CASE WHEN running THEN 'active' WHEN bought THEN 'exited' ELSE 'completed' END,
              CASE WHEN running AND at > now() - interval '1 hour' THEN 'wait-1h' WHEN running OR bought THEN 'wait-24h' ELSE 'done' END,
              CASE WHEN at > now() - interval '1 hour' THEN at + interval '1 hour' ELSE at + interval '25 hours' END,
              CASE WHEN running THEN NULL WHEN bought THEN 'exit_event' ELSE 'exit_step' END, at, at, CASE WHEN running THEN NULL ELSE at + interval '25 hours' END, cohort
         FROM load_carts`, [org, cart.journeyId, active.id]);
    for (const [step, column, later, only] of [['reminder-1', 'message_1', '1 hour', `at <= now() - interval '1 hour'`], ['reminder-2', 'message_2', '25 hours', 'NOT running AND NOT bought']] as const) {
      await sql.query(
        `INSERT INTO engage.messages (id, organization_id, profile_id, channel, purpose, channel_account_id, provider, idempotency_key, request_hash, content, status, attempt_count,
                                      provider_message_id, gate_allowed_at, cost_estimate_minor, currency, next_attempt_at, created_at, updated_at, status_changed_at)
         SELECT ${column}, $1, profile_id, 'email', 'marketing', $2, 'mock', 'journey:' || enrollment_id || ':${step}', repeat('0', 64), '{"subject":"Sepetiniz"}', 'delivered', 1,
                'load-' || ${column}, at + interval '${later}', 1, 'TRY', at, at + interval '${later}', at + interval '${later}', at + interval '${later}'
           FROM load_carts WHERE cohort = 'treatment' AND ${only}`, [org, account]);
    }
    await sql.query(
      `INSERT INTO engage.enrollment_steps (organization_id, enrollment_id, step_id, step_type, status, started_at, wake_at, outcome, next_step, done_at, message_id)
       SELECT $1::uuid, enrollment_id, 'wait-1h', 'delay', CASE WHEN past THEN 'done' ELSE 'started' END, at, h1, CASE WHEN past THEN 'elapsed' END, CASE WHEN past THEN 'reminder-1' END, CASE WHEN past THEN h1 END, NULL::uuid FROM c
       UNION ALL SELECT $1::uuid, enrollment_id, 'reminder-1', 'message', 'done', h1, NULL::timestamptz, CASE cohort WHEN 'holdout' THEN 'held_out' ELSE 'queued' END, 'wait-24h', h1, CASE cohort WHEN 'treatment' THEN message_1 END FROM c WHERE past
       UNION ALL SELECT $1::uuid, enrollment_id, 'wait-24h', 'delay', CASE WHEN over THEN 'done' ELSE 'started' END, h1, h25, CASE WHEN over THEN 'elapsed' END, CASE WHEN over THEN 'reminder-2' END, CASE WHEN over THEN h25 END, NULL FROM c WHERE past
       UNION ALL SELECT $1::uuid, enrollment_id, 'reminder-2', 'message', 'done', h25, NULL, CASE cohort WHEN 'holdout' THEN 'held_out' ELSE 'queued' END, 'done', h25, CASE cohort WHEN 'treatment' THEN message_2 END FROM c WHERE over
       UNION ALL SELECT $1::uuid, enrollment_id, 'done', 'exit', 'done', h25, NULL, 'exit', NULL, h25, NULL FROM c WHERE over`
        .replace('SELECT $1::uuid', `WITH c AS (SELECT *, at + interval '1 hour' AS h1, at + interval '25 hours' AS h25, at <= now() - interval '1 hour' AS past, NOT running AND NOT bought AS over FROM load_carts) SELECT $1::uuid`), [org]);
    await sql.query('COMMIT');
    log(`${name}: ${cartsInJourney} customers in the cart journey, as many finished before`);

    // One segment that takes everybody with consent, one that has to look at the orders.
    const all = await createSegment(org, userId, { key: 'everyone', name: 'Everyone', definition: { where: { field: 'consent.email', op: 'eq', value: 'granted' } } });
    const orders = await createSegment(org, userId, { key: 'recent-buyers', name: 'Recent buyers', definition: { where: { all: [{ field: 'orders.count_90d', op: 'gte', value: 1 }, { field: 'orders.total_spent', op: 'gte', value: 300 }, { field: 'attributes.city', op: 'eq', value: 'İstanbul' }] } } });
    const footer = '<p>Bu e-postaları almak istemiyorsanız <a href="{{unsubscribe_url}}">abonelikten çıkabilirsiniz</a>.</p>';
    const template = await createTemplate(org, userId, { key: 'campaign', name: 'Campaign', subject: 'Haftanın kitapları', html: `<p>Merhaba {{first_name | default: "değerli müşterimiz"}},</p>${'<p>Bu hafta yeni gelen kitaplarımıza göz atın.</p>'.repeat(60)}${footer}` });

    // The website: policy, one pop-up with a form, visitors who said yes, their page views and pop-up events.
    const origin = `https://load-${name}.example.com`;
    const inst = await I.createInstallation(org, userId, { origin, environment: 'production', label: 'Shop' });
    await sql.query(`UPDATE engage.website_installations SET verification_status = 'verified', verified_at = now(), verification_expires_at = now() + interval '30 days' WHERE id = $1`, [inst.id]);
    await I.activateInstallation(org, inst.id);
    await I.setInstallationMode(org, inst.id, 'live');
    const siteKey = (await createSiteKey(org, userId, inst.id)).plaintext;
    await saveConsentDraft(org, inst.id, 'Çerez politikası. '.repeat(100), ['essential', 'analytics', 'personalization', 'website_marketing']);
    await publishConsentDraft(org, inst.id);
    const policyVersion = Number((await sql.query(`SELECT version_number AS version FROM engage.website_consent_policies WHERE installation_id = $1 AND status = 'published'`, [inst.id])).rows[0].version);
    const form = { schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children: [
      { id: 'h1', type: 'heading', props: { text: 'Yüzde 10 indirim', level: 1 } },
      { id: 'form1', type: 'form', props: { submitAction: { type: 'submit_form' } }, children: [
        { id: 'f1', type: 'email_field', props: { name: 'email', label: 'E-posta', required: true } },
        { id: 'f2', type: 'input_field', props: { name: 'first_name', label: 'Ad' } }] }] } };
    const popup = await P.createPopupCampaign(org, inst.id, { name: 'Welcome', format: 'centered_modal', designDocument: form });
    const live = await P.publishPopupDraft(org, inst.id, popup.id, userId);
    await P.activatePopupCampaign(org, inst.id, popup.id);

    const visitorCount = Math.max(300, Math.round(size.websiteEvents / 25));
    const visitors: LoadVisitor[] = [];
    for (let from = 0; from < visitorCount; from += 5000) {
      const rows = Array.from({ length: Math.min(5000, visitorCount - from) }, () => ({ ...generateVisitorToken(), id: randomUUID(), consent: randomUUID(), creation: randomUUID() }));
      await sql.query(
        `INSERT INTO engage.website_visitors (id, organization_id, installation_id, token_prefix, visitor_hash, environment, created_at, expires_at, creation_id)
         SELECT v.id, $1, $2, v.prefix, v.hash, 'production', now() - random() * interval '29 days', now() + interval '20 days', v.creation
           FROM unnest($3::uuid[], $4::text[], $5::text[], $6::uuid[]) v(id, prefix, hash, creation)`, [org, inst.id, rows.map((r) => r.id), rows.map((r) => r.prefix), rows.map((r) => r.hash), rows.map((r) => r.creation)]);
      await sql.query(
        `INSERT INTO engage.website_consent_events (organization_id, installation_id, client_consent_id, request_id, receipt_id, policy_version, category, decision, source)
         SELECT $1, $2, v.id, v.id, v.id, $3, k.category, 'granted', 'api' FROM unnest($4::uuid[]) v(id) CROSS JOIN unnest(ARRAY['essential','analytics','personalization','website_marketing']) k(category)`,
        [org, inst.id, policyVersion, rows.map((r) => r.consent)]);
      visitors.push(...rows.map((r) => ({ token: r.plaintext, visitorId: r.id, consentId: r.consent })));
    }
    await sql.query('DROP TABLE IF EXISTS load_visitors');
    await sql.query('CREATE TEMP TABLE load_visitors AS SELECT v, c, n::int FROM unnest($1::uuid[], $2::uuid[]) WITH ORDINALITY u(v, c, n)', [visitors.map((v) => v.visitorId), visitors.map((v) => v.consentId)]);
    await sql.query('ALTER TABLE load_visitors ADD PRIMARY KEY (n)');
    for (let done = 0; done < size.websiteEvents; done += SQL_CHUNK) {
      await sql.query(
        `WITH raw AS MATERIALIZED (SELECT g, 1 + floor(power(random(), 2) * $5::int)::int AS n, random() AS kind, now() - random() * interval '29 days' AS at FROM generate_series($6::int, $7::int) g),
         ev AS (
           INSERT INTO engage.website_events (organization_id, installation_id, visitor_id, client_consent_id, client_event_id, name, category, policy_version, properties, occurred_at, received_at)
           SELECT $1, $2, v.v, v.c, 'load-' || r.g, CASE WHEN r.kind < 0.8 THEN 'page_view' WHEN r.kind < 0.95 THEN 'popup_impression' WHEN r.kind < 0.98 THEN 'popup_dismiss' ELSE 'popup_click' END,
                  'analytics', $3, CASE WHEN r.kind < 0.8 THEN jsonb_build_object('url', '/kitap/' || r.g % 5000) ELSE jsonb_build_object('campaignId', $4::text, 'variantId', $8::text) END, r.at, r.at
             FROM raw r JOIN load_visitors v ON v.n = r.n
           RETURNING id, client_event_id, occurred_at)
         INSERT INTO engage.website_event_keys (organization_id, installation_id, client_event_id, event_id, occurred_at, created_at) SELECT $1, $2, client_event_id, id, occurred_at, occurred_at FROM ev`,
        [org, inst.id, policyVersion, popup.id, visitors.length, done + 1, Math.min(done + SQL_CHUNK, size.websiteEvents), live.variants[0]!.id]);
    }
    log(`${name}: website written (${visitors.length} visitors)`);

    return {
      name, org, userId, authUserId: t.admin.authUserId, account, apiKey: key!.plaintext, installation: inst.id, origin, siteKey, policyVersion, popup: popup.id, popupVersion: live.current!.id,
      segmentAll: all.segment.id, segmentOrders: orders.segment.id, template: template.template.id, cartJourney: cart.journeyId, visitors: visitors.slice(0, 5000),
    };
  };

  const shops = [
    await shop('large', 'bookstore', LARGE),
    await shop('small-1', 'florist', { customers: 1_000, events: 10_000, enrollments: 500, websiteEvents: 5_000 }),
    await shop('small-2', 'bookstore', { customers: 2_000, events: 20_000, enrollments: 1_000, websiteEvents: 10_000 }),
  ];
  // The clock the journey was filled for: the bench starts from it, so waiting longer in between changes nothing.
  const filledAt = (await sql.query<{ at: Date }>('SELECT now() AS at')).rows[0]!.at.toISOString();
  await saveState(admin, { filledAt, masterKey, shops });
  log('vacuum and statistics');
  await sql.query('VACUUM ANALYZE');
  for (const s of shops) {
    const r = await sql.query(
      `SELECT (SELECT count(*) FROM engage.profiles WHERE organization_id = $1)::int AS customers,
              (SELECT count(*) FROM engage.consent_state WHERE organization_id = $1 AND channel = 'email' AND status = 'granted')::int AS "emailConsent",
              (SELECT count(*) FROM engage.events WHERE organization_id = $1)::int AS events,
              (SELECT count(*) FROM engage.events WHERE organization_id = $1 AND name = 'order_completed')::int AS orders,
              (SELECT count(*) FROM engage.enrollments WHERE organization_id = $1 AND status = 'active')::int AS "activeEnrollments",
              (SELECT count(*) FROM engage.enrollments WHERE organization_id = $1)::int AS enrollments,
              (SELECT count(*) FROM engage.messages WHERE organization_id = $1)::int AS messages,
              (SELECT count(*) FROM engage.website_events WHERE organization_id = $1)::int AS "websiteEvents"`, [s.org]);
    console.log(JSON.stringify({ shop: s.name, ...r.rows[0] }));
  }
  console.log(JSON.stringify({ databaseMb: Math.round(Number((await sql.query('SELECT pg_database_size(current_database()) AS b')).rows[0].b) / 1048576) }));
  sql.release();
  await closeEngagePool();
  await admin.end();
  const { pool } = await import('../db/index.js');
  await pool.end().catch(() => undefined);
}

main().catch((err: unknown) => { console.error(err); process.exit(1); });
