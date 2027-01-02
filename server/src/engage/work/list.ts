import { isDeepStrictEqual } from 'node:util';
import { withEngageTenant } from '../db.js';
import type { JourneyDefinition } from '../journeys/definition.js';
import { webPushHold, type WebPushHold } from '../messaging/gate.js';
import type { PopupDesignDocument, PopupNode } from '../website/popupSchema.js';
import { websiteHolds, type WebsiteHold } from '../website/pushHold.js';

/**
 * Everything a shop makes, in one answer (LW-11, ADR-070): emails, designs nobody has got yet, automatic messages, pop-ups and
 * notifications, each with where it stands. This file decides what is true; the client only says it
 * (client/src/engage/work/words.ts). It reads the records each kind already has and stores nothing of its own. What takes
 * counting is a second question (numbers.ts), so the list is quick however large the shop is.
 */

export type WorkKind = 'design' | 'email' | 'automatic' | 'popup' | 'notification';
export type WorkState =
  | 'making' // Lucy is still at it
  | 'failed' // Lucy did not get to an end
  | 'draft' // nobody has got or seen it
  | 'stuck' // an email from before sending went on by itself: somebody has to say "go on"
  | 'later' | 'going' | 'on' | 'off'
  | 'sent' | 'ended'
  | 'stopped' // a person ended it on the way
  | 'not_sent'; // it was let go, and there was nobody for it

export interface WorkItem {
  kind: WorkKind;
  id: string;
  name: string;
  state: WorkState;
  /** How it reaches people. Null for a pop-up. */
  channel: 'email' | 'whatsapp' | 'push' | null;
  /** The moment that belongs to the state: since when, on which day, when it starts, or when somebody last worked on it. */
  at: string | null;
  endsAt: string | null;
  /** Something newer than what people get was saved and is not live. */
  changed: boolean;
  site: { id: string; origin: string } | null;
  /** Why the website lets nobody see it, although it is on. */
  hidden: WebsiteHold | null;
  /** An email, an automatic message: where its results are. */
  journeyId: string | null;
  /** An email: how many people were on its list when it was let go. */
  audience: number | null;
  /** Some people were left out on purpose, so there is something to compare with. */
  compared: boolean;
  /** What a new email like this one starts with. */
  templateId: string | null;
  segmentId: string | null;
  /** A pop-up people answer, and not only read. */
  asks: boolean;
  /** One of the two notifications that are switched on with one button; they are changed where they were made. */
  ready: 'welcome' | 'cart' | null;
}
export interface Work {
  items: WorkItem[];
  /** Notifications do not go out now, whatever their own state says. Emails: GET /settings/state. */
  pushHold: WebPushHold | null;
  /** There is more than this list holds. */
  more: boolean;
}

type Tx = Parameters<Parameters<typeof withEngageTenant>[1]>[0];
type Site = { id: string; origin: string };
type Sites = Map<string, Site & { hold: WebsiteHold | null }>;

/** Of each kind that only grows. Older ones are still in the records, and in no one's way here. */
const NEWEST = 100;
const DESIGNS = 40;
/** A design takes a minute or two. One that is still being made after this long is not being made any more. */
const MAKING_MINUTES = 30;

const iso = (d: Date | null): string | null => d?.toISOString() ?? null;
const NOTHING = { endsAt: null, changed: false, site: null, hidden: null, journeyId: null, audience: null, compared: false, templateId: null, segmentId: null, asks: false, ready: null } as const;

/** The key of the template a design becomes when it is published (publish-template.bridge.ts). */
const STUDIO_KEY = `'studio-' || left(replace(p.id::text, '-', ''), 20)`;

