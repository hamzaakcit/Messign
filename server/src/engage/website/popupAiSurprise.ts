import { withEngageTenant } from '../db.js';
import { WebsiteError } from './errors.js';
import { askForVersions, readTask, VERSION_COUNT, type PopupAudience, type PopupGoal, type PopupVersion } from './popupAiDraft.js';
import { loadVoice } from './popupVoice.js';
import { loadInstallationOrigin } from './pushCampaigns.js';
import { listShoppingDays, type ShoppingDayView } from './shoppingDays.js';

/**
 * "Surprise me" (PX-15, ADR-060): three ideas for a marketer who does not know what to write. The descriptions are ours, so
 * none of them promises anything: no discount, no gift, no date but that of a shopping day. Nothing is saved. Each idea is
 * a request to the model like any other and counts toward the tenant's monthly AI budget.
 */

interface Theme { brief: string; goal?: PopupGoal; audience?: PopupAudience }
const NO_OFFER = 'There is no discount, no gift and no other offer.';
const THEMES: readonly Theme[] = [
  { goal: 'email', brief: `Invite visitors to the newsletter: news about new products by email. Ask for the email address. ${NO_OFFER}` },
  { goal: 'push', brief: `Invite visitors to turn on browser notifications, so that they hear about new products first. ${NO_OFFER}` },
  { brief: `Show visitors what is new in the shop. The button leads to the new products. ${NO_OFFER}` },
  { audience: 'new', brief: `Welcome a visitor who is here for the first time, in a small box in the corner, and offer a good place to start. ${NO_OFFER}` },
  { brief: `Help a visitor who cannot decide and is about to leave: point to the products our team has chosen. ${NO_OFFER}` },
  { audience: 'returning', brief: `Welcome back a visitor who has been here before, and point to what is new. ${NO_OFFER}` },
  { brief: `Present our gift ideas for somebody they love, warm and elegant. ${NO_OFFER}` },
  { brief: `Introduce the new collection, bold and modern, with very few words. ${NO_OFFER}` },
];
/** A day further away than this is no idea for now. */
const SOON = 45 * 86_400_000;

/** Three themes for the given press of the button. The next shopping day is one of the first three, when it is near. */
export function themesFor(round: number, now = new Date()): Theme[] {
  const near = listShoppingDays(now).filter((d) => d.last !== null && d.last - now.getTime() < SOON && !d.sale);
  const themes = [...near.slice(0, 1).map((d) => ({ brief: `${d.line} ${NO_OFFER}` })), ...THEMES];
  return Array.from({ length: VERSION_COUNT }, (_, i) => themes[(round * VERSION_COUNT + i) % themes.length]!);
}

export async function surprise(orgId: string, installationId: string, raw: { language?: unknown; round?: unknown; useVoice?: unknown }): Promise<{ versions: PopupVersion[]; leftOut: number }> {
  const round = raw.round ?? 0;
  if (typeof round !== 'number' || !Number.isInteger(round) || round < 0 || round > 1000) throw new WebsiteError(400, 'Invalid round', 'invalid');
  const themes = themesFor(round);
  const first = await readTask(orgId, installationId, { language: raw.language, useVoice: raw.useVoice, brief: themes[0]!.brief });
  return askForVersions(orgId, installationId, themes.map((t) => ({ ...first, brief: t.brief, goal: t.goal ?? null, audience: t.audience ?? null })));
}

/** What the form shows before anything is asked: the days that can be chosen, and the lines that show the shop's tone. */
export async function aiFormHelp(orgId: string, installationId: string): Promise<{ days: ShoppingDayView[]; voice: string[] }> {
  const voice = await withEngageTenant(orgId, async (c) => {
    await loadInstallationOrigin(c, orgId, installationId);
    return loadVoice(c, orgId, installationId);
  });
  return { days: listShoppingDays().map(({ last: _last, ...day }) => day), voice };
}
