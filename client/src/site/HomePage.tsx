import { Link } from 'react-router-dom';
import { CodeStage, HeroStage } from './compositions';
import { Kicker, PrimaryLink, SecondaryLink, SiteContainer, useSiteMeta } from './ui';

const WORKFLOW = [
  { id: 'profiles', title: 'Customer profile', text: 'One profile per customer, with the history of its email and phone.' },
  { id: 'consent', title: 'Consent', text: 'Consent is recorded for each channel and purpose, with its evidence.' },
  { id: 'segments', title: 'Segment', text: 'Rules over attributes and order history, previewed before they are used.' },
  { id: 'templates', title: 'Template', text: 'Variables are checked before a message is created. Marketing email carries an unsubscribe link.' },
  { id: 'journeys', title: 'Journey', text: 'Versions, triggers, waits, branches and exits.' },
  { id: 'approval', title: 'Approval', text: 'A journey version must be approved before it can be activated.' },
  { id: 'send-decisions', title: 'Send decision', text: 'Each message is allowed or held before it is created. A held message keeps its reason.' },
];

const CONTROLS = [
  {
    title: 'Approval before activation',
    text: 'A journey runs only after its version is approved. An active journey can be deactivated at any time.',
    href: '/engage#approval',
  },
  {
    title: 'Consent and suppression',
    text: 'A marketing message is held when the customer has no marketing consent, or when the address is suppressed.',
    href: '/engage#consent',
  },
  {
    title: 'One-click unsubscribe',
    text: 'Marketing email carries a one-click unsubscribe link. An opt-out applies to the address.',
    href: '/engage#email',
  },
];

/**
 * Public homepage. One story: customer profile, consent, journey, approval, and a controlled send.
 */