/** Designs made with Lucy that no email and no automatic message has used. */
async function designs(c: Tx, orgId: string): Promise<WorkItem[]> {
  const rows = (await c.query<{ id: string; title: string; subject: string | null; status: string; fresh: boolean; updated_at: Date; template_id: string | null }>(
    `SELECT p.id, p.title, g.subject, p.latest_status AS status, p.updated_at > now() - make_interval(mins => $2) AS fresh, p.updated_at, t.id AS template_id
       FROM engage.ai_email_projects p
       LEFT JOIN engage.templates t ON t.organization_id = p.organization_id AND t.key = ${STUDIO_KEY}
       LEFT JOIN LATERAL (SELECT COALESCE(NULLIF(btrim(x.copy_deck ->> 'subjectLine'), ''), p.title) AS subject FROM engage.ai_email_generations x
                           WHERE x.organization_id = p.organization_id AND x.project_id = p.id AND x.compiled_html IS NOT NULL
                           ORDER BY x.version_number DESC LIMIT 1) g ON true
      WHERE p.organization_id = $1
        AND NOT EXISTS (SELECT 1 FROM engage.campaigns k WHERE k.organization_id = p.organization_id AND k.template_key = ${STUDIO_KEY})
        AND NOT EXISTS (SELECT 1 FROM engage.journey_versions v CROSS JOIN LATERAL jsonb_array_elements(v.definition -> 'steps') s
                         WHERE v.organization_id = p.organization_id AND s ->> 'template' = ${STUDIO_KEY})
      ORDER BY p.updated_at DESC LIMIT ${DESIGNS}`, [orgId, MAKING_MINUTES])).rows;
  return rows.map((r) => ({
    ...NOTHING, kind: 'design', id: r.id, channel: 'email', at: iso(r.updated_at), templateId: r.template_id,
    // A subject may greet by name; a name in a list does not.
    name: (r.subject ?? r.title).replace(/\s*\{\{[^}]*\}\}/g, '').trim() || r.title,
    state: (r.status === 'queued' || r.status === 'generating') && r.fresh ? 'making' : r.subject === null ? 'failed' : 'draft',
  }));
}

/** How many waiting emails are looked at from each end of the queue. */
const PEEK = 250;
/** An email that has not gone out a day after it was made does not go out any more (engage.messages.expires_at). */
const DAY_MS = 86_400_000;

/**
 * The emails whose customers are all in, and that still wait in the queue. There is no way from a waiting message to its email but
 * by looking each one up, and right after a large send there are hundreds of thousands. So both ends of the queue are looked at:
 * with no more than that in it the answer is exact. With more, an email of the last day counts as on its way until the queue is
 * short enough to know; its own number (numbers.ts) is exact either way.
 */
async function stillWaiting(c: Tx, orgId: string, sent: Array<{ journey_id: string; finished_at: Date | null }>, now: Date): Promise<Set<string>> {
  if (!sent.length) return new Set();
  const end = (order: string) => `(SELECT id FROM engage.messages WHERE organization_id = $1 AND channel_account_id = a.id AND send_priority = 2 AND status = 'queued'
                                    ORDER BY next_attempt_at ${order} LIMIT ${PEEK})`;
  const seen = (await c.query<{ journey_id: string | null; n: number }>(
    `WITH waiting AS MATERIALIZED (SELECT m.id FROM engage.channel_accounts a CROSS JOIN LATERAL (${end('ASC')} UNION ${end('DESC')}) m WHERE a.organization_id = $1),
          found AS (SELECT (SELECT e.journey_id FROM engage.enrollments e WHERE e.organization_id = $1
                     AND e.id = (SELECT x.enrollment_id FROM engage.enrollment_steps x WHERE x.organization_id = $1 AND x.message_id = w.id)) AS journey_id FROM waiting w)
     SELECT journey_id, count(*)::int AS n FROM found GROUP BY journey_id`, [orgId])).rows;
  const short = seen.reduce((n, r) => n + r.n, 0) < PEEK;
  return new Set([
    ...seen.flatMap((r) => (r.journey_id ? [r.journey_id] : [])),
    ...(short ? [] : sent.filter((k) => k.finished_at && now.getTime() - k.finished_at.getTime() < DAY_MS).map((k) => k.journey_id)),
  ]);
}

