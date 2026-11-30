/**
 * Public-site navigation and copy.
 *
 * Every visible sentence here is a claim the public site makes. Keep each one to what the product does today and
 * what the repository verifies. The source of truth is docs/public-site/customer-decision-architecture.md (section 5,
 * "may say" and "must not imply") and docs/public-site/product-truth-matrix.md.
 */

export interface SiteLink {
  label: string;
  href: string;
  detail: string;
}

export interface SiteMenu {
  id: 'products' | 'developers' | 'company';
  label: string;
  links: SiteLink[];
}

/** Primary navigation. Header, mobile menu, and footer all read from this list. */
export const SITE_MENUS: SiteMenu[] = [
  {
    id: 'products',
    label: 'Products',
    links: [
      { label: 'Engage', href: '/engage', detail: 'Customer profiles, consent, segments, templates and journeys in one workspace.' },
      { label: 'Email', href: '/engage#email', detail: 'Email templates and campaigns, with a one-click unsubscribe on marketing email.' },
      { label: 'Journeys', href: '/engage#journeys', detail: 'Versions, triggers and steps, with approval before a journey can run.' },
      { label: 'Customer profiles', href: '/engage#profiles', detail: 'One profile per customer, with its consent and history.' },
    ],
  },
  {
    id: 'developers',
    label: 'Developers',
    links: [
      { label: 'API overview', href: '/developers#api', detail: 'Profiles, events and journey triggers, for authorised key holders.' },
      { label: 'Integrations', href: '/developers#integrations', detail: 'Email, WhatsApp templates and CSV import.' },
    ],
  },
  {
    id: 'company',
    label: 'Company',
    links: [
      { label: 'About', href: '/company', detail: 'What Messign builds, and who sends the messages.' },
      { label: 'Login', href: '/login', detail: 'Sign in to your Messign workspace.' },
    ],
  },
];

export const SOLUTION_SLUGS = ['engagement', 'automation', 'enterprise', 'wholesale'] as const;

export type SolutionSlug = (typeof SOLUTION_SLUGS)[number];

export interface SolutionPageContent {
  slug: SolutionSlug;
  kicker: string;
  title: string;
  description: string;
  lede: string;
  sections: Array<{ heading: string; body: string }>;
  related: SiteLink[];
}

/**
 * The solution pages are reachable by address but are not in the primary navigation. Each one describes the same
 * verified product through a different question.
 */
export const SOLUTIONS: Record<SolutionSlug, SolutionPageContent> = {
  engagement: {
    slug: 'engagement',
    kicker: 'Solutions',
    title: 'Customer engagement for teams that approve their own messages',
    description: 'Profiles, consent, segments, templates and journeys, with approval before a journey runs and a send decision on each marketing message.',
    lede: 'Engage keeps customer profiles, consent and journeys in one workspace. Journeys wait for approval, and each marketing message passes a send decision before it is sent.',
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
        body: 'Approval before activation, a send decision for each marketing message, one-click unsubscribe on marketing email, and a sending switch for the business that starts off.',
      },
    ],
    related: [
      { label: 'Engage', href: '/engage', detail: 'The full workflow, from customer profile to approved message.' },
      { label: 'Developers', href: '/developers', detail: 'The API for profiles, events and journey triggers.' },
    ],
  },
  automation: {
    slug: 'automation',
    kicker: 'Solutions',
    title: 'Journeys that wait for approval before they run',
    description: 'Journey versions, triggers, waits and branches, with an approval step before activation and a deactivate control.',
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
    related: [
      { label: 'Journeys', href: '/engage#journeys', detail: 'Versions, triggers and steps.' },
      { label: 'Approval before activation', href: '/engage#approval', detail: 'How a journey version is approved.' },
    ],
  },
  enterprise: {
    slug: 'enterprise',
    kicker: 'Solutions',
    title: 'Controls you can check, owned by the business that sends',
    description: 'Tenant separation, a send decision on each marketing message, a sending switch that starts off, and role limits for administrators and members.',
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
    related: [
      { label: 'Engage', href: '/engage#send-decisions', detail: 'The send decision, step by step.' },
      { label: 'Developers', href: '/developers', detail: 'The API, and how keys are issued.' },
    ],
  },
  wholesale: {
    slug: 'wholesale',
    kicker: 'Solutions',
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
    related: [
      { label: 'Engage', href: '/engage', detail: 'The customer engagement workspace.' },
    ],
  },
};
