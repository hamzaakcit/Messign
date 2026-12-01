import type { RichText } from '../../rich';

/**
 * Developers page copy, the request explorer and the request path. Inline code is written as RichText parts: a string, or
 * { code } for a span that is rendered as <code>. Request bodies, JSON, paths and the placeholder host are not here: they
 * are code, and they are not translated (see ../../../developers/examples.ts).
 */
export const developers = {
  meta: {
    title: 'Messign developers: API overview',
    description: 'Authorised key holders can upsert customer profiles, record events and trigger journeys through the Messign API.',
  },
  hero: {
    kicker: 'Developers',
    title: 'Send profiles, events and journey triggers from your system.',
    lede: 'The Messign Engage API accepts customer profiles, consent records, events and journey triggers. Every request carries an API key, and each key belongs to one tenant.',
    engage: 'See how a team works in Engage',
    api: 'Read the API overview',
  },
  api: {
    kicker: 'API overview',
    title: 'Three JSON POST operations, each with its own rules.',
    intro: [
      'Send the key in the ',
      { code: 'x-api-key' },
      ' header. Pick an operation to see its request, its responses and what to know. The examples are text on this page. Selecting one does not send anything.',
    ] as RichText,
    errorsTitle: 'Errors every operation can return',
    errorRegion: 'Error {status}',
    errors: [
      'No API key, or a key that is malformed',
      'A key that is unknown or revoked',
      'The key lacks the scope this operation needs',
      'A field is invalid, or the body has an unknown field such as organization_id',
      'The key is over its request rate limit',
    ],
  },
  explorer: {
    label: 'Illustrative examples · nothing here calls the API',
    group: 'Operation',
    endpoint: '{method} address',
    requestTitle: 'Request',
    requestRegion: 'Request example',
    copy: 'Copy request',
    responsesTitle: 'Responses',
    responseRegion: 'Response {status}: {label}',
    notesTitle: 'What to know',
    scopeNote: [
      'Placeholder host for illustration; the API origin is not published here. Scope needed: ',
      { codeSlot: 'scope' },
      '.',
    ] as RichText,
    copyStatus: {
      copied: 'Copied the request example.',
      failed: 'Copying did not work in this browser. Select the text to copy it.',
      unavailable: 'Copying is not available in this browser. Select the text to copy it.',
    },
    operations: {
      profile: {
        button: 'Profile',
        purpose: 'Creates or updates one customer profile, identified by your own customer ID.',
        responses: ['Profile as stored', 'A grant without evidence'],
        notes: [
          'A changed email or phone keeps the earlier value as history.',
          'A grant from web, api or import needs evidence. A withdrawal needs none.',
          'Attributes are merged. A null value removes that attribute.',
        ],
      },
      event: {
        button: 'Event',
        purpose: 'Records up to 500 customer events in one request. Each event is stored once per client event ID.',
        responses: ['Accepted', 'The same request again'],
        notes: [
          'A repeated client_event_id is recognised and stored only once. Nothing is stored for the repeat.',
          'An event for a profile that does not exist is rejected for that event only. Upsert the profile first.',
          'Event names are lower_snake_case. A batch of more than 500 events is a 400.',
        ],
      },
      trigger: {
        button: 'Journey trigger',
        purpose: 'Starts an API-triggered journey for one customer. The idempotency key makes a retry safe.',
        responses: ['Enrolled', 'The same key and the same request again', 'The customer is already in the journey', 'The same key with a different request'],
        notes: [
          '{key} is the journey key. It must be an active journey whose trigger is the API.',
          'A repeated request with the same idempotency key returns the first answer, even if the journey has changed since.',
          'An unknown journey is a 404. A journey that is not API-triggered is a 409.',
        ],
      },
    },
  },
  tenant: {
    kicker: 'Authentication and tenants',
    title: 'Each request is bound to the tenant of its key.',
    flowLabel: 'How a request is checked',
    steps: {
      key: {
        label: 'API key',
        text: ['Sent in the ', { code: 'x-api-key' }, ' header. A missing, malformed, unknown or revoked key is refused with 401.'] as RichText,
      },
      scope: {
        label: 'Tenant scope',
        text: 'The tenant comes from the key record. It never comes from the body or the headers. A body that names an organization is refused with 400.',
      },
      permitted: {
        label: 'Permitted request',
        text: [
          'Each key holds scopes. Profiles and events need ',
          { code: 'ingest' },
          '. Journey triggers need ',
          { code: 'journeys:trigger' },
          '. A missing scope is refused with 403.',
        ] as RichText,
      },
    },
    rulesTitle: 'Behaviour you can rely on',
    rules: {
      profiles: {
        label: 'Profiles',
        text: 'One active email and one active phone per profile. A changed value keeps the earlier one as history.',
      },
      events: {
        label: 'Events',
        text: ['A ', { code: 'client_event_id' }, ' is stored once. A repeat returns ', { code: 'duplicate' }, ' and stores nothing.'] as RichText,
      },
      triggers: {
        label: 'Journey triggers',
        text: 'One enrolment per idempotency key. The same request again returns the first answer. A different request with the same key is refused with 409.',
      },
      tenants: {
        label: 'Tenants',
        text: 'A key from one tenant cannot trigger a journey, or record an event for a profile, in another tenant. Tests cover both cases.',
      },
    },
    keyNote: 'Keys are issued for a tenant by a platform administrator. This page does not issue keys, and it shows no key.',
  },
  integrations: {
    kicker: 'Integrations',
    title: 'What the API writes is what Engage shows.',
    text: 'Profiles, consent and events sent through the API become the records in Engage: the customer’s profile, consent history and journey enrolments. An accepted event also prompts the journey engine to evaluate it.',
    items: {
      email: {
        title: 'Email',
        text: 'Sent from an email account the business connects. Bounce and complaint reports arrive on a signed webhook, and an address is suppressed when a report says so. Live sending needs readiness items recorded for the business.',
      },
      whatsapp: {
        title: 'WhatsApp',
        text: 'Messages use templates registered on the business’s own WhatsApp Business account. Setup is per business. Live verification with a business’s account is a setup step, not a property of this page.',
      },
      csv: {
        title: 'CSV import',
        text: 'A tenant administrator imports profiles with their consent evidence, and orders. The import needs an administrator’s session, not an API key.',
      },
    },
  },
  docs: {
    kicker: 'Documentation',
    title: 'The contract is available to key holders. A public site is not published.',
    text: 'The API contract is an OpenAPI document. Authorised key holders can read it from the API service. No public documentation site is published, so this page links to none.',
  },
  closing: {
    kicker: 'Next',
    title: 'See the workflow these requests feed, or log in to your workspace.',
    navLabel: 'Next steps',
    engage: 'How a team works in Engage',
    journeys: 'Journeys and triggers',
    about: 'About Messign',
    login: 'Log in to your workspace',
  },
  path: {
    label: 'Illustrative request path · example data',
    steps: [
      { title: 'Your application', text: 'Sends a request with an API key in the x-api-key header.' },
      {
        title: 'Authorized request',
        text: 'The key is checked. A missing or revoked key is refused with 401. A key without the needed scope is refused with 403.',
      },
      {
        title: 'Tenant-scoped operation',
        text: 'The operation runs for the key’s tenant. The request body cannot name another organization.',
      },
      {
        title: 'Response',
        text: 'A JSON body and a status code: 200 or 202 for success, 400 for an invalid field.',
      },
    ],
    caption: 'One request, from your system to a tenant-scoped result. The steps run in order.',
  },
};
