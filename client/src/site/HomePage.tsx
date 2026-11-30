import { Link } from 'react-router-dom';
import { ApprovalPreview } from './ApprovalPreview';
import { CodeStage } from './compositions';
import { Kicker, PrimaryLink, SecondaryLink, SiteContainer, useSiteMeta } from './ui';

/** The workflow, in the order a team uses it. Each step opens its section of the Engage page. */
const WORKFLOW = [
  { id: 'profiles', title: 'Profile', text: 'One record per customer, with its history.' },
  { id: 'consent', title: 'Consent', text: 'Recorded for each channel and purpose.' },
  { id: 'segments', title: 'Segment', text: 'Rules over attributes and order history.' },
  {
    id: 'templates',
    title: 'Template',
    text: 'Variables are filled in when a message is created. A message that cannot be filled is blocked, not sent blank.',
  },
  { id: 'journeys', title: 'Journey', text: 'Versions, triggers, waits and branches.' },
  { id: 'approval', title: 'Approval', text: 'Required before a journey can be activated.' },
  { id: 'send-decisions', title: 'Send decision', text: 'Allowed, blocked, or made to wait. Each decision is recorded.' },
];

/** Three operational principles. Each one restates behaviour the product verifies; none is a new claim. */
const PRINCIPLES = [
  {
    title: 'Prepare',
    text: 'A team builds the customer, segment, template, and journey context.',
  },
  {
    title: 'Approve',
    text: 'A journey waits for an administrator before it can be activated.',
  },
  {
    title: 'Explain',
    text: 'A send decision says whether a marketing message can proceed, and gives the reason when it is blocked or made to wait.',
  },
];

/**
 * Public homepage. One story, shown on one surface: the approval desk. A customer profile leads to a journey, the
 * journey waits for approval, and each marketing send receives a decision that states its reason.
 */
