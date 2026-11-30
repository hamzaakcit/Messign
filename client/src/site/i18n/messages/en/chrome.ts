/** Shared chrome of the public site: skip link, header, mobile dialog, footer and the menus both use. */
export const chrome = {
  skipToContent: 'Skip to content',
  brand: 'Messign',
  homeLabel: 'Messign home',
  primaryNav: 'Primary',
  login: 'Login',
  workspace: 'Workspace',
  exploreEngage: 'Explore Engage',
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  mobileDialog: 'Menu',
  footerTagline: 'Messign. The customer is the sender.',
  menus: {
    products: {
      label: 'Products',
      links: {
        engage: { label: 'Engage', detail: 'Customer profiles, consent, segments, templates and journeys in one workspace.' },
        email: { label: 'Email', detail: 'Email templates and campaigns, with a one-click unsubscribe on marketing email.' },
        journeys: { label: 'Journeys', detail: 'Versions, triggers and steps, with approval before a journey can run.' },
        profiles: { label: 'Customer profiles', detail: 'One profile per customer, with its consent and history.' },
      },
    },
    developers: {
      label: 'Developers',
      links: {
        api: { label: 'API overview', detail: 'Profiles, events and journey triggers, for authorised key holders.' },
        integrations: { label: 'Integrations', detail: 'Email, WhatsApp templates and CSV import.' },
      },
    },
    company: {
      label: 'Company',
      links: {
        about: { label: 'About', detail: 'What Messign builds, and who sends the messages.' },
        login: { label: 'Login', detail: 'Sign in to your Messign workspace.' },
      },
    },
  },
};