export function HomePage(): JSX.Element {
  useSiteMeta(
    'Messign: customer messages, approved before they run',
    'Build customer journeys, have your team approve them, and see the reason for every message that is sent or held.',
  );

  return (
    <div data-testid="site-home">
      <SiteContainer>
        <section className="pb-16 pt-12 sm:pt-16 lg:pb-24">
          <div className="ms-rise">
            <Kicker>Customer engagement</Kicker>
            <h1 className="mt-5 max-w-[16ch] text-[clamp(2.5rem,6.4vw,5.5rem)] font-medium leading-[0.98] tracking-[-0.045em] text-[#101828]">
              Customer messages, approved before they run.
            </h1>
          </div>
          <div className="mt-8 flex max-w-[40rem] flex-col gap-6 sm:mt-10">
            <p className="text-[17px] leading-7 text-[#3d4d63] sm:text-[18px] sm:leading-8">
              Build journeys for your customers, have your team approve them, and see the reason for every message that is
              sent or held.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <PrimaryLink href="/engage">Explore Engage</PrimaryLink>
              <SecondaryLink href="/#workflow">Read how it works</SecondaryLink>
            </div>
          </div>
          <div className="mt-12 sm:mt-16">
            <HeroStage />
          </div>
        </section>
      </SiteContainer>

      <section id="workflow" className="border-t border-[#101828]/10 bg-[#e7edf5]">
        <SiteContainer className="py-20 lg:py-28">
          <div className="max-w-[38rem]">
            <Kicker>How a team works</Kicker>
            <h2 className="mt-4 text-[clamp(2rem,4vw,3.1rem)] font-medium leading-[1.05] tracking-[-0.035em]">
              From a customer profile to an approved message.
            </h2>
            <p className="mt-4 text-[16px] leading-7 text-[#3d4d63]">
              Seven steps, in the order a team uses them. Each step opens its section of the Engage page.
            </p>
          </div>
          <ol className="mt-12 grid gap-px overflow-hidden rounded-[28px] border border-[#d5deea] bg-[#d5deea] md:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW.map((step, index) => (
              <li key={step.id} className="bg-white">
                <Link
                  to={`/engage#${step.id}`}
                  className="flex h-full flex-col gap-3 p-6 transition-colors hover:bg-[#f3f5f8]"
                >
                  <span className="text-[12px] font-medium tracking-[0.16em] text-[#5c6b80]">0{index + 1}</span>
                  <span className="text-[1.2rem] font-medium tracking-[-0.02em] text-[#101828]">{step.title}</span>
                  <span className="text-[14px] leading-6 text-[#3d4d63]">{step.text}</span>
                </Link>
              </li>
            ))}
          </ol>
        </SiteContainer>
      </section>

      <section id="controls" className="border-t border-[#101828]/10">
        <SiteContainer className="py-20 lg:py-28">
          <div className="max-w-[38rem]">
            <Kicker>Sending controls</Kicker>
            <h2 className="mt-4 text-[clamp(2rem,4vw,3.1rem)] font-medium leading-[1.05] tracking-[-0.035em]">
              Every marketing send is checked first.
            </h2>
          </div>
          <ul className="mt-12 grid gap-4 md:grid-cols-3">
            {CONTROLS.map((control) => (
              <li key={control.title} className="flex flex-col gap-3 rounded-[28px] border border-[#d5deea] bg-white p-7">
                <h3 className="text-[1.3rem] font-medium tracking-[-0.02em] text-[#101828]">{control.title}</h3>
                <p className="text-[15px] leading-7 text-[#3d4d63]">{control.text}</p>
                <Link to={control.href} className="mt-auto pt-2 text-[15px] font-medium text-[#1a56db] hover:underline">
                  Read the section
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-10 max-w-[44rem] text-[16px] leading-7 text-[#3d4d63]">
            The business that uses Messign is the sender. Its sending accounts and their credentials belong to that business.
            Sending for a business starts off, and it can be switched off at any time.
          </p>
        </SiteContainer>
      </section>

      <section id="developers" className="border-t border-[#101828]/10 bg-[#e7edf5]">
        <SiteContainer className="grid items-center gap-12 py-20 lg:grid-cols-2 lg:py-28">
          <div>
            <Kicker>Developers</Kicker>
            <h2 className="mt-4 text-[clamp(2rem,4vw,3.1rem)] font-medium leading-[1.05] tracking-[-0.035em]">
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

      <section id="enterprise" className="border-t border-[#101828]/10">
        <SiteContainer className="py-20 lg:py-28">
          <div className="max-w-[38rem]">
            <Kicker>Controls</Kicker>
            <h2 className="mt-4 text-[clamp(2rem,4vw,3.1rem)] font-medium leading-[1.05] tracking-[-0.035em]">
              Controls you can check.
            </h2>
          </div>
          <ol className="mt-12 grid gap-8 md:grid-cols-3">
            {[
              ['Tenant separation', 'Each API key belongs to one tenant. Tenant data is separated by design.'],
              ['Sending controls', 'Consent, suppression, quiet hours, frequency and budget caps are checked before a marketing message is created.'],
              ['Roles', 'Administrators manage sending settings, templates and journeys. Members can view profiles and results.'],
            ].map(([title, body], index) => (
              <li key={title}>
                <p className="text-[12px] tracking-[0.16em] text-[#5c6b80]">0{index + 1}</p>
                <h3 className="mt-3 text-[1.35rem] font-medium tracking-[-0.03em]">{title}</h3>
                <p className="mt-3 text-[15px] leading-7 text-[#3d4d63]">{body}</p>
              </li>
            ))}
          </ol>
          <Link to="/solutions/enterprise" className="mt-10 inline-flex text-[15px] font-medium text-[#1a56db] hover:underline">
            Read more about the controls
          </Link>
        </SiteContainer>
      </section>

      <section id="start" className="bg-[#0c1733] text-white">
        <SiteContainer className="flex flex-col gap-8 py-20 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-[34rem]">
            <h2 className="text-[clamp(2rem,4vw,3.25rem)] font-medium leading-[1.05] tracking-[-0.035em]">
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