async function emails(c: Tx, orgId: string, now: Date): Promise<WorkItem[]> {
  const rows = (await c.query<{
    id: string; name: string; status: string; audience: number | null; holdout_percent: number; created_at: Date; finished_at: Date | null; queued_at: Date | null;
    journey_id: string; stopped_at: Date | null; template_id: string | null; channel: 'email' | 'whatsapp' | null; segment_id: string | null; entering: boolean;
  }>(
    `SELECT k.id, k.name, k.status, COALESCE(k.audience_total, NULLIF(k.matched, 0)) AS audience, k.holdout_percent, k.created_at, k.finished_at, k.queued_at, k.journey_id,
            v.deactivated_at AS stopped_at, t.id AS template_id, t.channel, s.id AS segment_id,
            EXISTS (SELECT 1 FROM engage.enrollments e WHERE e.organization_id = k.organization_id AND e.journey_id = k.journey_id AND e.status = 'active') AS entering
       FROM (SELECT * FROM engage.campaigns WHERE organization_id = $1 ORDER BY created_at DESC LIMIT ${NEWEST}) k
       JOIN engage.journey_versions v ON v.organization_id = k.organization_id AND v.journey_id = k.journey_id AND v.version = 1
       LEFT JOIN engage.templates t ON t.organization_id = k.organization_id AND t.key = k.template_key
       LEFT JOIN engage.segments s ON s.organization_id = k.organization_id AND s.key = k.segment_key
      ORDER BY k.created_at DESC`, [orgId])).rows;
  const waiting = await stillWaiting(c, orgId, rows.filter((r) => r.status === 'sent' && !r.entering && !r.stopped_at), now);
  const stateOf = (r: (typeof rows)[number]): WorkState => {
    // Somebody stopped it on the way: from that moment the gate lets none of its emails out, whatever is still in the queue.
    if (r.stopped_at) return 'stopped';
    if (r.status === 'failed') return 'not_sent';
    if (r.status === 'sending') return r.queued_at ? 'going' : 'stuck';
    return r.entering || waiting.has(r.journey_id) ? 'going' : 'sent';
  };
  return rows.map((r) => {
    const state = stateOf(r);
    return {
      ...NOTHING, kind: 'email', id: r.id, name: r.name, state, channel: r.channel ?? 'email',
      at: iso(r.stopped_at ?? r.created_at), audience: r.audience,
      journeyId: r.journey_id, compared: r.holdout_percent > 0, templateId: r.template_id, segmentId: r.segment_id,
    };
  });
}

interface VersionRow { journey_id: string; id: string; created_at: Date; activated_at: Date | null; deactivated_at: Date | null }

/** A new version takes over from the one before in one moment. So "on since" is the day somebody turned it on, and not the day of the last change. */
export function onSince(versions: Array<Pick<VersionRow, 'activated_at' | 'deactivated_at'>>): Date | null {
  const ran = versions.filter((v) => v.activated_at).sort((a, b) => b.activated_at!.getTime() - a.activated_at!.getTime());
  if (!ran[0] || ran[0].deactivated_at) return null;
  let since = ran[0].activated_at!;
  for (const before of ran.slice(1)) {
    if (!before.deactivated_at || since.getTime() - before.deactivated_at.getTime() > 2000) break;
    since = before.activated_at!;
  }
  return since;
}

const READY = { 'welcome-push': 'welcome', 'cart-reminder': 'cart' } as const;

