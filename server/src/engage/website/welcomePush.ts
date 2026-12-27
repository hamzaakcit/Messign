import type { PoolClient } from 'pg';
import { pushStepResultsOn, type PushStepResult } from '../analytics/journeyAnalytics.js';
import { withEngageTenant } from '../db.js';
import type { JourneyDefinition, JourneyStep } from '../journeys/definition.js';
import {
  activateJourneyVersionOn, addJourneyVersionOn, approveJourneyVersionOn, createJourneyOn, deactivateJourney, JourneyConflictError,
} from '../journeys/journeys.js';
import { logInfo } from '../log.js';
import { WebsiteError } from './errors.js';
import { assertOwnPages, loadInstallationOrigin } from './pushCampaigns.js';
import { pushCampaignHold, type PushCampaignHold } from './pushHold.js';
import { validateContent, type SendTestPushInput } from './pushTestSend.js';

/**
 * The welcome push of a website (PX-09, ADR-049): the ready-made journey with one step, "someone subscribes -> one push".
 *
 * It is an ordinary journey with the key welcome-push-<website>, so it can be changed in Journeys too, for example into two
 * pushes with some days between them. Then this screen shows it and can stop it, and leaves the text to Journeys (`simple`
 * false). Switching it on stores what the person just read as a new version that they approve and activate in one go, as a
 * one-off campaign does (ADR-018). It counts from then on: whoever subscribed earlier gets nothing.
 */

export interface WelcomePushContent { title: string; body: string | null; destinationUrl: string | null; iconUrl: string | null; imageUrl: string | null }
export interface WelcomePush {
  on: boolean;
  /** Null: never made. */
  journeyId: string | null;
  /** The newest version's first push. */
  content: WelcomePushContent | null;
  /** Made of one push and nothing else, so this screen can change it. */
  simple: boolean;
  results: Omit<PushStepResult, 'step'>;
  /** Why it would not go out right now, whether it is on or not. */
  heldReason: PushCampaignHold | null;
}

export const welcomeJourneyKey = (installationId: string): string => `welcome-push-${installationId.slice(0, 8)}`;

const isPush = (s: JourneyStep): s is Extract<JourneyStep, { type: 'push' }> => s.type === 'push';

async function load(c: PoolClient, orgId: string, installationId: string): Promise<WelcomePush> {
  const heldReason = await pushCampaignHold(c, orgId, installationId);
  const row = (await c.query<{ journey_id: string; running: boolean; definition: JourneyDefinition }>(
    `SELECT j.id AS journey_id, v.definition, a.id IS NOT NULL AS running
       FROM engage.journeys j
       LEFT JOIN engage.journey_versions a ON a.organization_id = j.organization_id AND a.journey_id = j.id AND a.activated_at IS NOT NULL AND a.deactivated_at IS NULL
       JOIN LATERAL (SELECT definition FROM engage.journey_versions x WHERE x.organization_id = j.organization_id AND x.journey_id = j.id
                      ORDER BY x.id = a.id DESC NULLS LAST, x.version DESC LIMIT 1) v ON true
      WHERE j.organization_id = $1 AND j.key = $2`, [orgId, welcomeJourneyKey(installationId)])).rows[0];
  const nothing = { waiting: 0, sent: 0, received: 0, clicked: 0, notSent: 0 };
  if (!row) return { on: false, journeyId: null, content: null, simple: true, results: nothing, heldReason };
  const { trigger, steps } = row.definition;
  const push = steps.find(isPush);
  const results = (await pushStepResultsOn(c, orgId, row.journey_id)).reduce((sum, r) => ({
    waiting: sum.waiting + r.waiting, sent: sum.sent + r.sent, received: sum.received + r.received, clicked: sum.clicked + r.clicked, notSent: sum.notSent + r.notSent,
  }), nothing);
  return {
    on: row.running, journeyId: row.journey_id, results, heldReason,
    content: push ? { title: push.title, body: push.body ?? null, destinationUrl: push.url ?? null, iconUrl: push.icon ?? null, imageUrl: push.image ?? null } : null,
    simple: push !== undefined && trigger.type === 'push_subscribed' && trigger.website === installationId && steps.every((s) => s === push || s.type === 'exit'),
  };
}

export function getWelcomePush(orgId: string, installationId: string): Promise<WelcomePush> {
  return withEngageTenant(orgId, async (c) => {
    await loadInstallationOrigin(c, orgId, installationId, true); // 404 for another shop's website
    return load(c, orgId, installationId);
  });
}

/** Switches it on with this text, or changes the text of the one that is on. */
export async function saveWelcomePush(orgId: string, userId: string, installationId: string, raw: Omit<SendTestPushInput, 'subscriptionId'>): Promise<WelcomePush> {
  const { actions, ...content } = validateContent(raw);
  if (actions.length) throw new WebsiteError(400, 'A welcome push has no buttons', 'invalid');
  return withEngageTenant(orgId, async (c) => {
    const origin = await loadInstallationOrigin(c, orgId, installationId);
    assertOwnPages(origin, content.destinationUrl, []);
    const now = await load(c, orgId, installationId);
    // A screen that was opened before someone added steps in Journeys must not throw those away.
    if (!now.simple) throw new WebsiteError(409, 'This journey was changed in Journeys', 'changed_in_journeys');
    const definition = {
      trigger: { type: 'push_subscribed', website: installationId }, re_entry: 'never', holdout_percent: 0,
      steps: [{
        id: 'welcome', type: 'push', title: content.title, ...(content.body ? { body: content.body } : {}), ...(content.destinationUrl ? { url: content.destinationUrl } : {}),
        ...(content.iconUrl ? { icon: content.iconUrl } : {}), ...(content.imageUrl ? { image: content.imageUrl } : {}),
      }],
    };
    try {
      let journeyId = now.journeyId;
      let version: number;
      if (journeyId) version = (await addJourneyVersionOn(c, orgId, userId, journeyId, definition)).version;
      else {
        const made = await createJourneyOn(c, orgId, userId, { key: welcomeJourneyKey(installationId), name: `Welcome push: ${new URL(origin).host}`.slice(0, 200), definition });
        journeyId = made.journey.id;
        version = made.version.version;
      }
      await approveJourneyVersionOn(c, orgId, userId, journeyId, version);
      await activateJourneyVersionOn(c, orgId, userId, journeyId, version);
      logInfo('welcome push on', { organizationId: orgId, installationId, journeyId, version });
    } catch (err) {
      if (err instanceof JourneyConflictError) throw new WebsiteError(409, 'Someone changed this at the same moment. Try again.', 'conflict');
      throw err;
    }
    return load(c, orgId, installationId);
  });
}

export async function stopWelcomePush(orgId: string, userId: string, installationId: string): Promise<WelcomePush> {
  const { journeyId } = await getWelcomePush(orgId, installationId);
  if (journeyId) await deactivateJourney(orgId, userId, journeyId);
  logInfo('welcome push off', { organizationId: orgId, installationId, journeyId });
  return getWelcomePush(orgId, installationId);
}
