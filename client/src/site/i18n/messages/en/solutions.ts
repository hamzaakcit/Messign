/** Solution pages, one per slug. Routes and related hrefs are in ../../content.ts; only words live here. */
export const solutions = {
  kicker: 'Solutions',
  pages: {
    engagement: {
      title: 'Customer engagement for teams that approve their own messages',
      description:
        'Profiles, consent, segments, templates and journeys, with approval before a journey runs and send decisions on marketing messages.',
      lede: 'Engage keeps customer profiles, consent and journeys in one workspace. Journeys wait for approval, and a marketing message is sent only after a send decision allows it.',
      sections: [
        {
          heading: 'Who it is for',
          body: 'A business that keeps its own customers, its own sender identity and its own consent records. Messign provides the software. The business is the sender.',
        },
        {
          heading: 'What a team does',
          body: 'Load or add customer profiles, record consent, build a segment, write a template, and build a journey. An administrator approves the journey before it can be activated.',
        },
        {
          heading: 'What the team controls',
          body: 'Approval before activation, send decisions on marketing messages, one-click unsubscribe on marketing email, and a sending switch for the business that starts off.',
        },
      ],
      related: {
        engage: { label: 'Engage', detail: 'The full workflow, from customer profile to approved message.' },
        developers: { label: 'Developers', detail: 'The API for profiles, events and journey triggers.' },
      },
    },
    automation: {
      title: 'Journeys that wait for approval before they run',
      description:
        'Journey versions, triggers, waits and branches, with an approval step before activation and a deactivate control.',
      lede: 'A journey has versions. An unapproved version cannot be activated, and an active journey can be deactivated at any time.',
      sections: [
        {
          heading: 'Triggers and steps',
          body: 'A journey can start from an event, an API call, a date attribute or a segment. Steps can wait, branch, send a message and exit. A holdout group can be kept for comparison.',
        },
        {
          heading: 'Copy drafts',
          body: 'An administrator can request a draft for a message step. The draft is screened and waits for approval. It does not send anything.',
        },
      ],
      related: {
        journeys: { label: 'Journeys', detail: 'Versions, triggers and steps.' },
        approval: { label: 'Approval before activation', detail: 'How a journey version is approved.' },
      },
    },
    enterprise: {
      title: 'Controls you can check, owned by the business that sends',
      description:
        'Tenant separation, send decisions on marketing messages, a sending switch that starts off, and role limits for administrators and members.',
      lede: 'This page describes technical controls. The legal obligations that come with sending stay with the business that sends the messages.',
      sections: [
        {
          heading: 'Separation between tenants',
          body: 'Each API key belongs to one tenant, and a request that names a different organisation is rejected. Tenant data is separated by design.',
        },
        {
          heading: 'Sending controls',
          body: 'Consent, suppression, quiet hours, frequency and budget caps are checked before a marketing message is sent. For live sending, the readiness items must also be recorded. Sending for a tenant starts off and can be switched off at any time.',
        },
        {
          heading: 'Who can change what',
          body: 'Administrators manage sending settings, templates and journeys. Members can view profiles and results but cannot change sending controls.',
        },
      ],
      related: {
        decisions: { label: 'Engage', detail: 'The send decision, step by step.' },
        developers: { label: 'Developers', detail: 'The API, and how keys are issued.' },
      },
    },
    wholesale: {
      title: 'Messaging infrastructure is discussed through partnership agreements',
      description: 'Messaging infrastructure partnerships. This page does not publish coverage, rates or delivery figures.',
      lede: 'Messaging infrastructure is offered through written partnership agreements. This site does not publish coverage, operators, rates or delivery figures.',
      sections: [
        {
          heading: 'How it is offered',
          body: 'Each arrangement is agreed in writing with the party that buys it. It is not a self-service checkout.',
        },
        {
          heading: 'What this site does not publish',
          body: 'Coverage, operators, rates, delivery figures and a public submission interface. Those depend on the agreement.',
        },
        {
          heading: 'How it relates to Engage',
          body: 'Engage is software that a business uses for its own customers. Infrastructure partnerships are a separate commercial matter.',
        },
      ],
      related: {
        engage: { label: 'Engage', detail: 'The customer engagement workspace.' },
      },
    },
  },
};
