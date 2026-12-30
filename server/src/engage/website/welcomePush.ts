import type { PoolClient } from 'pg';
import { withEngageTenant } from '../db.js';
import { loadInstallationOrigin } from './pushCampaigns.js';
import { loadReadyPush, saveReadyPushOn, stopReadyPush, type ReadyPush, type ReadyPushInput, type ReadyPushKind } from './readyPush.js';

/** The welcome push of a website (PX-09, ADR-049): "someone subscribes -> one push". */
const WELCOME: ReadyPushKind = { name: 'welcome-push', title: 'Welcome push', stepId: 'welcome', reEntry: 'never', trigger: 'push_subscribed' };

async function load(c: PoolClient, orgId: string, installationId: string): Promise<ReadyPush> {
  const { trigger: _, ...welcome } = await loadReadyPush(c, orgId, installationId, WELCOME);
  return welcome;
}

export function getWelcomePush(orgId: string, installationId: string): Promise<ReadyPush> {
  return withEngageTenant(orgId, async (c) => {
    await loadInstallationOrigin(c, orgId, installationId, true); // 404 for another shop's website
    return load(c, orgId, installationId);
  });
}

export function saveWelcomePush(orgId: string, userId: string, installationId: string, raw: ReadyPushInput): Promise<ReadyPush> {
  return withEngageTenant(orgId, async (c) => {
    await saveReadyPushOn(c, orgId, userId, installationId, WELCOME, { type: 'push_subscribed', website: installationId }, raw);
    return load(c, orgId, installationId);
  });
}

export async function stopWelcomePush(orgId: string, userId: string, installationId: string): Promise<ReadyPush> {
  await stopReadyPush(orgId, userId, installationId, WELCOME);
  return getWelcomePush(orgId, installationId);
}
