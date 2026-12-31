import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createCustomerSchema } from '../../engage/customerEntry.js';
import { describeIssues, trackSchema, triggerSchema, upsertSchema } from '../../engage/ingest.js';
import { validateDefinition } from '../../engage/journeys/definition.js';
import { validateSegmentDefinition } from '../../engage/segments/definition.js';
import { validatePopupDesign } from '../../engage/website/popupSchema.js';
import { validateToolArgsForExecution } from '../../services/ai/toolArgSchemas.js';
import { lucyBriefSchema } from '../../services/marketing/lucyStudio.js';

/**
 * What callers can see of validation: messages, paths, defaults and which values are accepted. Every expected value was
 * recorded on zod 3.25 before the move to zod 4 (WP-31a), so a change here is a change for API clients.
 */
type Schema = Parameters<typeof describeIssues>[0] extends infer E
  ? { safeParse: (v: unknown) => { success: true; data: unknown } | { success: false; error: E } }
  : never;
const issues = (schema: Schema, body: unknown) => {
  const r = schema.safeParse(body);
  return r.success ? [] : describeIssues(r.error);
};
const data = (schema: Schema, body: unknown) => {
  const r = schema.safeParse(body);
  if (!r.success) throw new Error(`rejected: ${JSON.stringify(describeIssues(r.error))}`);
  return r.data;
};

const event = { client_event_id: 'e1', external_id: 'c1', name: 'cart_updated', occurred_at: '2026-11-20T10:00:00Z' };
const message = { id: 'm', type: 'message', channel: 'email', template: 't', purpose: 'marketing' };
const journey = (patch: Record<string, unknown> = {}) => ({ trigger: { type: 'event', event: 'cart_updated' }, steps: [message], ...patch });
const journeyErrors = (input: unknown) => { const r = validateDefinition(input); return r.ok ? [] : r.errors; };
const segmentErrors = (input: unknown) => { const r = validateSegmentDefinition(input); return r.ok ? [] : r.errors; };
const popup = (...children: unknown[]) => ({ schemaVersion: 'popup-v1', root: { id: 'root', type: 'container', props: {}, children } });
const popupErrors = (input: unknown) => { const r = validatePopupDesign(input); return r.ok ? [] : r.errors; };

describe('ingestion API: messages', () => {
  it.each([
    [{}, [{ path: 'external_id', message: 'Required' }]],
    [undefined, [{ path: '(body)', message: 'Required' }]],
    [[], [{ path: '(body)', message: 'Expected object, received array' }]],
    [{ external_id: 5 }, [{ path: 'external_id', message: 'Expected string, received number' }]],
    [{ external_id: null }, [{ path: 'external_id', message: 'Expected string, received null' }]],
    [{ external_id: '' }, [{ path: 'external_id', message: 'String must contain at least 1 character(s)' }]],
    [{ external_id: 'x'.repeat(201) }, [{ path: 'external_id', message: 'String must contain at most 200 character(s)' }]],
    // One issue only: a value of the wrong type is not also measured.
    [{ external_id: [] }, [{ path: 'external_id', message: 'Expected string, received array' }]],
    [{ external_id: 'c1', organization_id: 'o', x: 1 }, [{ path: '(body)', message: "Unrecognized key(s) in object: 'organization_id', 'x'" }]],
    [{ external_id: 'c1', attributes: 'x' }, [{ path: 'attributes', message: 'Expected object, received string' }]],
    [{ external_id: 'c1', attributes: { a: 'y'.repeat(32_000) } }, [{ path: 'attributes', message: 'attributes are too large (max 32 KB)' }]],
    [{ external_id: 'c1', skip_triggers: 'yes' }, [{ path: 'skip_triggers', message: 'Expected boolean, received string' }]],
    [{ external_id: 'c1', consents: [{ channel: 'fax', status: 'granted' }] },
      [{ path: 'consents.0.channel', message: "Invalid enum value. Expected 'sms' | 'email' | 'call' | 'whatsapp', received 'fax'" }]],
    [{ external_id: 'c1', consents: [{ channel: 5, status: 'granted' }] },
      [{ path: 'consents.0.channel', message: "Expected 'sms' | 'email' | 'call' | 'whatsapp', received number" }]],
    [{ external_id: 'c1', consents: [{ status: 'granted' }] }, [{ path: 'consents.0.channel', message: 'Required' }]],
    [{ external_id: 'c1', consents: [{ channel: 'email', status: 'granted', recorded_at: 'yesterday' }] },
      [{ path: 'consents.0.recorded_at', message: 'Invalid datetime' }]],
    [{ external_id: 'c1', identifiers: { email: 'a'.repeat(321) } }, [{ path: 'identifiers.email', message: 'String must contain at most 320 character(s)' }]],
  ])('upsert %#', (body, expected) => {
    expect(issues(upsertSchema, body)).toEqual(expected);
  });

  it.each([
    [{}, [{ path: 'events', message: 'Required' }]],
    [{ events: {} }, [{ path: 'events', message: 'Expected array, received object' }]],
    [{ events: [] }, [{ path: 'events', message: 'Array must contain at least 1 element(s)' }]],
    [{ events: Array.from({ length: 501 }, () => event) }, [{ path: 'events', message: 'Array must contain at most 500 element(s)' }]],
    [{ events: [{ ...event, name: 'CartUpdated' }] }, [{ path: 'events.0.name', message: 'name must be lower_snake_case, up to 64 characters' }]],
    [{ events: [{ ...event, properties: [] }] }, [{ path: 'events.0.properties', message: 'Expected object, received array' }]],
    [{ events: [{ ...event, occurred_at: 5 }] }, [{ path: 'events.0.occurred_at', message: 'Expected string, received number' }]],
  ])('track %#', (body, expected) => {
    expect(issues(trackSchema, body)).toEqual(expected);
  });

  it('trigger: a too large payload, and at most 20 issues are returned', () => {
    expect(issues(triggerSchema, { external_id: 'c1', idempotency_key: 'k', payload: { a: 'y'.repeat(8_000) } }))
      .toEqual([{ path: 'payload', message: 'payload is too large' }]);
    expect(issues(trackSchema, { events: Array.from({ length: 30 }, () => 5) })).toHaveLength(20);
  });
});

