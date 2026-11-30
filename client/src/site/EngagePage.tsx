import { Link } from 'react-router-dom';
import { Kicker, PrimaryLink, SecondaryLink, SiteContainer, useSiteMeta } from './ui';
import { ApprovalAndDecisionStory } from './story/ApprovalAndDecisionStory';
import { HeroStage } from './story/HeroStage';
import { JourneyStory } from './story/JourneyStory';
import { ProfilesAndConsentStory } from './story/ProfilesAndConsentStory';

/**
 * Engage product story. It answers five questions in order: what a team organizes, how a journey takes shape, who approves
 * it before activation, what happens when a message reaches the send gate, and what the team can inspect afterwards.
 *
 * The section ids profiles, consent, segments, templates, journeys, approval, send-decisions and email are destinations used
 * by the navigation and the homepage. They are kept, in this order. Do not rename one without changing those links.
 * The interactive compositions live in ./story (each file states the question it answers and the code it is checked against).
 */
export function EngagePage(): JSX.Element {
  useSiteMeta(
    'Messign Engage: profiles, consent, journeys and approval',
    'Customer profiles, consent history, segments, templates, journeys, approval, and the send decision that checks messages before they are sent.',
  );

  return (
    <div data-testid="site-engage">
      <section className="story-hero" aria-labelledby="engage-title">
        <SiteContainer className="story-hero__grid">
          <div className="story-hero__text">
            <Kicker>Messign Engage</Kicker>
            <h1 id="engage-title" className="story-title">
              From context to a controlled send.
            </h1>
            <p className="story-lede">
              Teams work with customer context and consent. Journeys need an administrator’s approval before they can activate.
              A marketing message is checked when it is dispatched, and a blocked or deferred decision records its reason.
            </p>
            <div className="story-actions">
              <PrimaryLink href="/developers">Developer overview</PrimaryLink>
              <SecondaryLink href="/#workflow">How a team works</SecondaryLink>
            </div>
          </div>
          <HeroStage />
        </SiteContainer>
      </section>

      <ProfilesAndConsentStory />

      <section id="segments" aria-labelledby="segments-heading" className="story-band story-band--paper">
        <SiteContainer className="story-split story-split--reverse">
          <div className="story-split__text">
            <Kicker>Segments</Kicker>
            <h2 id="segments-heading" className="story-heading">
              A segment decides who a journey reaches.
            </h2>
            <p className="story-copy">
              A segment is a rule over customer attributes, order history, consent and contact details. A team can preview how many
              customers match before it publishes a version of the segment.
            </p>
            <p className="story-copy">
              A scheduled segment run adds each matching customer to a journey once per run.
            </p>
          </div>
          <figure className="story-example" aria-labelledby="segment-example-title">
            <figcaption id="segment-example-title" className="story-label">
              Example rule · illustrative
            </figcaption>
            <p className="story-example__rule">Customers with at least one order in the last 30 days, and email consent granted.</p>
            <p className="story-note">
              The preview counts the matching customers before a version is published. A customer who has been erased is never in a
              segment.
            </p>
          </figure>
        </SiteContainer>
      </section>

      <section id="templates" aria-labelledby="templates-heading" className="story-band story-band--mist">
        <SiteContainer className="story-split">
          <div className="story-split__text">
            <Kicker>Templates</Kicker>
            <h2 id="templates-heading" className="story-heading">
              A template fills in its variables, or it does not send.
            </h2>
            <p className="story-copy">
              Email templates use variables. A variable with no value stops the render, so no message goes out with a blank field.
            </p>
            <p className="story-copy">
              Marketing email must include a one-click unsubscribe link. Without it, the send decision refuses the message.
            </p>
          </div>
          <figure className="story-example story-example--code" aria-labelledby="template-example-title">
            <figcaption id="template-example-title" className="story-label">
              Example template · illustrative
            </figcaption>
            <pre className="story-code-block">
              <code>{'Subject: Your order is ready, {{first_name | default: "there"}}'}</code>
            </pre>
            <p className="story-note">With a value for first_name, the subject fills in. Without one, the default is used.</p>
          </figure>
        </SiteContainer>
      </section>

      <JourneyStory />

      <ApprovalAndDecisionStory />

      <section id="email" aria-labelledby="email-heading" className="story-band story-band--paper">
        <SiteContainer>
          <div className="story-email__intro">
            <Kicker>Email</Kicker>
            <h2 id="email-heading" className="story-heading">
              Email goes out from the business’s own account, with a one-click unsubscribe.
            </h2>
          </div>
          <ol className="story-flow" aria-label="How a marketing email moves through Engage">
            <li className="story-flow__step">
              <h3 className="story-flow__title">Account</h3>
              <p className="story-flow__text">The business connects its email account. Email is sent from that account.</p>
            </li>
            <li className="story-flow__step">
              <h3 className="story-flow__title">Template</h3>
              <p className="story-flow__text">A marketing email carries a one-click unsubscribe link.</p>
            </li>
            <li className="story-flow__step">
              <h3 className="story-flow__title">Send decision</h3>
              <p className="story-flow__text">
                A marketing email without the link is refused. Live sending also checks the readiness items recorded for the
                business.
              </p>
            </li>
            <li className="story-flow__step">
              <h3 className="story-flow__title">Feedback</h3>
              <p className="story-flow__text">
                Bounce and complaint reports arrive on a signed webhook. An address is suppressed when a report says so.
              </p>
            </li>
          </ol>
          <p className="story-note story-note--wide">
            Live sending needs readiness items recorded for the business. This page does not claim that live sending is available.
          </p>
        </SiteContainer>
      </section>

      <section className="story-band story-band--navy story-closing" aria-labelledby="closing-heading">
        <SiteContainer className="story-closing__grid">
          <div>
            <Kicker tone="ink">Next</Kicker>
            <h2 id="closing-heading" className="story-heading story-heading--ink">
              Read the developer overview, or log in to your workspace.
            </h2>
          </div>
          <nav aria-label="Next steps" className="story-closing__links">
            <Link to="/developers" className="story-closing__link">
              Developer overview
            </Link>
            <Link to="/login" className="story-closing__link">
              Log in to your workspace
            </Link>
            <Link to="/#workflow" className="story-closing__link">
              How a team works
            </Link>
          </nav>
        </SiteContainer>
      </section>
    </div>
  );
}
