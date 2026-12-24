/**
 * Read-only diagnostic for the website-consent-state ordering defect (migration 162,
 * docs/quality/wp-8d3-finalization-qa-report.md). Compares engage.website_consent_state (the
 * cache apply_website_consent() maintains) against engage.website_consent_events (the append-only,
 * authoritative ledger, ordered by seq) for every (organization, installation, client_consent_id,
 * policy_version, category) key, and reports any key where the cached state does not match the
 * decision of its highest-seq event. That mismatch is exactly the shape the pre-162 trigger could
 * produce under concurrent writes: a state row left pointing at an older event_seq than the one
 * recorded_at-ordering should have superseded.
 *
 * This changes nothing. It does not rebuild or rewrite website_consent_state. Any reconciliation
 * of rows this finds needs its own separate explicit approval, impact analysis and operational
 * plan (docs/compliance/tr-messaging-obligations.md) - not an automatic fix from this script.
 *
 * Identifies mismatches by id only: organization_id, installation_id, client_consent_id (a
 * pseudonymous UUID, not personal data), policy_version, category, and the two decisions/seqs
 * being compared. No policy text, IP, or other personal data is read or printed.
 *
 *   npm run engage:consent-audit [-- --org <org uuid>] [--json]
 *
 * Needs ENGAGE_DATABASE_URL. Respects RLS: run it with the same messign_engage credentials the
 * app itself uses, or iterate --org per tenant; it does not bypass tenant isolation.
 */
import 'dotenv/config';
import { closeEngagePool, withEngageTenant } from '../engage/db.js';
import { pool as legacyPool } from '../db/index.js';

interface Mismatch {
  organizationId: string;
  installationId: string;
  clientConsentId: string;
  policyVersion: number;
  category: string;
  stateDecision: string;
  stateEventSeq: string;
  latestEventDecision: string;
  latestEventSeq: string;
}

async function organizationIds(): Promise<string[]> {
  const r = await legacyPool.query<{ organization_id: string }>(
    `SELECT DISTINCT organization_id FROM engage.website_consent_state`,
  );
  return r.rows.map((row) => row.organization_id);
}

async function mismatchesForOrg(organizationId: string): Promise<Mismatch[]> {
  return withEngageTenant(organizationId, async (c) => {
    const r = await c.query<{
      organization_id: string; installation_id: string; client_consent_id: string; policy_version: number; category: string;
      state_decision: string; state_event_seq: string; latest_decision: string; latest_seq: string;
    }>(
      `SELECT s.organization_id, s.installation_id, s.client_consent_id, s.policy_version, s.category,
              s.decision AS state_decision, s.event_seq::text AS state_event_seq,
              latest.decision AS latest_decision, latest.seq::text AS latest_seq
         FROM engage.website_consent_state s
         JOIN LATERAL (
           SELECT e.decision, e.seq
             FROM engage.website_consent_events e
            WHERE e.organization_id = s.organization_id AND e.installation_id = s.installation_id
              AND e.client_consent_id = s.client_consent_id AND e.policy_version = s.policy_version
              AND e.category = s.category
            ORDER BY e.seq DESC
            LIMIT 1
         ) latest ON true
        WHERE s.organization_id = $1 AND (s.decision, s.event_seq) IS DISTINCT FROM (latest.decision, latest.seq)`,
      [organizationId],
    );
    return r.rows.map((row) => ({
      organizationId: row.organization_id,
      installationId: row.installation_id,
      clientConsentId: row.client_consent_id,
      policyVersion: row.policy_version,
      category: row.category,
      stateDecision: row.state_decision,
      stateEventSeq: row.state_event_seq,
      latestEventDecision: row.latest_decision,
      latestEventSeq: row.latest_seq,
    }));
  });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const onlyOrg = args.includes('--org') ? args[args.indexOf('--org') + 1] : undefined;
  const asJson = args.includes('--json');

  const orgs = onlyOrg ? [onlyOrg] : await organizationIds();
  const mismatches: Mismatch[] = [];
  for (const org of orgs) mismatches.push(...(await mismatchesForOrg(org)));

  if (asJson) {
    console.log(JSON.stringify({ organizationsChecked: orgs.length, mismatches }, null, 2));
    return;
  }
  console.log(`Organizations checked: ${orgs.length}. Mismatched state rows: ${mismatches.length}.`);
  for (const m of mismatches) {
    console.log(
      `\n${m.organizationId} / installation ${m.installationId} / subject ${m.clientConsentId} / v${m.policyVersion} / ${m.category}` +
      `\n  state:        decision=${m.stateDecision} event_seq=${m.stateEventSeq}` +
      `\n  latest event: decision=${m.latestEventDecision} event_seq=${m.latestEventSeq}`,
    );
  }
  if (mismatches.length === 0) console.log('No mismatches found.');
  else console.log(`\n${mismatches.length} mismatch(es) found. This script changes nothing - any correction needs separate authorization.`);
}

main().then(() => closeEngagePool().then(() => process.exit(0)), (err) => {
  console.error('[engage] consent state audit failed:', err instanceof Error ? err.name : 'error');
  process.exit(1);
});