describe('ingestion API: defaults and accepted values', () => {
  it('fills the same defaults and adds nothing else', () => {
    expect(data(upsertSchema, { external_id: 'c1' })).toStrictEqual({ external_id: 'c1' });
    expect(data(upsertSchema, { external_id: 'c1', consents: [{ channel: 'email', status: 'granted' }] }))
      .toStrictEqual({ external_id: 'c1', consents: [{ channel: 'email', status: 'granted', source: 'api' }] });
    expect(data(trackSchema, { events: [event] })).toStrictEqual({ events: [{ ...event, properties: {} }] });
    expect(data(triggerSchema, { external_id: 'c1', idempotency_key: 'k' })).toStrictEqual({ external_id: 'c1', idempotency_key: 'k', payload: {} });
  });

  it('a default object is a new one for every request', () => {
    const first = data(trackSchema, { events: [event] }) as { events: Array<{ properties: Record<string, unknown> }> };
    first.events[0]!.properties.changed = true;
    expect(data(trackSchema, { events: [event] })).toStrictEqual({ events: [{ ...event, properties: {} }] });
  });

  it.each([
    '2026-11-20T10:00:00Z', '2026-11-20T10:00:00.123456Z', '2026-11-20T10:00Z', '2026-11-20T10:00:00+03:00',
    '2026-11-20T10:00:00+0300', '2026-11-20T10:00+03:00', '2024-02-29T23:59:59-05:30',
  ])('accepts the time %s', (occurred_at) => {
    expect(issues(trackSchema, { events: [{ ...event, occurred_at }] })).toEqual([]);
  });

  it.each([
    '2026-11-20T10:00:00', '2026-11-20', '2026-11-20 10:00:00Z', '2026-11-20T10:00:00+03', '2026-02-30T10:00:00Z',
    '2026-11-20T24:00:00Z', ' 2026-11-20T10:00:00Z', '2026-11-20t10:00:00z',
  ])('refuses the time %s', (occurred_at) => {
    expect(issues(trackSchema, { events: [{ ...event, occurred_at }] })).toEqual([{ path: 'events.0.occurred_at', message: 'Invalid datetime' }]);
  });
});

describe('adding a customer by hand', () => {
  it('trims, fills the consent defaults and keeps its own messages', () => {
    expect(data(createCustomerSchema, { external_id: ' c1 ' })).toStrictEqual({ external_id: 'c1', email_consent: false, whatsapp_consent: false });
    // The customer ID may be left out (LW-03). createCustomer asks for an address then.
    expect(data(createCustomerSchema, { external_id: '   ' })).toStrictEqual({ external_id: '', email_consent: false, whatsapp_consent: false });
  });
});

