import { randomUUID } from 'crypto';
import type pg from 'pg';

/**
 * One row per engage table for a given organization. A new engage table fails the isolation suite until it is
 * registered here, so nobody can add a table without it being tested for cross-tenant access.
 */
export type Seeder = (client: pg.PoolClient, organizationId: string) => Promise<void>;

/** Placeholder bytes: these rows only test isolation, never decryption. */
const DUMMY = Buffer.from('seed');

/** A profile for the seeded org. Child-table seeders create their own so each fails on RLS first for a foreign org. */
async function seedProfile(c: pg.PoolClient, org: string): Promise<string> {
  const r = await c.query<{ id: string }>(
    `INSERT INTO engage.profiles (organization_id, external_id) VALUES ($1, $2) RETURNING id`, [org, `seed-${org}-${Math.random()}`]);
  return r.rows[0]!.id;
}

/** A message needs its own profile and mock account, so each fails on RLS first for a foreign org. */
async function seedMessage(c: pg.PoolClient, org: string): Promise<string> {
  const profile = await seedProfile(c, org);
  const acct = await c.query<{ id: string }>(
    `INSERT INTO engage.channel_accounts (organization_id, channel, provider, mode, label, secret_ciphertext, wrapped_data_key, key_id, secret_fingerprint)
     VALUES ($1, 'email', 'mock', 'test', $2, $3, $3, 'k1', 'seed') RETURNING id`, [org, `msg-seed-${org}-${Math.random()}`, DUMMY]);
  const m = await c.query<{ id: string }>(
    `INSERT INTO engage.messages (organization_id, profile_id, channel, purpose, channel_account_id, provider, idempotency_key, request_hash, content)
     VALUES ($1, $2, 'email', 'transactional', $3, 'mock', $4, $5, '{}'::jsonb) RETURNING id`,
    [org, profile, acct.rows[0]!.id, `seed-${Math.random()}`, 'a'.repeat(64)]);
  return m.rows[0]!.id;
}