export function HomePage(): JSX.Element {
  useSiteMeta(
    'Messign: customer messages, approved before they run',
    'Build customer journeys, have your team approve them, and inspect each recorded send decision and the reasons for any block or wait.',
  );

  return (
    <div data-testid="site-home">
      <section className="bg-[#f3f5f8]">
        <SiteContainer className="grid gap-12 pb-20 pt-14 sm:pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:items-center lg:gap-16 lg:pb-28 lg:pt-24">
          <div>
            <Kicker>Customer engagement</Kicker>
            <h1 className="mt-5 max-w-[15ch] text-[clamp(2.25rem,4.2vw,3.5rem)] font-medium leading-[1.08] tracking-[-0.03em] text-[#101828]">
              Customer messages, approved before they run.
            </h1>
            <p className="mt-6 max-w-[34rem] text-[17px] leading-8 text-[#3d4d63]">
              Build journeys for your customers, have your team approve them, and inspect each recorded send decision and the
              reasons for any block or wait.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-2">
              <PrimaryLink href="/engage">Explore Engage</PrimaryLink>
              <SecondaryLink href="/#workflow">Read how it works</SecondaryLink>
            </div>
          </div>
          <div className="flex justify-start lg:justify-end">
            <ApprovalPreview />
          </div>
        </SiteContainer>
      </section>

      <section id="workflow" className="border-t border-[#101828]/10 bg-[#e7edf5]">
        <SiteContainer className="py-20 lg:py-24">
          <div className="max-w-[38rem]">
            <Kicker>How a team works</Kicker>
            <h2 className="mt-4 text-[clamp(1.875rem,3.4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.03em] text-[#101828]">
              From a customer profile to an approved message.
            </h2>
            <p className="mt-4 text-[16px] leading-7 text-[#3d4d63]">
              Seven steps, in the order a team uses them. Each step opens its section of the Engage page.
            </p>
          </div>
          <ol className="ms-track mt-14">
            {WORKFLOW.map((step, index) => (
              <li key={step.id} className="ms-track__item">
                <Link to={`/engage#${step.id}`} className="ms-track__link">
                  <span className="ms-track__node" aria-hidden>
                    {index + 1}
                  </span>
                  <span className="ms-track__title">{step.title}</span>
                  <span className="ms-track__text">{step.text}</span>
                </Link>
              </li>
            ))}
          </ol>
        </SiteContainer>
      </section>

      <section id="principles" className="bg-[#f3f5f8]">
        <SiteContainer className="py-20 lg:py-24">
          <div className="max-w-[38rem]">
            <Kicker>Control</Kicker>
            <h2 className="mt-4 text-[clamp(1.875rem,3.4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.03em] text-[#101828]">
              Prepare, approve, explain.
            </h2>
          </div>
          <div className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
            {PRINCIPLES.map((principle, index) => (
              <article key={principle.title} className="ms-principle">
                <p className="ms-principle__index">0{index + 1}</p>
                <h3 className="ms-principle__title">{principle.title}</h3>
                <p className="ms-principle__text">{principle.text}</p>
              </article>
            ))}
          </div>
          <p className="mt-14 max-w-[44rem] border-t border-[#d5deea] pt-8 text-[16px] leading-7 text-[#3d4d63]">
            The business that uses Messign is the sender. Its sending accounts and their credentials belong to that business.
            Sending for a business starts off, and it can be switched off at any time.
          </p>
        </SiteContainer>
      </section>

      <section id="developers" className="border-t border-[#101828]/10 bg-[#e7edf5]">
        <SiteContainer className="grid items-center gap-12 py-20 lg:grid-cols-2 lg:py-24">
          <div>
            <Kicker>Developers</Kicker>
            <h2 className="mt-4 text-[clamp(1.875rem,3.4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.03em] text-[#101828]">
              An API for profiles, events and journeys.
            </h2>
            <p className="mt-4 text-[16px] leading-7 text-[#3d4d63]">
              Authorised key holders can upsert customer profiles, record events and trigger journeys. Each key belongs to one
              tenant, and a request that names another organisation is rejected.
            </p>
            <Link to="/developers" className="mt-6 inline-flex text-[15px] font-medium text-[#1a56db] hover:underline">
              Developer overview
            </Link>
          </div>
          <CodeStage />
        </SiteContainer>
      </section>

      <section id="enterprise" className="border-t border-[#101828]/10 bg-[#f3f5f8]">
        <SiteContainer className="py-20 lg:py-24">
          <div className="max-w-[38rem]">
            <Kicker>Controls</Kicker>
            <h2 className="mt-4 text-[clamp(1.875rem,3.4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.03em] text-[#101828]">
              Controls you can check.
            </h2>
          </div>
          <ol className="mt-14 grid gap-10 md:grid-cols-3 md:gap-8">
            {[
              ['Tenant separation', 'Each API key belongs to one tenant. Tenant data is separated by design.'],
              ['Sending controls', 'Consent, suppression, quiet hours, frequency and budget caps are checked before a marketing message is sent.'],
              ['Roles', 'Administrators manage sending settings, templates and journeys. Members can view profiles and results.'],
            ].map(([title, body], index) => (
              <li key={title} className="ms-principle">
                <p className="ms-principle__index">0{index + 1}</p>
                <h3 className="ms-principle__title">{title}</h3>
                <p className="ms-principle__text">{body}</p>
              </li>
            ))}
          </ol>
          <Link to="/solutions/enterprise" className="mt-12 inline-flex text-[15px] font-medium text-[#1a56db] hover:underline">
            Read more about the controls
          </Link>
        </SiteContainer>
      </section>

      <section id="start" className="bg-[#0c1733] text-white">
        <SiteContainer className="flex flex-col gap-8 py-20 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[34rem]">
            <h2 className="text-[clamp(1.875rem,3.4vw,2.75rem)] font-medium leading-[1.12] tracking-[-0.03em]">
              See the workflow in Engage.
            </h2>
            <p className="mt-4 text-[16px] leading-7 text-[#c9d3e3]">
              Start with the Engage overview. If you integrate, read the developer overview.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link to="/engage" className="rounded-full bg-white px-5 py-3 text-[15px] font-medium text-[#0c1733]">
              Explore Engage
            </Link>
            <Link to="/developers" className="rounded-full border border-[#4a5d80] px-5 py-3 text-[15px] font-medium text-white">
              Developer overview
            </Link>
            <Link to="/login" className="rounded-full px-5 py-3 text-[15px] font-medium text-[#c9d3e3] hover:text-white">
              Login
            </Link>
          </div>
        </SiteContainer>
      </section>
    </div>
  );
}
