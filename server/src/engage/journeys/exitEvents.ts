import type { PoolClient } from 'pg';
import { matches } from './conditions.js';
import type { JourneyDefinition } from './definition.js';

/** How many events of one customer a single check reads. */
export const MAX_EVENTS_SCANNED = 500;

/** The customer's side of an enrollment, as both the engine and the send gate need it to judge `exit_when`. */
export interface ExitSubject {
  profile_id: string | null; trigger_kind: string; trigger_key: string; entered_at: Date | string;
  payload: Record<string, unknown> | null; attributes: Record<string, unknown> | null;
}

/** The event that started the enrollment never counts as a later event (an exit or a wait on the same name). */
export const triggerEventId = (e: Pick<ExitSubject, 'trigger_kind' | 'trigger_key'>): string | null =>
  (e.trigger_kind === 'event' ? e.trigger_key.slice('event:'.length) : null);

export async function eventsSince(c: PoolClient, orgId: string, e: ExitSubject, names: string[], from: Date | string, to: Date | null): Promise<Array<{ name: string; properties: Record<string, unknown> }>> {
  return (await c.query<{ name: string; properties: Record<string, unknown> }>(
    `SELECT name, properties FROM engage.events
      WHERE organization_id = $1 AND profile_id = $2 AND name = ANY($3::text[]) AND occurred_at >= $4
        AND ($5::timestamptz IS NULL OR occurred_at <= $5) AND ($6::uuid IS NULL OR id <> $6::uuid)
      ORDER BY occurred_at LIMIT ${MAX_EVENTS_SCANNED}`, [orgId, e.profile_id, names, from, to, triggerEventId(e)])).rows;
}

/** The name of the event that ends this enrollment early, for example `order_completed`. Null while nothing did. */
export async function exitEventOn(c: PoolClient, orgId: string, e: ExitSubject, exitWhen: JourneyDefinition['exit_when'] | null): Promise<string | null> {
  if (!exitWhen?.length) return null;
  const evs = await eventsSince(c, orgId, e, [...new Set(exitWhen.map((x) => x.event))], e.entered_at, null);
  const base = { attributes: e.attributes ?? {}, payload: e.payload ?? {} };
  return evs.find((ev) => exitWhen.some((x) => x.event === ev.name && matches(x.filter, { ...base, event: ev.properties })))?.name ?? null;
}