describe('journey definitions', () => {
  it('fills exit_when, re_entry and the holdout', () => {
    expect(validateDefinition(journey())).toStrictEqual({
      ok: true,
      definition: { ...journey(), exit_when: [], re_entry: 'never', holdout_percent: 10 },
      templates: [{ key: 't', version: null, stepId: 'm', channel: 'email' }],
      segments: [],
    });
  });

  it.each([
    [undefined, [{ path: '(root)', message: 'Required' }]],
    [{}, [{ path: 'trigger', message: 'Required' }, { path: 'steps', message: 'Required' }]],
    [journey({ trigger: { type: 'webhook' } }),
      [{ path: 'trigger.type', message: "Invalid discriminator value. Expected 'event' | 'api' | 'segment' | 'date_attribute' | 'push_subscribed' | 'popup_answered' | 'cart_left'" }]],
    [journey({ trigger: 'event' }), [{ path: 'trigger', message: 'Expected object, received string' }]],
    [journey({ steps: [] }), [{ path: 'steps', message: 'Array must contain at least 1 element(s)' }]],
    [journey({ steps: [{ id: 'd', type: 'delay', minutes: 1.5 }] }), [{ path: 'steps[0].minutes', message: 'Expected integer, received float' }]],
    [journey({ steps: [{ id: 'd', type: 'delay', minutes: 0 }] }), [{ path: 'steps[0].minutes', message: 'Number must be greater than or equal to 1' }]],
    [journey({ holdout_percent: 51 }), [{ path: 'holdout_percent', message: 'Number must be less than or equal to 50' }]],
    [journey({ re_entry: 'always' }), [{ path: 're_entry', message: "Invalid enum value. Expected 'never' | 'after_exit', received 'always'" }]],
    [journey({ exitWhen: [] }), [{ path: '(root)', message: "Unrecognized key(s) in object: 'exitWhen'" }]],
    [journey({ trigger: { type: 'push_subscribed', website: 'x' } }), [{ path: 'trigger.website', message: 'must be the id of a website' }]],
    [journey({ steps: [{ ...message, channel: 'sms' }] }),
      [{ path: 'steps[0].channel', message: "Invalid enum value. Expected 'email' | 'whatsapp', received 'sms'" }]],
  ])('message %#', (input, expected) => {
    expect(journeyErrors(input)).toEqual(expected);
  });

  const filtered = (filter: unknown) => journey({ trigger: { type: 'event', event: 'cart_updated', filter } });

  it.each([
    // A bad value inside one kind of condition is reported as such, not as a bare "Invalid input".
    [{ field: 'x', op: 'eq', value: 1 },
      [{ path: 'trigger.filter.field', message: 'must be attributes.<name>, event.<name>, payload.<name>, consent.<channel> or reachable.<channel>' }]],
    [{ any: Array.from({ length: 11 }, () => ({ field: 'attributes.a', op: 'exists' })) },
      [{ path: 'trigger.filter.any', message: 'Array must contain at most 10 element(s)' }]],
    [{ field: 'attributes.a', op: 'in', value: [] }, [{ path: 'trigger.filter.value', message: 'Array must contain at least 1 element(s)' }]],
    [{ all: [], any: [] }, [
      { path: 'trigger.filter.all', message: 'Array must contain at least 1 element(s)' },
      { path: 'trigger.filter', message: "Unrecognized key(s) in object: 'any'" },
    ]],
    [{ not: { field: 'attributes.a', op: 'eq', value: 'v'.repeat(201) } },
      [{ path: 'trigger.filter.not.value', message: 'String must contain at most 200 character(s)' }]],
    [{ field: 'attributes.a', op: 'between', value: 1 }, [{ path: 'trigger.filter', message: 'Invalid input' }]],
    ['all', [{ path: 'trigger.filter', message: 'Invalid input' }]],
  ])('condition message %#', (filter, expected) => {
    expect(journeyErrors(filtered(filter))).toEqual(expected);
  });

  it('accepts a website id that is not an RFC uuid', () => {
    const trigger = { type: 'push_subscribed', website: '12345678-1234-1234-1234-123456789012' };
    expect(journeyErrors({ trigger, steps: [{ id: 'e', type: 'exit' }] })).toEqual([]);
  });
});

