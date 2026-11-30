import { Link } from 'react-router-dom';
import { PageHeader, SiteContainer, useSiteMeta } from './ui';

/**
 * Engage page: one workflow, in the order a team uses it, from customer profile to approved message.
 * Every section id here is a destination used by the navigation and the homepage. Do not rename one without
 * changing those links.
 */
const STEPS: Array<{ id: string; title: string; paragraphs: string[]; points?: string[] }> = [
  {
    id: 'profiles',
    title: 'Customer profiles',
    paragraphs: [
      'Each customer has one profile. A profile keeps one active email address and one active phone number. When an address or number changes, the earlier value is kept as history, so the customer can still be matched.',
      'Profiles are added by CSV import or through the API.',
    ],
  },
  {
    id: 'consent',
    title: 'Consent and customer history',
    paragraphs: [
      'Consent is recorded for each channel and purpose, with its source, its time and its evidence. A grant needs evidence. A withdrawal is recorded as well.',
      'Every change stays in the customer’s history, so a team can see when and how consent was given or withdrawn.',
    ],
  },
  {
    id: 'segments',
    title: 'Segments',
    paragraphs: [
      'A segment is a rule over customer attributes and order history. The rule is previewed before it is saved.',
      'A scheduled segment run adds each matching customer to a journey once per run.',
    ],
  },
  {
    id: 'templates',
    title: 'Templates',
    paragraphs: [
      'Email templates use variables. A variable with no value stops the render, so no message goes out with a blank field.',
      'Marketing email must include a one-click unsubscribe link. Without it, the send decision refuses the message.',
    ],
  },
  {
    id: 'journeys',
    title: 'Journeys',
    paragraphs: [
      'A journey has versions. A version has a trigger, steps and an optional holdout group.',
    ],
    points: [
      'Triggers: an event, an API call, a date attribute, or a segment.',
      'Steps: wait, branch, send a message, or exit.',
      'Holdout: a share of customers receives no message, so results can be compared.',
      'Repeating a trigger does not repeat a step.',
    ],
  },
  {
    id: 'approval',
    title: 'Approval before activation',
    paragraphs: [
      'A journey version must be approved before it can be activated. The approval and the activation are recorded with who did them and when.',
      'An active journey can be deactivated at any time.',
    ],
  },
  {
    id: 'send-decisions',
    title: 'Send decision and message controls',
    paragraphs: [
      'Before a message is sent, the send decision checks suppression and the budget cap. Before a marketing message is sent, it also checks the customer’s consent, quiet hours and the frequency cap. For live sending, it also checks the readiness items.',
      'A message that fails a check is blocked. Quiet hours and the WhatsApp 24-hour recipient limit can make it wait instead. The customer’s trail records each decision, with reasons for any block or wait. A business can switch its sending off at any time. While sending is off, no decision is recorded.',
    ],
  },
  {
    id: 'email',
    title: 'Email',
    paragraphs: [
      'Email is sent from an email account that the business connects. Bounce and complaint reports arrive on a signed webhook, and an address is suppressed when a report says so.',
      'Every marketing email carries a one-click unsubscribe link.',
    ],
  },
];

/** Engage product page. It answers one question: what does a team do in Messign, from profile to approved message. */
export function EngagePage(): JSX.Element {
  useSiteMeta(
    'Messign Engage: profiles, consent, journeys and approval',
    'Customer profiles, consent history, segments, templates, journeys, approval, and the send decision that checks messages before they are sent.',
  );

  return (
    <SiteContainer>
      <PageHeader
        kicker="Messign Engage"
        title="From customer profile to approved message."
        lede="A team keeps each customer’s profile and consent in one place, builds segments and templates, and runs journeys that wait for approval. A marketing message is sent only after a send decision allows it."
      />
      <div className="pb-20">
        {STEPS.map((step, index) => (
          <section
            key={step.id}
            id={step.id}
            aria-labelledby={`${step.id}-heading`}
            className="grid gap-4 border-t border-[#101828]/10 py-10 lg:grid-cols-[16rem_1fr] lg:gap-10"
          >
            <div>
              <p className="text-[12px] font-medium uppercase tracking-[0.16em] text-[#5c6b80]">Step {index + 1}</p>
              <h2 id={`${step.id}-heading`} className="mt-2 text-[1.7rem] font-medium tracking-[-0.03em]">
                {step.title}
              </h2>
            </div>
            <div className="max-w-[40rem] space-y-4 text-[16px] leading-7 text-[#3d4d63]">
              {step.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
              {step.points ? (
                <ul className="list-disc space-y-2 pl-5">
                  {step.points.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </section>
        ))}
        <div className="flex flex-wrap gap-6 border-t border-[#101828]/10 pt-10 text-[15px]">
          <Link to="/developers" className="font-medium text-[#1a56db] hover:underline">
            Developer overview
          </Link>
          <Link to="/login" className="font-medium text-[#1a56db] hover:underline">
            Login to your workspace
          </Link>
        </div>
      </div>
    </SiteContainer>
  );
}