export const SEEDERS: Record<string, Seeder> = {
  reel_video_settings: async (c, org) => {
    await c.query(`INSERT INTO engage.reel_video_settings
      (organization_id, monthly_limit_cents, secret_ciphertext, wrapped_data_key, key_id) VALUES ($1, 2500, $2, $2, 'k1')`, [org, DUMMY]);
  },
  reel_video_jobs: async (c, org) => {
    await c.query(`INSERT INTO engage.reel_video_jobs
      (organization_id, content_id, request_key, created_by, profile, motion, endpoint, seconds, cost_cents, status)
      VALUES ($1, gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 'fast', 'push_in', 'seed', 6, 60, 'failed')`, [org]);
  },
  profiles: async (c, org) => { await seedProfile(c, org); },
  identifiers: async (c, org) => {
    const id = await seedProfile(c, org);
    await c.query(`INSERT INTO engage.identifiers (organization_id, profile_id, type, value_normalized) VALUES ($1, $2, 'email', $3)`,
      [org, id, `seed-${Math.random()}@example.com`]);
  },
  consents: async (c, org) => {
    const id = await seedProfile(c, org);
    await c.query(`INSERT INTO engage.consents (organization_id, profile_id, channel, status, source, evidence)
                   VALUES ($1, $2, 'email', 'granted', 'import', '{"file":"seed"}'::jsonb)`, [org, id]);
  },
  // consent_state is written only by the trigger on the ledger, so seeding it means appending a consent.
  consent_state: async (c, org) => {
    const id = await seedProfile(c, org);
    await c.query(`INSERT INTO engage.consents (organization_id, profile_id, channel, status, source) VALUES ($1, $2, 'sms', 'revoked', 'stop_keyword')`, [org, id]);
  },
  event_keys: async (c, org) => {
    await c.query(`INSERT INTO engage.event_keys (organization_id, client_event_id, event_id, occurred_at) VALUES ($1, $2, gen_random_uuid(), now())`,
      [org, `seed-${Math.random()}`]);
  },
  events: async (c, org) => {
    const id = await seedProfile(c, org);
    await c.query('SELECT engage.ensure_event_partition(now())');
    await c.query(`INSERT INTO engage.events (organization_id, profile_id, client_event_id, name, occurred_at) VALUES ($1, $2, $3, 'seed_event', now())`,
      [org, id, `seed-${Math.random()}`]);
  },
  trigger_outbox: async (c, org) => {
    await c.query(`INSERT INTO engage.trigger_outbox (organization_id, event_id, occurred_at) VALUES ($1, gen_random_uuid(), now())`, [org]);
  },
  imports: async (c, org) => {
    await c.query(`INSERT INTO engage.imports (organization_id, kind, content) VALUES ($1, 'profiles', 'external_id\nseed')`, [org]);
  },
  suppressions: async (c, org) => {
    await c.query(`INSERT INTO engage.suppressions (organization_id, channel, value_normalized, reason) VALUES ($1, 'email', $2, 'manual')`,
      [org, `seed-${Math.random()}@example.com`]);
  },
  channel_accounts: async (c, org) => {
    await c.query(
      `INSERT INTO engage.channel_accounts (organization_id, channel, provider, mode, label, secret_ciphertext, wrapped_data_key, key_id, secret_fingerprint)
       VALUES ($1, 'email', 'mock', 'test', $2, $3, $3, 'k1', 'seed')`,
      [org, `seed-${org}-${Math.random()}`, DUMMY]);
  },
  messages: async (c, org) => { await seedMessage(c, org); },
  // Written only by the trigger on messages: an allowed message with a cost makes its row.
  spend_buckets: async (c, org) => {
    const p = await seedProfile(c, org);
    await c.query(
      `INSERT INTO engage.messages (organization_id, profile_id, channel, purpose, channel_account_id, provider, idempotency_key, request_hash, content, gate_allowed_at, cost_estimate_minor, currency)
       SELECT $1, $2, a.channel, 'marketing', a.id, 'mock', $3, repeat('0', 64), '{}'::jsonb, now(), 1, 'TRY'
         FROM engage.channel_accounts a WHERE a.organization_id = $1 AND a.channel = 'email' LIMIT 1`, [org, p, `seed-${Math.random()}`]);
  },
  account_pace: async (c, org) => {
    const a = await c.query<{ id: string }>(
      `INSERT INTO engage.channel_accounts (organization_id, channel, provider, mode, label, secret_ciphertext, wrapped_data_key, key_id, secret_fingerprint)
       VALUES ($1, 'email', 'mock', 'test', $2, $3, $3, 'k1', 'seed') RETURNING id`, [org, `pace-${org}-${Math.random()}`, DUMMY]);
    await c.query('INSERT INTO engage.account_pace (organization_id, channel_account_id) VALUES ($1, $2)', [org, a.rows[0]!.id]);
  },
  message_events: async (c, org) => {
    const m = await seedMessage(c, org);
    // The event trigger insists on a tenant context (the other seeders are only checked by RLS, which the admin bypasses).
    await c.query("SELECT set_config('app.current_tenant', $1, false)", [org]);
    try {
      await c.query(`INSERT INTO engage.message_events (organization_id, message_id, type, source) VALUES ($1, $2, 'sent', 'system')`, [org, m]);
    } finally {
      await c.query('RESET app.current_tenant');
    }
  },
  send_decisions: async (c, org) => {
    const m = await seedMessage(c, org);
    await c.query(`INSERT INTO engage.send_decisions (organization_id, message_id, decision, code, send_mode) VALUES ($1, $2, 'deny', 'seed', 'sandbox')`, [org, m]);
  },
  send_allowlist: async (c, org) => {
    await c.query(`INSERT INTO engage.send_allowlist (organization_id, channel, value_normalized) VALUES ($1, 'email', $2)`, [org, `seed-${Math.random()}@example.com`]);
  },
  rate_cards: async (c, org) => {
    await c.query(`INSERT INTO engage.rate_cards (organization_id, channel, category, unit_cost_minor, currency) VALUES ($1, 'email', 'marketing', 1, 'TRY')`, [org]);
  },
  budget_caps: async (c, org) => {
    await c.query(`INSERT INTO engage.budget_caps (organization_id, channel, monthly_cap_minor, currency) VALUES ($1, $2, 100, 'TRY') ON CONFLICT DO NOTHING`,
      [org, ['email', 'sms', 'whatsapp'][Math.floor(Math.random() * 3)]]);
  },
  tenant_settings: async (c, org) => {
    await c.query('INSERT INTO engage.tenant_settings (organization_id) VALUES ($1)', [org]);
  },
  tenant_readiness: async (c, org) => {
    await c.query(`INSERT INTO engage.tenant_readiness (organization_id, channel, item, value) VALUES ($1, 'email', 'seed-${org}', 'v')`, [org]);
  },
  alert_choices: async (c, org) => {
    // The engage role cannot read the users: where it has to be refused, any id will do.
    const sees = (await c.query<{ ok: boolean }>(`SELECT has_table_privilege('public.reimbursement_users', 'SELECT') AS ok`)).rows[0]!.ok;
    const user = sees ? (await c.query<{ id: string }>(`SELECT id FROM public.reimbursement_users WHERE organization_id = $1 LIMIT 1`, [org])).rows[0]!.id : randomUUID();
    await c.query(`INSERT INTO engage.alert_choices (organization_id, user_id, wants) VALUES ($1, $2, true)`, [org, user]);
  },
  invitations: async (c, org) => {
    await c.query(`INSERT INTO engage.invitations (organization_id, email, role, token_hash, invited_by, expires_at) VALUES ($1, $2, 'member', $3, gen_random_uuid(), now() + interval '1 day')`,
      [org, `seed-${randomUUID()}@example.com`, randomUUID().replace(/-/g, '').repeat(2)]);
  },
  former_people: async (c, org) => { await c.query(`INSERT INTO engage.former_people (organization_id, user_id, full_name) VALUES ($1, gen_random_uuid(), 'Seed')`, [org]); },
  api_keys: async (c, org) => {
    await c.query(
      `INSERT INTO engage.api_keys (organization_id, name, key_prefix, key_hash, scopes) VALUES ($1, 'seed', 'mke_seed', $2, '{ingest}')`,
      [org, `seed-hash-${org}-${Math.random()}`]);
  },
  templates: async (c, org) => { await seedTemplate(c, org); },
  journeys: async (c, org) => { await seedJourney(c, org); },
  journey_versions: async (c, org) => {
    const j = await seedJourney(c, org);
    await c.query(`INSERT INTO engage.journey_versions (organization_id, journey_id, version, definition) VALUES ($1, $2, 1, '{"steps":[]}'::jsonb)`, [org, j]);
  },
  enrollments: async (c, org) => { await seedEnrollment(c, org); },
  enrollment_steps: async (c, org) => {
    const e = await seedEnrollment(c, org);
    await c.query(`INSERT INTO engage.enrollment_steps (organization_id, enrollment_id, step_id, step_type, started_at, wake_at) VALUES ($1, $2, 's1', 'delay', now(), 'infinity')`, [org, e]);
  },
  segments: async (c, org) => { await seedSegment(c, org); },
  segment_versions: async (c, org) => {
    const s = await seedSegment(c, org);
    await c.query(`INSERT INTO engage.segment_versions (organization_id, segment_id, version, definition) VALUES ($1, $2, 1, '{"where":{"field":"orders.count","op":"gte","value":1}}'::jsonb)`, [org, s]);
  },
  segment_runs: async (c, org) => {
    const s = await seedSegment(c, org);
    const sv = await c.query<{ id: string }>(
      `INSERT INTO engage.segment_versions (organization_id, segment_id, version, definition) VALUES ($1, $2, 1, '{"where":{"field":"orders.count","op":"gte","value":1}}'::jsonb) RETURNING id`, [org, s]);
    const j = await seedJourney(c, org);
    const jv = await c.query<{ id: string }>(
      `INSERT INTO engage.journey_versions (organization_id, journey_id, version, definition) VALUES ($1, $2, 1, '{"steps":[]}'::jsonb) RETURNING id`, [org, j]);
    await c.query(
      `INSERT INTO engage.segment_runs (organization_id, journey_id, journey_version_id, segment_version_id, slot_at) VALUES ($1, $2, $3, $4, '2100-01-01T00:00:00Z')`,
      [org, j, jv.rows[0]!.id, sv.rows[0]!.id]);
  },
  date_runs: async (c, org) => {
    const j = await seedJourney(c, org);
    const jv = await c.query<{ id: string }>(
      `INSERT INTO engage.journey_versions (organization_id, journey_id, version, definition) VALUES ($1, $2, 1, '{"steps":[]}'::jsonb) RETURNING id`, [org, j]);
    await c.query(
      `INSERT INTO engage.date_runs (organization_id, journey_id, journey_version_id, slot_date, slot_at, occurrence_date)
       VALUES ($1, $2, $3, '2100-01-01', '2100-01-01T09:00:00Z', '2100-01-08')`, [org, j, jv.rows[0]!.id]);
  },
  iys_sync_state: async (c, org) => {
    await c.query(`INSERT INTO engage.iys_sync_state (organization_id) VALUES ($1)`, [org]);
  },
  iys_outbox: async (c, org) => {
    const profile = await seedProfile(c, org);
    const consent = await c.query<{ id: string }>(
      `INSERT INTO engage.consents (organization_id, profile_id, channel, status, source) VALUES ($1, $2, 'email', 'revoked', 'unsubscribe_link') RETURNING id`, [org, profile]);
    await c.query(
      `INSERT INTO engage.iys_outbox (organization_id, profile_id, consent_id, channel, consent_source, recipient, consent_at) VALUES ($1, $2, $3, 'email', 'unsubscribe_link', 'seed@example.com', now())`,
      [org, profile, consent.rows[0]!.id]);
  },
  iys_changes: async (c, org) => {
    await c.query(
      `INSERT INTO engage.iys_changes (organization_id, transaction_id, iys_type, iys_status, iys_source, outcome) VALUES ($1, $2, 'EPOSTA', 'RET', 'IYS_WEB', 'unmatched')`,
      [org, `seed-${Math.random().toString(16).slice(2, 14)}`]);
  },
  inbound_events: async (c, org) => {
    await c.query(
      `INSERT INTO engage.inbound_events (organization_id, provider, provider_event_id, channel, kind, outcome, occurred_at) VALUES ($1, 'whatsapp_cloud', $2, 'whatsapp', 'text', 'no_opt_out', now())`,
      [org, `seed-${Math.random().toString(16).slice(2, 14)}`]);
  },
  campaigns: async (c, org) => {
    const j = await seedJourney(c, org);
    await c.query(
      `INSERT INTO engage.campaigns (organization_id, journey_id, name, template_key, template_version, segment_key, segment_version, idempotency_key)
       VALUES ($1, $2, 'seed', 'seed-template', 1, 'seed-segment', 1, $3)`, [org, j, `seed-${Math.random().toString(36).slice(2, 12)}`]);
  },
  campaign_audience: async (c, org) => {
    const j = await seedJourney(c, org);
    const k = await c.query<{ id: string }>(
      `INSERT INTO engage.campaigns (organization_id, journey_id, name, template_key, template_version, segment_key, segment_version, idempotency_key)
       VALUES ($1, $2, 'seed', 'seed-template', 1, 'seed-segment', 1, $3) RETURNING id`, [org, j, `seed-${Math.random().toString(36).slice(2, 12)}`]);
    await c.query(`INSERT INTO engage.campaign_audience (organization_id, campaign_id, profile_id) VALUES ($1, $2, gen_random_uuid())`, [org, k.rows[0]!.id]);
  },
  template_versions: async (c, org) => {
    const t = await seedTemplate(c, org);
    await c.query(`INSERT INTO engage.template_versions (organization_id, template_id, version, subject, text_body) VALUES ($1, $2, 1, 's', 't')`, [org, t]);
  },
  whatsapp_template_versions: async (c, org) => {
    const t = await seedTemplate(c, org);
    await c.query(
      `INSERT INTO engage.whatsapp_template_versions (organization_id, template_id, version, meta_name, language, declared_category, body_text, opt_out)
       VALUES ($1, $2, 1, 'seed_template', 'tr', 'marketing', 'Hello', 'quick_reply')`, [org, t]);
  },
  whatsapp_template_status: async (c, org) => {
    await c.query(
      `INSERT INTO engage.whatsapp_template_status (organization_id, meta_name, language, status, source) VALUES ($1, $2, 'tr', 'APPROVED', 'sync')`,
      [org, `seed_${Math.random().toString(36).slice(2, 12)}`]);
  },
  whatsapp_template_events: async (c, org) => {
    await c.query(
      `INSERT INTO engage.whatsapp_template_events (organization_id, event_key, meta_name, language, event, source, applied, occurred_at)
       VALUES ($1, $2, 'seed_template', 'tr', 'APPROVED', 'webhook', true, now())`, [org, `seed-${Math.random()}`]);
  },
  whatsapp_template_checks: async (c, org) => {
    await c.query(`INSERT INTO engage.whatsapp_template_checks (organization_id, last_attempt_at) VALUES ($1, now())`, [org]);
  },
  erasure_keys: async (c, org) => {
    await c.query(`INSERT INTO engage.erasure_keys (organization_id, secret_ciphertext, wrapped_data_key, key_id) VALUES ($1, $2, $2, 'k1')`, [org, DUMMY]);
  },
  // The engage role only reads this table; engage.erase_profile (migration 170) writes it.
  erased_identifiers: async (c, org) => {
    const id = await seedProfile(c, org);
    await c.query(`INSERT INTO engage.erased_identifiers (organization_id, type, value_hash, profile_id) VALUES ($1, 'email', $2, $3)`, [org, randomHash(), id]);
  },
  // audit_log has no direct writes for the engage role: its one writer is the definer function (migration 158), which checks the tenant.
  audit_log: async (c, org) => {
    await c.query(`SELECT engage.audit_append($1::uuid, 'system', 'tenant.created', 'tenant', $1::text, '{}'::jsonb)`, [org]);
  },
  ai_email_projects: async (c, org) => {
    await seedAiEmailProject(c, org);
  },
  ai_email_generations: async (c, org) => {
    const projectId = await seedAiEmailProject(c, org);
    await c.query(
      `INSERT INTO engage.ai_email_generations
        (organization_id, project_id, version_number, generation_type, prompt, generated_assets, metrics)
       VALUES ($1, $2, 1, 'full', 'Seed prompt long enough for the check.', '{}'::jsonb, '{}'::jsonb)`,
      [org, projectId],
    );
  },
  ops_alerts: async (c, org) => {
    await c.query(`INSERT INTO engage.ops_alerts (organization_id, rule, subject, severity, data) VALUES ($1, 'provider_failing', $2, 'warning', '{}'::jsonb)`, [org, `seed-${Math.random()}`]);
  },
  email_domain_checks: async (c, org) => {
    const acct = await c.query<{ id: string }>(
      `INSERT INTO engage.channel_accounts (organization_id, channel, provider, mode, label, secret_ciphertext, wrapped_data_key, key_id, secret_fingerprint)
       VALUES ($1, 'email', 'mock', 'test', $2, $3, $3, 'k1', 'seed') RETURNING id`, [org, `domain-seed-${org}-${Math.random()}`, DUMMY]);
    await c.query(
      `INSERT INTO engage.email_domain_checks (organization_id, channel_account_id, domain, dkim_selectors, spf, dkim, dmarc, passed)
       VALUES ($1, $2, 'example.com', ARRAY['s1'], '{"ok":true,"code":"found"}'::jsonb, '[]'::jsonb, '{"ok":true,"code":"found"}'::jsonb, true)`,
      [org, acct.rows[0]!.id]);
  },
  copy_drafts: async (c, org) => {
    const t = await seedTemplate(c, org);
    const j = await seedJourney(c, org);
    await c.query(
      `INSERT INTO engage.copy_drafts (organization_id, journey_id, step_id, template_id, purpose, language, brief, subject, text_body)
       VALUES ($1, $2, 's1', $3, 'marketing', 'tr', 'seed brief text', 's', 't')`, [org, j, t]);
  },
  website_installations: async (c, org) => {
    await seedWebsiteInstallation(c, org);
  },
  site_keys: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    const hash = randomHash();
    await c.query(
      `INSERT INTO engage.site_keys (organization_id, installation_id, key_prefix, key_hash)
       VALUES ($1, $2, 'msk_seedkey1', $3)`, [org, id, hash]);
  },
  installation_test_enrollments: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    await c.query(
      `INSERT INTO engage.installation_test_enrollments (organization_id, installation_id, browser_prefix, browser_id_hash)
       VALUES ($1, $2, 'mbt_seedbrow', $3)`, [org, id, randomHash()]);
  },
  website_verification_checks: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    await c.query(
      `INSERT INTO engage.website_verification_checks (organization_id, installation_id, method, passed, code)
       VALUES ($1, $2, 'dns', false, 'seed')`, [org, id]);
  },
  website_quota_buckets: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    await c.query(
      `INSERT INTO engage.website_quota_buckets (organization_id, installation_id, day, resolve_count, event_count)
       VALUES ($1, $2, current_date, 0, 0)`, [org, id]);
  },
  website_visitors: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    await c.query(
      `INSERT INTO engage.website_visitors (
         id, organization_id, installation_id, token_prefix, visitor_hash, environment, expires_at, creation_id
       ) VALUES (gen_random_uuid(), $1, $2, 'mvi_seedtok1', $3, 'production', now() + interval '180 days', gen_random_uuid())`,
      [org, id, randomHash()]);
  },
  website_consent_policies: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    await c.query(
      `INSERT INTO engage.website_consent_policies (organization_id, installation_id, policy_text, categories)
       VALUES ($1, $2, 'seed policy', ARRAY['essential']::text[])`,
      [org, id]);
  },
  website_consent_events: async (c, org) => {
    const seeded = await seedPublishedConsent(c, org);
    await c.query(
      `INSERT INTO engage.website_consent_events (
         organization_id, installation_id, client_consent_id, request_id, receipt_id,
         policy_version, category, decision, source
       ) VALUES ($1, $2, gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), $3, 'essential', 'granted', 'api')`,
      [org, seeded.installationId, seeded.version]);
  },
  website_consent_state: async (c, org) => {
    const seeded = await seedPublishedConsent(c, org);
    await c.query(
      `INSERT INTO engage.website_consent_state (
         organization_id, installation_id, client_consent_id, policy_version, category, decision, recorded_at, event_seq
       ) VALUES ($1, $2, gen_random_uuid(), $3, 'essential', 'granted', now(), 1)`,
      [org, seeded.installationId, seeded.version]);
  },
  website_consent_links: async (c, org) => {
    const seeded = await seedPublishedConsent(c, org);
    const visitor = await c.query<{ id: string }>(
      `INSERT INTO engage.website_visitors (
         id, organization_id, installation_id, token_prefix, visitor_hash, environment, expires_at, creation_id
       ) VALUES (gen_random_uuid(), $1, $2, 'mvi_seedtok1', $3, 'production', now() + interval '180 days', gen_random_uuid())
       RETURNING id`,
      [org, seeded.installationId, randomHash()]);
    await c.query(
      `INSERT INTO engage.website_consent_links (
         organization_id, installation_id, client_consent_id, visitor_id, receipt_id, policy_version
       ) VALUES ($1, $2, gen_random_uuid(), $3, gen_random_uuid(), $4)`,
      [org, seeded.installationId, visitor.rows[0]!.id, seeded.version]);
  },
  website_consent_requests: async (c, org) => {
    const seeded = await seedPublishedConsent(c, org);
    await c.query(
      `INSERT INTO engage.website_consent_requests (
         organization_id, installation_id, request_id, client_consent_id, policy_version, payload_hash, receipt_id
       ) VALUES ($1, $2, gen_random_uuid(), gen_random_uuid(), $3, $4, gen_random_uuid())`,
      [org, seeded.installationId, seeded.version, 'ab'.repeat(32)]);
  },
  website_event_keys: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    await c.query(
      `INSERT INTO engage.website_event_keys (organization_id, installation_id, client_event_id, event_id, occurred_at)
       VALUES ($1, $2, $3, gen_random_uuid(), now())`,
      [org, id, `seed-${Math.random()}`]);
  },
  website_events: async (c, org) => {
    const seeded = await seedPublishedConsent(c, org);
    await c.query('SELECT engage.ensure_website_event_partition(now())');
    await c.query(
      `INSERT INTO engage.website_events (
         organization_id, installation_id, client_consent_id, client_event_id, name, category, policy_version, occurred_at
       ) VALUES ($1, $2, gen_random_uuid(), $3, 'seed_event', 'analytics', $4, now())`,
      [org, seeded.installationId, `seed-${Math.random()}`, seeded.version]);
  },
  website_event_daily_stats: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    await c.query(
      `INSERT INTO engage.website_event_daily_stats (organization_id, installation_id, day, event_name, event_count, unique_visitors)
       VALUES ($1, $2, current_date, 'seed_event', 1, 1)`,
      [org, id]);
  },
  website_push_vapid_keys: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    await c.query(
      `INSERT INTO engage.website_push_vapid_keys (organization_id, installation_id, public_key, secret_ciphertext, wrapped_data_key, key_id, fingerprint)
       VALUES ($1, $2, 'seed-public-key', $3, $3, 'k1', 'seedfingerprint')`,
      [org, id, Buffer.from([0])]);
  },
  website_push_subscriptions: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    const visitor = await c.query<{ id: string }>(
      `INSERT INTO engage.website_visitors (
         id, organization_id, installation_id, token_prefix, visitor_hash, environment, expires_at, creation_id
       ) VALUES (gen_random_uuid(), $1, $2, 'mvi_seedtok1', $3, 'production', now() + interval '180 days', gen_random_uuid())
       RETURNING id`,
      [org, id, randomHash()]);
    await c.query(
      `INSERT INTO engage.website_push_subscriptions (organization_id, installation_id, visitor_id, endpoint_hash, secret_ciphertext, key_id)
       VALUES ($1, $2, $3, $4, $5, 'k1')`,
      [org, id, visitor.rows[0]!.id, randomHash(), Buffer.from([0])]);
  },
  website_push_campaigns: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    await c.query(
      `INSERT INTO engage.website_push_campaigns (organization_id, installation_id, name, title)
       VALUES ($1, $2, 'Seed campaign', 'Seed title')`,
      [org, id]);
  },
  website_push_sends: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    const visitor = await c.query<{ id: string }>(
      `INSERT INTO engage.website_visitors (
         id, organization_id, installation_id, token_prefix, visitor_hash, environment, expires_at, creation_id
       ) VALUES (gen_random_uuid(), $1, $2, 'mvi_seedtok1', $3, 'production', now() + interval '180 days', gen_random_uuid())
       RETURNING id`,
      [org, id, randomHash()]);
    const sub = await c.query<{ id: string }>(
      `INSERT INTO engage.website_push_subscriptions (organization_id, installation_id, visitor_id, endpoint_hash, secret_ciphertext, key_id)
       VALUES ($1, $2, $3, $4, $5, 'k1') RETURNING id`,
      [org, id, visitor.rows[0]!.id, randomHash(), Buffer.from([0])]);
    const campaign = await c.query<{ id: string }>(
      `INSERT INTO engage.website_push_campaigns (organization_id, installation_id, name, title)
       VALUES ($1, $2, 'Seed campaign', 'Seed title') RETURNING id`,
      [org, id]);
    await c.query(
      `INSERT INTO engage.website_push_sends (organization_id, campaign_id, subscription_id)
       VALUES ($1, $2, $3)`,
      [org, campaign.rows[0]!.id, sub.rows[0]!.id]);
  },
  website_push_receipts: async (c, org) => {
    await SEEDERS.website_push_sends!(c, org);
    await c.query(
      `INSERT INTO engage.website_push_receipts (send_id, organization_id)
       SELECT id, organization_id FROM engage.website_push_sends WHERE organization_id = $1 LIMIT 1`, [org]);
  },
  website_push_tests: async (c, org) => {
    await SEEDERS.website_push_subscriptions!(c, org);
    await c.query(
      `INSERT INTO engage.website_push_tests (organization_id, subscription_id)
       SELECT organization_id, id FROM engage.website_push_subscriptions WHERE organization_id = $1 LIMIT 1`, [org]);
  },
  website_popup_campaigns: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    await c.query(
      `INSERT INTO engage.website_popup_campaigns (organization_id, installation_id, name)
       VALUES ($1, $2, 'Seed campaign')`,
      [org, id]);
  },
  website_popup_campaign_variants: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    const campaign = await c.query<{ id: string }>(
      `INSERT INTO engage.website_popup_campaigns (organization_id, installation_id, name)
       VALUES ($1, $2, 'Seed campaign') RETURNING id`,
      [org, id]);
    await c.query(
      `INSERT INTO engage.website_popup_campaign_variants (organization_id, campaign_id, name, position)
       VALUES ($1, $2, 'Control', 0)`,
      [org, campaign.rows[0]!.id]);
  },
  website_popup_campaign_versions: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    const campaign = await c.query<{ id: string }>(
      `INSERT INTO engage.website_popup_campaigns (organization_id, installation_id, name)
       VALUES ($1, $2, 'Seed campaign') RETURNING id`,
      [org, id]);
    const variant = await c.query<{ id: string }>(
      `INSERT INTO engage.website_popup_campaign_variants (organization_id, campaign_id, name, position)
       VALUES ($1, $2, 'Control', 0) RETURNING id`,
      [org, campaign.rows[0]!.id]);
    await c.query(
      `INSERT INTO engage.website_popup_campaign_versions (organization_id, campaign_id, variant_id, version, format, design_document)
       VALUES ($1, $2, $3, 1, 'centered_modal', '{"schemaVersion":"popup-v1","root":{"id":"root","type":"container","props":{}}}'::jsonb)`,
      [org, campaign.rows[0]!.id, variant.rows[0]!.id]);
  },
  website_popup_count_state: async (c, org) => {
    await c.query(`INSERT INTO engage.website_popup_count_state (organization_id, installation_id) VALUES ($1, $2)`, [org, await seedWebsiteInstallation(c, org)]);
  },
  website_popup_daily_stats: async (c, org) => {
    const s = await seedPopupCampaign(c, org);
    await c.query(
      `INSERT INTO engage.website_popup_daily_stats (organization_id, installation_id, campaign_id, variant_id, day) VALUES ($1, $2, $3, gen_random_uuid(), current_date)`,
      [org, s.installationId, s.campaignId]);
  },
  website_popup_viewers: async (c, org) => {
    const s = await seedPopupCampaign(c, org);
    await c.query(
      `INSERT INTO engage.website_popup_viewers (organization_id, installation_id, campaign_id, variant_id, visitor_id, first_seen_at) VALUES ($1, $2, $3, gen_random_uuid(), gen_random_uuid(), now())`,
      [org, s.installationId, s.campaignId]);
  },
  website_popup_leads: async (c, org) => {
    const id = await seedWebsiteInstallation(c, org);
    const campaign = await c.query<{ id: string }>(
      `INSERT INTO engage.website_popup_campaigns (organization_id, installation_id, name)
       VALUES ($1, $2, 'Seed campaign') RETURNING id`,
      [org, id]);
    const variant = await c.query<{ id: string }>(
      `INSERT INTO engage.website_popup_campaign_variants (organization_id, campaign_id, name, position)
       VALUES ($1, $2, 'Control', 0) RETURNING id`,
      [org, campaign.rows[0]!.id]);
    const version = await c.query<{ id: string }>(
      `INSERT INTO engage.website_popup_campaign_versions (organization_id, campaign_id, variant_id, version, format, design_document)
       VALUES ($1, $2, $3, 1, 'centered_modal', '{"schemaVersion":"popup-v1","root":{"id":"root","type":"container","props":{}}}'::jsonb)
       RETURNING id`,
      [org, campaign.rows[0]!.id, variant.rows[0]!.id]);
    const visitor = await c.query<{ id: string }>(
      `INSERT INTO engage.website_visitors (
         id, organization_id, installation_id, token_prefix, visitor_hash, environment, expires_at, creation_id
       ) VALUES (gen_random_uuid(), $1, $2, 'mvi_seedtok1', $3, 'production', now() + interval '180 days', gen_random_uuid())
       RETURNING id`,
      [org, id, randomHash()]);
    const profile = await seedProfile(c, org);
    await c.query(
      `INSERT INTO engage.website_popup_leads (organization_id, installation_id, campaign_id, version_id, visitor_id, profile_id)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [org, id, campaign.rows[0]!.id, version.rows[0]!.id, visitor.rows[0]!.id, profile]);
  },
  code_lists: async (c, org) => { await seedCodeList(c, org); },
  discount_codes: async (c, org) => {
    await c.query(
      `INSERT INTO engage.discount_codes (organization_id, list_id, code) VALUES ($1, $2, $3)`,
      [org, await seedCodeList(c, org), `SEED-${Math.random().toString(36).slice(2, 12)}`]);
  },
};

async function seedCodeList(c: pg.PoolClient, org: string): Promise<string> {
  return (await c.query<{ id: string }>(`INSERT INTO engage.code_lists (organization_id, name) VALUES ($1, 'seed') RETURNING id`, [org])).rows[0]!.id;
}

/** Publishes one draft so child rows can reference a real version. The caller is the migration owner. */
async function seedPublishedConsent(c: pg.PoolClient, org: string): Promise<{ installationId: string; version: number }> {
  const installationId = await seedWebsiteInstallation(c, org);
  await c.query('BEGIN');
  try {
    await c.query(`SELECT set_config('app.current_tenant', $1, true)`, [org]);
    const draft = await c.query<{ id: string }>(
      `INSERT INTO engage.website_consent_policies (organization_id, installation_id, policy_text, categories)
       VALUES ($1, $2, 'seed policy', ARRAY['essential']::text[]) RETURNING id`,
      [org, installationId]);
    const published = await c.query<{ version: number }>(
      `SELECT engage.publish_website_consent_policy($1::uuid) AS version`,
      [draft.rows[0]!.id]);
    await c.query('COMMIT');
    return { installationId, version: Number(published.rows[0]!.version) };
  } catch (err) {
    await c.query('ROLLBACK');
    throw err;
  }
}

async function seedWebsiteInstallation(c: pg.PoolClient, org: string): Promise<string> {
  const origin = `https://seed-${Math.random().toString(36).slice(2, 12)}.example.com`;
  const r = await c.query<{ id: string }>(
    `INSERT INTO engage.website_installations (organization_id, origin, environment) VALUES ($1, $2, 'production') RETURNING id`,
    [org, origin]);
  return r.rows[0]!.id;
}

async function seedPopupCampaign(c: pg.PoolClient, org: string): Promise<{ installationId: string; campaignId: string }> {
  const installationId = await seedWebsiteInstallation(c, org);
  const r = await c.query<{ id: string }>(
    `INSERT INTO engage.website_popup_campaigns (organization_id, installation_id, name) VALUES ($1, $2, $3) RETURNING id`,
    [org, installationId, `seed-${Math.random().toString(36).slice(2, 12)}`]);
  return { installationId, campaignId: r.rows[0]!.id };
}

function randomHash(): string {
  return Math.random().toString(16).slice(2).padEnd(64, 'a').slice(0, 64);
}

async function seedTemplate(c: pg.PoolClient, org: string): Promise<string> {
  const r = await c.query<{ id: string }>(
    `INSERT INTO engage.templates (organization_id, key, name, channel) VALUES ($1, $2, 'seed', 'email') RETURNING id`,
    [org, `seed-${Math.random().toString(36).slice(2, 12)}`]);
  return r.rows[0]!.id;
}

async function seedJourney(c: pg.PoolClient, org: string): Promise<string> {
  const r = await c.query<{ id: string }>(
    `INSERT INTO engage.journeys (organization_id, key, name) VALUES ($1, $2, 'seed') RETURNING id`,
    [org, `seed-${Math.random().toString(36).slice(2, 12)}`]);
  return r.rows[0]!.id;
}

/** next_run_at = infinity: a seeded enrollment is never due, so a journey tick in a parallel test file never runs it. */
async function seedEnrollment(c: pg.PoolClient, org: string): Promise<string> {
  const j = await seedJourney(c, org);
  const v = await c.query<{ id: string }>(
    `INSERT INTO engage.journey_versions (organization_id, journey_id, version, definition) VALUES ($1, $2, 1, '{"steps":[]}'::jsonb) RETURNING id`, [org, j]);
  const p = await seedProfile(c, org);
  const r = await c.query<{ id: string }>(
    `INSERT INTO engage.enrollments (organization_id, journey_id, journey_version_id, profile_id, trigger_kind, trigger_key, entered_at, current_step, next_run_at)
     VALUES ($1, $2, $3, $4, 'api', $5, now(), 's1', 'infinity') RETURNING id`, [org, j, v.rows[0]!.id, p, `api:seed-${Math.random()}`]);
  return r.rows[0]!.id;
}

async function seedSegment(c: pg.PoolClient, org: string): Promise<string> {
  const r = await c.query<{ id: string }>(
    `INSERT INTO engage.segments (organization_id, key, name) VALUES ($1, $2, 'seed') RETURNING id`,
    [org, `seed-${Math.random().toString(36).slice(2, 12)}`]);
  return r.rows[0]!.id;
}

async function seedAiEmailProject(c: pg.PoolClient, org: string): Promise<string> {
  const r = await c.query<{ id: string }>(
    `INSERT INTO engage.ai_email_projects (organization_id, created_by, title, brand_context, latest_status)
     VALUES ($1, gen_random_uuid(), $2, '{}'::jsonb, 'idle') RETURNING id`,
    [org, `Seed AI email ${Math.random().toString(36).slice(2, 8)}`],
  );
  return r.rows[0]!.id;
}