describe('segment definitions', () => {
  it.each([
    [{}, [{ path: 'where', message: 'Invalid input' }]],
    [{ where: { colour: 'red' } }, [{ path: 'where', message: 'Invalid input' }]],
    [{ where: { field: 'x', op: 'eq', value: 1 } }, [{ path: 'where.field', message: 'Invalid' }]],
    [{ where: { field: 5, op: 'exists' } }, [{ path: 'where', message: 'Invalid input' }]],
    [{ where: { field: 'orders.count', op: 'gte', value: 'a'.repeat(201) } }, [{ path: 'where.value', message: 'String must contain at most 200 character(s)' }]],
    [{ where: { all: [{ field: 'attributes.a', op: 'exists' }, { field: 'y', op: 'exists' }] } }, [{ path: 'where.all[1].field', message: 'Invalid' }]],
    [{ where: { field: 'attributes.a', op: 'exists' }, limit: 1 }, [{ path: '(root)', message: "Unrecognized key(s) in object: 'limit'" }]],
  ])('message %#', (input, expected) => {
    expect(segmentErrors(input)).toEqual(expected);
  });
});

describe('pop-up designs', () => {
  const button = (action: unknown) => ({ id: 'b', type: 'button', props: { label: 'Go', action } });
  const image = (src: string) => ({ id: 'i', type: 'image', props: { src, alt: '' } });
  const countdown = (endsAt: string) => ({ id: 'c', type: 'countdown', props: { endsAt, expiredBehavior: 'hide' } });

  it.each([
    [popup({ id: 'h', type: 'heading', props: { text: 'Hi', level: 7 } }), [{ path: 'root.children[0].props.level', message: 'Invalid input' }]],
    [popup({ id: 'x', type: 'video', props: {} }), [{ path: 'root.children[0].type', message: expect.stringMatching(/^Invalid discriminator value\. Expected 'heading' \| 'text' \|.*'step'$/) }]],
    [popup({ id: 'T', type: 'divider', props: { html: 'x' } }), [
      { path: 'root.children[0].id', message: 'must be 1-64 of a-z, 0-9 or -' },
      { path: 'root.children[0].props', message: "Unrecognized key(s) in object: 'html'" },
    ]],
    [{ ...popup(), schemaVersion: 'popup-v2' }, [{ path: 'schemaVersion', message: 'Invalid literal value, expected "popup-v1"' }]],
    [popup(button({ type: 'open_url', url: 'javascript:alert(1)' })), [{ path: 'root.children[0].props.action.url', message: 'must be an http(s) URL' }]],
    [popup(image('data:image/png;base64,x')), [{ path: 'root.children[0].props.src', message: 'must be an http(s) URL or a site-relative asset path' }]],
    [popup({ id: 'e', type: 'email_permission', props: { label: '  ' } }), [{ path: 'root.children[0].props.label', message: 'say what the visitor agrees to' }]],
    [popup({ id: 's', type: 'spacer', props: { height: 401 } }), [{ path: 'root.children[0].props.height', message: 'Number must be less than or equal to 400' }]],
    [popup(countdown('2026-12-01T10:00:00+03:00')), [{ path: 'root.children[0].props.endsAt', message: 'Invalid datetime' }]],
    [popup(...Array.from({ length: 31 }, (_, i) => ({ id: `d${i}`, type: 'divider', props: {} }))), [{ path: 'root.children', message: 'Array must contain at most 30 element(s)' }]],
  ])('message %#', (input, expected) => {
    expect(popupErrors(input)).toEqual(expected);
  });

  it('accepts a countdown without seconds, and keeps the document as it was sent', () => {
    const doc = popup(countdown('2026-12-01T10:00Z'), image(''), button({ type: 'open_url', url: 'https://shop.example/a b' }));
    expect(validatePopupDesign(doc)).toStrictEqual({ ok: true, document: doc });
  });
});

describe('tool arguments the model gets back', () => {
  it('names the fields in the same words', () => {
    expect(validateToolArgsForExecution('marketing:compliance_scan', { extra: 1 })).toEqual({
      ok: false,
      summary: expect.stringMatching(/^\[TOOL_ARGS_INVALID\] Fix the arguments and retry once\. Issues: [a-z_]+: Required.*Unrecognized key\(s\) in object: 'extra'\.$/),
    });
    expect(validateToolArgsForExecution('conversion:rate_simulator', { current_rate: '1' })).toEqual({
      ok: false,
      summary: expect.stringContaining('current_rate: Expected number, received string'),
    });
  });
});

describe('Lucy Studio brief', () => {
  const brief = {
    channel: 'instagram', title: 'T', goal: 'G', audience: 'A', tone: 'warm', creative: 'A vertical frame of flowers', language: 'en',
  };

  it('optional fields the model leaves out, or sends as null, are not an error', () => {
    expect(data(lucyBriefSchema, brief)).toStrictEqual(brief);
    expect(issues(lucyBriefSchema, { ...brief, product: null, tagline: '', format: 'x', shots: null, reelProfile: 'none', withAudio: null })).toEqual([]);
  });

  it('a reel without shots says so', () => {
    expect(issues(lucyBriefSchema, { ...brief, channel: 'reel' })).toEqual([{ path: 'shots', message: 'Reels need three to six shot directions' }]);
  });
});

