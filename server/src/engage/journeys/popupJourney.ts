import type { PoolClient } from 'pg';
import { errorFields, logError } from '../log.js';
import { codeListsBefore, type DefinitionIssue, type JourneyDefinition } from './definition.js';
import { enroll } from './enroll.js';

/**
 * Journeys that start when someone sends the form of a pop-up (PX-11, ADR-050). They run for the customer that the answer
 * belongs to: the one with that address, or the new one that the answer made.
 */

/** The pop-up is on the website, the code lists are the shop's, and a code that somebody is reminded of has an end. */
export async function popupAndCodeIssues(c: PoolClient, orgId: string, d: JourneyDefinition): Promise<DefinitionIssue[]> {
  const issues: DefinitionIssue[] = [];
  if (d.trigger.type === 'popup_answered') {
    const found = await c.query(
      `SELECT 1 FROM engage.website_popup_campaigns WHERE organization_id = $1 AND installation_id = $2 AND id = $3`, [orgId, d.trigger.website, d.trigger.popup]);
    if (!found.rowCount) issues.push({ path: 'trigger.popup', message: 'no pop-up with this id on this website' });
  }
  const wanted = [...new Set(d.steps.flatMap((s) => (s.type === 'code' ? [s.list] : [])))];
  if (!wanted.length) return issues;
  const lists = new Map((await c.query<{ id: string; ends: boolean }>(
    `SELECT id, num_nonnulls(valid_days, ends_on) = 1 AS ends FROM engage.code_lists WHERE organization_id = $1 AND id = ANY($2::uuid[])`, [orgId, wanted])).rows.map((r) => [r.id, r.ends]));
  for (const s of d.steps) {
    if (s.type === 'code' && !lists.has(s.list)) issues.push({ path: `steps.${s.id}.list`, message: 'no code list with this id' });
    if (s.type === 'wait_code_end' && codeListsBefore(d.steps, s.id).some((id) => id !== null && lists.get(id) === false)) {
      issues.push({ path: `steps.${s.id}`, message: 'the codes of this list have no end, so there is nothing to remind of' });
    }
  }
  return issues;
}

/**
 * Someone has just answered this pop-up: their customer enters every running journey that waits for that. Inside the transaction
 * that saves the answer; a failure here never costs the answer. True when something started.
 */
export async function startPopupJourneys(c: PoolClient, orgId: string, campaignId: string, profileId: string, leadId: string): Promise<boolean> {
  await c.query('SAVEPOINT popup_journeys');
  try {
    const running = (await c.query<{ journey_id: string; version_id: string; definition: JourneyDefinition }>(
      `SELECT journey_id, id AS version_id, definition FROM engage.journey_versions
        WHERE organization_id = $1 AND activated_at IS NOT NULL AND deactivated_at IS NULL
          AND definition->'trigger'->>'type' = 'popup_answered' AND definition->'trigger'->>'popup' = $2
        ORDER BY journey_id`, [orgId, campaignId])).rows;
    const now = new Date();
    let started = false;
    for (const j of running) {
      const out = await enroll(c, orgId, {
        journeyId: j.journey_id, versionId: j.version_id, profileId, kind: 'popup_answered', key: `popup:${leadId}`,
        requestHash: null, payload: {}, enteredAt: now, definition: j.definition, now,
      });
      if ('id' in out) started = true;
    }
    await c.query('RELEASE SAVEPOINT popup_journeys');
    return started;
  } catch (err) {
    await c.query('ROLLBACK TO SAVEPOINT popup_journeys');
    logError('journeys for a pop-up answer not started', { organizationId: orgId, campaignId, ...errorFields(err) });
    return false;
  }
}