async function automatics(c: Tx, orgId: string, sites: Sites): Promise<WorkItem[]> {
  const journeys = (await c.query<{ id: string; key: string; name: string }>(
    `SELECT j.id, j.key, j.name FROM engage.journeys j
      WHERE j.organization_id = $1 AND NOT EXISTS (SELECT 1 FROM engage.campaigns k WHERE k.organization_id = j.organization_id AND k.journey_id = j.id)
      ORDER BY j.created_at DESC`, [orgId])).rows;
  if (!journeys.length) return [];
  const versions = new Map<string, VersionRow[]>();
  for (const v of (await c.query<VersionRow>(
    `SELECT journey_id, id, created_at, activated_at, deactivated_at FROM engage.journey_versions
      WHERE organization_id = $1 AND journey_id = ANY($2::uuid[]) ORDER BY version DESC`, [orgId, journeys.map((j) => j.id)])).rows) {
    versions.set(v.journey_id, [...(versions.get(v.journey_id) ?? []), v]);
  }
  /** What people get, or last got; before that, what somebody is working on. */
  const shown = (all: VersionRow[]): VersionRow => all.find((v) => v.activated_at && !v.deactivated_at) ?? all.find((v) => v.activated_at) ?? all[0]!;
  const definitions = new Map((await c.query<{ id: string; definition: JourneyDefinition }>(
    `SELECT id, definition FROM engage.journey_versions WHERE organization_id = $1 AND id = ANY($2::uuid[])`,
    [orgId, journeys.flatMap((j) => (versions.has(j.id) ? [shown(versions.get(j.id)!).id] : []))])).rows.map((r) => [r.id, r.definition]));

  return journeys.flatMap((j): WorkItem[] => {
    const all = versions.get(j.id);
    if (!all) return [];
    const definition = definitions.get(shown(all).id)!;
    const ran = all.filter((v) => v.activated_at);
    const since = onSince(all);
    const state: WorkState = since ? 'on' : ran.length ? 'off' : 'draft';
    const first = definition.steps.find((s) => s.type === 'message' || s.type === 'push');
    const channel = first?.type === 'message' ? first.channel : first ? 'push' : null;
    const { trigger } = definition;
    const site = 'website' in trigger ? sites.get(trigger.website) : undefined;
    const kind = (Object.keys(READY) as Array<keyof typeof READY>).find((k) => site && j.key === `${k}-${site.id.slice(0, 8)}`);
    return [{
      ...NOTHING, kind: 'automatic', id: j.id, name: j.name, state, channel, journeyId: j.id,
      at: iso(since ?? (state === 'off' ? ran.map((v) => v.deactivated_at!).sort((a, b) => b.getTime() - a.getTime())[0]! : all[0]!.created_at)),
      changed: ran.length > 0 && !all[0]!.activated_at, compared: definition.holdout_percent > 0,
      site: site ? { id: site.id, origin: site.origin } : null,
      // An email does not need the website; a notification does.
      hidden: channel === 'push' ? site?.hold ?? null : null,
      ready: kind ? READY[kind] : null,
    }];
  });
}

/**
 * Saving never changes a pop-up people see, only publishing does (ADR-027), so the two designs tell whether something waits.
 * As the editor sees it (client popupEditor/liveChanges.ts): layer names are its own, and no children is the same as none.
 */
function forVisitors({ name: _name, children, ...node }: PopupNode): unknown {
  return children?.length ? { ...node, children: children.map(forVisitors) } : node;
}
const differs = (saved: PopupDesignDocument, live: PopupDesignDocument): boolean =>
  !isDeepStrictEqual({ ...saved, root: forVisitors(saved.root) }, { ...live, root: forVisitors(live.root) });

async function popups(c: Tx, orgId: string, sites: Sites, now: Date): Promise<WorkItem[]> {
  const rows = (await c.query<{
    id: string; installation_id: string; name: string; status: string; scheduled_at: Date | null; ends_at: Date | null; updated_at: Date; worked_at: Date;
    published: boolean; asks: boolean; other_format: boolean; pairs: Array<{ saved: PopupDesignDocument; live: PopupDesignDocument }> | null;
  }>(
    `SELECT k.id, k.installation_id, k.name, k.status, k.scheduled_at, k.ends_at, k.updated_at, x.*
       FROM engage.website_popup_campaigns k
       CROSS JOIN LATERAL (
         SELECT GREATEST(k.updated_at, max(d.updated_at)) AS worked_at, count(l.id) > 0 AS published,
                bool_or(jsonb_path_exists(COALESCE(l.design_document, d.design_document), '$.** ? (@.type == "form")')) AS asks,
                COALESCE(bool_or(v.status = 'running' AND l.format <> d.format), false) AS other_format,
                jsonb_agg(jsonb_build_object('saved', d.design_document, 'live', l.design_document))
                  FILTER (WHERE v.status = 'running' AND l.design_document <> d.design_document) AS pairs
           FROM engage.website_popup_campaign_variants v
           JOIN engage.website_popup_campaign_versions d ON d.organization_id = v.organization_id AND d.variant_id = v.id AND d.published_at IS NULL
           LEFT JOIN engage.website_popup_campaign_versions l ON l.organization_id = v.organization_id AND l.variant_id = v.id AND l.published_at IS NOT NULL AND l.superseded_at IS NULL
          WHERE v.organization_id = k.organization_id AND v.campaign_id = k.id) x
      WHERE k.organization_id = $1 AND (k.status <> 'archived' OR x.published)
      ORDER BY k.status = 'archived', k.updated_at DESC LIMIT ${NEWEST}`, [orgId])).rows;
  const stateOf = (r: (typeof rows)[number]): [WorkState, Date | null] => {
    if (r.status === 'draft') return ['draft', r.worked_at];
    if (r.status === 'active') return ['on', null];
    if (r.status === 'paused') return ['off', null];
    if (r.status === 'archived') return ['ended', r.updated_at];
    if (r.scheduled_at && r.scheduled_at > now) return ['later', r.scheduled_at];
    return r.ends_at && r.ends_at <= now ? ['ended', r.ends_at] : ['on', r.scheduled_at];
  };
  return rows.map((r) => {
    const [state, at] = stateOf(r);
    const site = sites.get(r.installation_id);
    return {
      ...NOTHING, kind: 'popup', id: r.id, name: r.name, state, channel: null, at: iso(at), endsAt: iso(r.ends_at), asks: r.asks,
      changed: (state === 'on' || state === 'off' || state === 'later') && (r.other_format || (r.pairs ?? []).some((p) => differs(p.saved, p.live))),
      site: site ? { id: site.id, origin: site.origin } : null, hidden: site?.hold ?? null,
    };
  });
}

