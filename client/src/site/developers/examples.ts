/**
 * Request and response examples for the Developers page. Every path, field, status and message here is checked against the
 * server contract. The evidence is named beside each example, so a change to the contract shows up here first.
 *
 * Host: the API origin is not confirmed for public use, so requests use the unmistakable placeholder below. Nothing on
 * the page sends a request. Keys are fictional and marked as such.
 */

export const PLACEHOLDER_HOST = 'https://api.example.com';
export const EXAMPLE_KEY = '<your API key>';

export interface ResponseExample {
  status: number;
  label: string;
  body: string;
}

export interface Operation {
  id: 'profile' | 'event' | 'trigger';
  button: string;
  purpose: string;
  method: 'POST';
  path: string;
  scope: 'ingest' | 'journeys:trigger';
  request: string;
  responses: ResponseExample[];
  notes: string[];
  /** Where the contract is checked, for the report and for maintainers. */
  evidence: string[];
}

export const OPERATIONS: Operation[] = [
  {
    id: 'profile',
    button: 'Profile',
    purpose: 'Creates or updates one customer profile, identified by your own customer ID.',
    method: 'POST',
    path: '/api/engage/v1/profiles:upsert',
    scope: 'ingest',
    request: `{
  "external_id": "customer-1001",
  "identifiers": { "email": "reader@example.com" },
  "attributes": { "city": "Izmir" },
  "consents": [
    {
      "channel": "email",
      "status": "granted",
      "source": "web",
      "evidence": { "policy_version": "2026-11", "time": "2026-11-30T10:00:00Z" }
    }
  ]
}`,
    responses: [
      {
        status: 200,
        label: 'Profile as stored',
        body: `{
  "id": "<profile id>",
  "externalId": "customer-1001",
  "identifiers": { "email": "reader@example.com", "phone": null },
  "attributes": { "city": "Izmir" },
  "consents": { "email": "granted" },
  "timezone": null,
  "locale": null,
  "createdAt": "<timestamp>",
  "updatedAt": "<timestamp>",
  "erasedAt": null
}`,
      },
      {
        status: 400,
        label: 'A grant without evidence',
        body: `{ "error": "A consent that did not come through IYS needs evidence (source, text version, timestamp, IP or channel)" }`,
      },
    ],
    notes: [
      'A changed email or phone keeps the earlier value as history.',
      'A grant from web, api or import needs evidence. A withdrawal needs none.',
      'Attributes are merged. A null value removes that attribute.',
    ],
    evidence: [
      'server/src/engage/v1Routes.ts: profiles:upsert, ingest scope, 200 with the profile, 400 and 409 mapping',
      'server/src/engage/ingest.ts: upsertSchema (strict; external_id, identifiers, attributes, consents with source api|web|import)',
      'server/src/engage/profiles.ts: evidence required for a grant that is not from IYS (ProfileInputError, mapped to 400)',
      'server/src/engage/profiles.ts: ProfileView (camelCase fields, consents as channel to status)',
      'server/src/__tests__/engage/engageIngest.integration.test.ts: profile creation and response fields; history on change',
    ],
  },
  {
    id: 'event',
    button: 'Event',
    purpose: 'Records up to 500 customer events in one request. Each event is stored once per client event ID.',
    method: 'POST',
    path: '/api/engage/v1/events:track',
    scope: 'ingest',
    request: `{
  "events": [
    {
      "client_event_id": "order-88121",
      "external_id": "customer-1001",
      "name": "order_placed",
      "occurred_at": "2026-11-30T10:00:00Z",
      "properties": { "total": 99.5 }
    }
  ]
}`,
    responses: [
      {
        status: 200,
        label: 'Accepted',
        body: `{
  "accepted": 1,
  "duplicates": 0,
  "rejected": 0,
  "results": [ { "client_event_id": "order-88121", "status": "accepted" } ]
}`,
      },
      {
        status: 200,
        label: 'The same request again',
        body: `{
  "accepted": 0,
  "duplicates": 1,
  "rejected": 0,
  "results": [ { "client_event_id": "order-88121", "status": "duplicate", "duplicate": true } ]
}`,
      },
    ],
    notes: [
      'A repeated client_event_id is recognised and stored only once. Nothing is stored for the repeat.',
      'An event for a profile that does not exist is rejected for that event only. Upsert the profile first.',
      'Event names are lower_snake_case. A batch of more than 500 events is a 400.',
    ],
    evidence: [
      'server/src/engage/v1Routes.ts: events:track, ingest scope, summary and results',
      'server/src/engage/ingest.ts: trackSchema (1 to MAX_BATCH = 500 events), eventSchema (name pattern, occurred_at with offset)',
      'server/src/engage/ingest.ts: trackEvents, duplicate status when the client_event_id key exists; unknown profile rejected per event',
      'server/src/__tests__/engage/engageIngest.integration.test.ts: duplicate produces one row and duplicate: true; oversized batch is a 400',
    ],
  },
  {
    id: 'trigger',
    button: 'Journey trigger',
    purpose: 'Starts an API-triggered journey for one customer. The idempotency key makes a retry safe.',
    method: 'POST',
    path: '/api/engage/v1/journeys/{key}/trigger',
    scope: 'journeys:trigger',
    request: `{
  "external_id": "customer-1001",
  "idempotency_key": "order-88121",
  "payload": { "order_id": "88121" }
}`,
    responses: [
      {
        status: 202,
        label: 'Enrolled',
        body: `{ "status": "enrolled", "enrollment_id": "<enrollment id>" }`,
      },
      {
        status: 200,
        label: 'The same key and the same request again',
        body: `{ "status": "duplicate", "enrollment_id": "<enrollment id>", "duplicate": true }`,
      },
      {
        status: 200,
        label: 'The customer is already in the journey',
        body: `{ "status": "not_enrolled", "reason": "already_in_journey" }`,
      },
      {
        status: 409,
        label: 'The same key with a different request',
        body: `{ "error": "This idempotency key was already used for a different request" }`,
      },
    ],
    notes: [
      '{key} is the journey key. It must be an active journey whose trigger is the API.',
      'A repeated request with the same idempotency key returns the first answer, even if the journey has changed since.',
      'An unknown journey is a 404. A journey that is not API-triggered is a 409.',
    ],
    evidence: [
      'server/src/engage/v1Routes.ts: journeys/:key/trigger, journeys:trigger scope; 202 enrolled, 200 duplicate and not_enrolled, 404 and 409 errors',
      'server/src/engage/ingest.ts: triggerSchema (external_id, idempotency_key 1 to 200, payload)',
      'server/src/engage/journeys/engine.ts: triggerApiJourney; key scoped per journey as api:<idempotency_key>; key_reused; not_api_triggered',
      'server/src/__tests__/engage/engageJourneyEngine.integration.test.ts: "enrolls once per idempotency key" (202, 200 duplicate, 409, not_enrolled already_in_journey, 404)',
    ],
  },
];

/** The error shapes that every operation can return. Each is verified in middleware or in the route handlers. */
export const ERRORS: Array<{ status: number; when: string; body: string }> = [
  {
    status: 401,
    when: 'No API key, or a key that is malformed',
    body: '{ "error": "API key required" }',
  },
  {
    status: 401,
    when: 'A key that is unknown or revoked',
    body: '{ "error": "Invalid API key" }',
  },
  {
    status: 403,
    when: 'The key lacks the scope this operation needs',
    body: '{ "error": "API key lacks scope ingest" }',
  },
  {
    status: 400,
    when: 'A field is invalid, or the body has an unknown field such as organization_id',
    body: '{ "error": "Invalid request", "issues": [ { "path": "external_id", "message": "…" } ] }',
  },
  {
    status: 429,
    when: 'The key is over its request rate limit',
    body: '{ "error": "Rate limit exceeded for this API key" }',
  },
];
