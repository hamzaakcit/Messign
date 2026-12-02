/** Homepage copy. Code samples are not here: they are not translated (see ../../../compositions.tsx). */
export const home = {
  cinema: {
    play: "Play story",
    title: "Alex’s story",
    reminder: "Alex, your runners are still in your cart.",
    summary: "Alex leaves a pair of sneakers behind, gets a cart reminder and returns to complete his order.",
    skip: "Skip to channels",
    placeOrder: "Place order",
    confirmed: "Order confirmed",
    thanks: "Thanks, Alex.",
    variant: "Sapphire / Orange · US 6",
    shoeAlt: "Blue Sapphire Runner sneaker with orange laces",
    choose: "Which channel will you start with?",
    demo: "Cart recovery example",
    back: "Back to channels",
    email: "Email",
    popup: "Pop-up",
    push: "Push Notifications",
    voice: "Voice call",
  },
  meta: {
    title: 'Messign: customer messages, approved before they run',
    description:
      'Build customer journeys, have your team approve them, and inspect each recorded send decision and the reasons for any block or wait.',
  },
  hero: {
    kicker: 'Customer engagement',
    title: 'Customer messages, approved before they run.',
    lede: 'Build journeys for your customers, have your team approve them, and inspect each recorded send decision and the reasons for any block or wait.',
    explore: 'Explore Engage',
    howItWorks: 'Read how it works',
  },
  workflow: {
    kicker: 'How a team works',
    title: 'From a customer profile to an approved message.',
    lede: 'Seven steps, in the order a team uses them. Each step opens its section of the Engage page.',
    steps: {
      profiles: { title: 'Profile', text: 'One record per customer, with its history.' },
      consent: { title: 'Consent', text: 'Recorded for each channel and purpose.' },
      segments: { title: 'Segment', text: 'Rules over attributes and order history.' },
      templates: {
        title: 'Template',
        text: 'Variables are filled in when a message is created. A message that cannot be filled is blocked, not sent blank.',
      },
      journeys: { title: 'Journey', text: 'Versions, triggers, waits and branches.' },
      approval: { title: 'Approval', text: 'Required before a journey can be activated.' },
      'send-decisions': { title: 'Send decision', text: 'Allowed, blocked, or made to wait. Each decision is recorded.' },
    },
  },
  principles: {
    kicker: 'Control',
    title: 'Prepare, approve, explain.',
    items: {
      prepare: { title: 'Prepare', text: 'A team builds the customer, segment, template, and journey context.' },
      approve: { title: 'Approve', text: 'A journey waits for an administrator before it can be activated.' },
      explain: {
        title: 'Explain',
        text: 'A send decision says whether a marketing message can proceed, and gives the reason when it is blocked or made to wait.',
      },
    },
    sender:
      'The business that uses Messign is the sender. Its sending accounts and their credentials belong to that business. Sending for a business starts off, and it can be switched off at any time.',
  },
  developers: {
    kicker: 'Developers',
    title: 'An API for profiles, events and journeys.',
    text: 'Authorised key holders can upsert customer profiles, record events and trigger journeys. Each key belongs to one tenant, and a request that names another organisation is rejected.',
    link: 'Developer overview',
  },
  controls: {
    kicker: 'Controls',
    title: 'Controls you can check.',
    items: [
      { title: 'Tenant separation', text: 'Each API key belongs to one tenant. Tenant data is separated by design.' },
      {
        title: 'Sending controls',
        text: 'Consent, suppression, quiet hours, frequency and budget caps are checked before a marketing message is sent.',
      },
      { title: 'Roles', text: 'Administrators manage sending settings, templates and journeys. Members can view profiles and results.' },
    ],
    link: 'Read more about the controls',
  },
  start: {
    title: 'See the workflow in Engage.',
    text: 'Start with the Engage overview. If you integrate, read the developer overview.',
    explore: 'Explore Engage',
    developer: 'Developer overview',
    login: 'Login',
  },
  codeStage: {
    tablist: 'Request examples',
    tabs: {
      http: 'Profile upsert',
      track: 'Record events',
    },
  },
};
