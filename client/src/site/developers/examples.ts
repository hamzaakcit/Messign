/**
 * Request and response examples for the Developers page. Every path, field, status and JSON body here is checked against the
 * server contract. Visitor-facing labels, purposes, notes and error descriptions are in the locale catalog (./i18n/messages/en/developers.ts). The evidence is named beside each example, so a change to the contract shows up here first.
 *
 * Host: the API origin is not confirmed for public use, so requests use the unmistakable placeholder below. Nothing on
 * the page sends a request. Keys are fictional and marked as such.
 */

export const PLACEHOLDER_HOST = 'https://api.example.com';
export const EXAMPLE_KEY = '<your API key>';

export interface ResponseExample {
  status: number;
  body: string;
}

export interface Operation {
  id: 'profile' | 'event' | 'trigger';
  method: 'POST';
  path: string;
  scope: 'ingest' | 'journeys:trigger';
  request: string;
  responses: ResponseExample[];
  /** Where the contract is checked, for the report and for maintainers. */
  evidence: string[];
}

export const OPERATIONS: Operation[] = [
  {
    id: 'profile',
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
        body: `{ "error": "A consent that did not come through IYS needs evidence (source, text version, timestamp, IP or channel)" }`,
      },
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
        body: `{
  "accepted": 1,
  "duplicates": 0,
  "rejected": 0,
  "results": [ { "client_event_id": "order-88121", "status": "accepted" } ]
}`,
      },
      {
        status: 200,
        body: `{
  "accepted": 0,
  "duplicates": 1,
  "rejected": 0,
  "results": [ { "client_event_id": "order-88121", "status": "duplicate", "duplicate": true } ]
}`,
      },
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
        body: `{ "status": "enrolled", "enrollment_id": "<enrollment id>" }`,
      },
      {
        status: 200,
        body: `{ "status": "duplicate", "enrollment_id": "<enrollment id>", "duplicate": true }`,
      },
      {
        status: 200,
        body: `{ "status": "not_enrolled", "reason": "already_in_journey" }`,
      },
      {
        status: 409,
        body: `{ "error": "This idempotency key was already used for a different request" }`,
      },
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
export const ERRORS: Array<{ status: number; body: string }> = [
  {
    status: 401,
    body: '{ "error": "API key required" }',
  },
  {
    status: 401,
    body: '{ "error": "Invalid API key" }',
  },
  {
    status: 403,
    body: '{ "error": "API key lacks scope ingest" }',
  },
  {
    status: 400,
    body: '{ "error": "Invalid request", "issues": [ { "path": "external_id", "message": "…" } ] }',
  },
  {
    status: 429,
    body: '{ "error": "Rate limit exceeded for this API key" }',
  },
];