async function notifications(c: Tx, orgId: string, sites: Sites, now: Date): Promise<WorkItem[]> {
  const rows = (await c.query<{ id: string; installation_id: string; name: string; status: string; scheduled_at: Date | null; updated_at: Date; waiting: boolean; anybody: boolean }>(
    `SELECT k.id, k.installation_id, k.name, k.status, k.scheduled_at, k.updated_at,
            EXISTS (SELECT 1 FROM engage.website_push_sends s WHERE s.campaign_id = k.id AND s.status = 'queued')
              OR EXISTS (SELECT 1 FROM engage.website_push_sends s WHERE s.campaign_id = k.id AND s.status = 'sending') AS waiting,
            EXISTS (SELECT 1 FROM engage.website_push_sends s WHERE s.campaign_id = k.id) AS anybody
       FROM engage.website_push_campaigns k
      WHERE k.organization_id = $1 AND k.journey_version_id IS NULL ORDER BY k.created_at DESC LIMIT ${NEWEST}`, [orgId])).rows;
  const stateOf = (r: (typeof rows)[number]): [WorkState, Date | null] => {
    if (r.status === 'draft') return ['draft', r.updated_at];
    if (r.status === 'paused') return ['off', null];
    if (r.status === 'canceled') return ['stopped', r.updated_at];
    if (r.scheduled_at && r.scheduled_at > now) return ['later', r.scheduled_at];
    return [r.waiting ? 'going' : r.anybody ? 'sent' : 'not_sent', r.scheduled_at];
  };
  return rows.map((r) => {
    const [state, at] = stateOf(r);
    const site = sites.get(r.installation_id);
    return {
      ...NOTHING, kind: 'notification', id: r.id, name: r.name, state, channel: 'push', at: iso(at),
      site: site ? { id: site.id, origin: site.origin } : null, hidden: site?.hold ?? null,
    };
  });
}

export async function listWork(orgId: string, now = new Date()): Promise<Work> {
  return withEngageTenant(orgId, async (c) => {
    const holds = await websiteHolds(c, orgId, now);
    const sites: Sites = new Map((await c.query<Site>(`SELECT id, origin FROM engage.website_installations WHERE organization_id = $1`, [orgId])).rows
      .map((s) => [s.id, { ...s, hold: holds.get(s.id) ?? null }]));
    const [d, e, a, p, n] = [await designs(c, orgId), await emails(c, orgId, now), await automatics(c, orgId, sites), await popups(c, orgId, sites, now), await notifications(c, orgId, sites, now)];
    return {
      items: [...d, ...e, ...a, ...p, ...n], pushHold: await webPushHold(c, orgId, 'campaign'),
      more: d.length === DESIGNS || [e, p, n].some((x) => x.length === NEWEST),
    };
  });
}