describe('text length is counted in UTF-16 units, so an emoji is two', () => {
  const ok = '👍'.repeat(100);
  const long = `${ok}👍`;
  const tooLong = (max: number) => `String must contain at most ${max} character(s)`;

  it('ingestion', () => {
    expect(issues(upsertSchema, { external_id: ok })).toEqual([]);
    expect(issues(upsertSchema, { external_id: '👍' })).toEqual([]);
    expect(issues(upsertSchema, { external_id: long })).toEqual([{ path: 'external_id', message: tooLong(200) }]);
    expect(issues(triggerSchema, { external_id: 'c', idempotency_key: long })).toEqual([{ path: 'idempotency_key', message: tooLong(200) }]);
    expect(issues(createCustomerSchema, { external_id: long })).toEqual([{ path: 'external_id', message: tooLong(200) }]);
  });

  it('journeys, segments and pop-ups', () => {
    const push = (title: string) => ({ trigger: { type: 'push_subscribed', website: '123e4567-e89b-12d3-a456-426614174000' }, steps: [{ id: 'p', type: 'push', title }] });
    expect(journeyErrors(push(ok))).toEqual([]);
    expect(journeyErrors(push(long))).toEqual([{ path: 'steps[0].title', message: tooLong(200) }]);
    expect(segmentErrors({ where: { field: 'attributes.a', op: 'eq', value: long } })).toEqual([{ path: 'where.value', message: tooLong(200) }]);
    const heading = (text: string) => popup({ id: 'h', type: 'heading', props: { text, level: 1 } });
    expect(popupErrors(heading('👍'.repeat(150)))).toEqual([]);
    expect(popupErrors(heading('👍'.repeat(151)))).toEqual([{ path: 'root.children[0].props.text', message: tooLong(300) }]);
  });
});

/**
 * GHSA-mrhx-c7xc-m3w5: zod 3 checked every element of an array that was already over its limit, and kept one issue for
 * each, so a 1 MB body cost about 280 MB of memory. One issue means no element was looked at.
 */
describe('an oversized array is refused without one issue per element', () => {
  const wrong = Array.from({ length: 100_000 }, () => 5);
  const atMost = (max: number) => `Array must contain at most ${max} element(s)`;

  it.each([
    ['events', trackSchema, { events: wrong }, 500],
    ['consents', upsertSchema, { external_id: 'c', consents: wrong }, 8],
  ] as const)('ingestion: %s', (_name, schema, body, max) => {
    const r = schema.safeParse(body);
    expect(r.success ? [] : r.error.issues.map((i) => i.message)).toHaveLength(1);
    expect(issues(schema, body)[0]!.message).toBe(atMost(max));
  });

  it('journey, segment and pop-up definitions', () => {
    expect(journeyErrors(journey({ steps: wrong }))).toEqual([{ path: 'steps', message: atMost(50) }]);
    expect(journeyErrors(journey({ exit_when: wrong }))).toEqual([{ path: 'exit_when', message: atMost(10) }]);
    expect(journeyErrors(journey({ steps: [{ id: 'b', type: 'branch', branches: wrong, otherwise: 'b' }] })))
      .toEqual([{ path: 'steps[0].branches', message: atMost(10) }]);
    expect(segmentErrors({ where: { all: wrong } })).toEqual([{ path: 'where.all', message: atMost(10) }]);
    expect(segmentErrors({ where: { field: 'attributes.a', op: 'in', value: wrong } })).toEqual([{ path: 'where.value', message: atMost(50) }]);
    expect(popupErrors(popup(...wrong))).toEqual([{ path: 'root.children', message: atMost(30) }]);
  });
});

describe('utils/zod', () => {
  it('every server module takes z from it, so the wording above is always installed', () => {
    const root = join(__dirname, '../..');
    const offenders = readdirSync(root, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.tsx?$/.test(file) && !file.startsWith('__tests__') && file !== join('utils', 'zod.ts'))
      .filter((file) => /(from |import\()['"]zod(\/[^'"]*)?['"]/.test(readFileSync(join(root, file), 'utf8')))
      .map((file) => relative(root, join(root, file)));
    expect(offenders).toEqual([]);
  });
});
