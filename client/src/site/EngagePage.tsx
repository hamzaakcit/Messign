import { Link } from 'react-router-dom';
import { useCatalog, useLocale } from './i18n/LocaleContext';
import { useSiteHref } from './i18n/hooks';
import { Kicker, PrimaryLink, SecondaryLink, SiteContainer, useSiteMeta } from './ui';
import { EngageChannelDemo } from './story/EngageChannelDemo';
import { ApprovalAndDecisionStory } from './story/ApprovalAndDecisionStory';
import { HeroStage } from './story/HeroStage';
import { JourneyStory } from './story/JourneyStory';
import { ProfilesAndConsentStory } from './story/ProfilesAndConsentStory';

import { releaseCatalogs, enRelease } from './release/messages';
import { RELEASE_ENABLED } from './release/request';

/**
 * Engage product story. It answers five questions in order: what a team organizes, how a journey takes shape, who approves
 * it before activation, what happens when a message reaches the send gate, and what the team can inspect afterwards.
 *
 * The section ids profiles, consent, segments, templates, journeys, approval, send-decisions and email are destinations used
 * by the navigation and the homepage. They are kept, in this order. Do not rename one without changing those links.
 * The interactive compositions live in ./story (each file states the question it answers and the code it is checked against).
 */
export function EngagePage(): JSX.Element {
  const catalog = useCatalog();
  const locale = useLocale();
  const hrefFor = useSiteHref();
  const copy = catalog.engage;
  const hasLocalizedSample = RELEASE_ENABLED && Object.prototype.hasOwnProperty.call(releaseCatalogs, locale.id);
  const template = hasLocalizedSample ? releaseCatalogs[locale.id]!.emailTemplate : enRelease.emailTemplate;
  useSiteMeta(copy.meta.title, copy.meta.description);

  return (
    <div data-testid="site-engage">
      <EngageChannelDemo />
      <section className="story-hero" aria-labelledby="engage-title">
        <SiteContainer className="story-hero__grid">
          <div className="story-hero__text">
            <Kicker>{copy.hero.kicker}</Kicker>
            <h1 id="engage-title" className="story-title">
              {copy.hero.title}
            </h1>
            <p className="story-lede">{copy.hero.lede}</p>
            <div className="story-actions">
              <PrimaryLink href="/developers">{copy.hero.developer}</PrimaryLink>
              <SecondaryLink href="/#workflow">{copy.hero.howItWorks}</SecondaryLink>
            </div>
          </div>
          <HeroStage />
        </SiteContainer>
      </section>

      <ProfilesAndConsentStory />

      <section id="segments" aria-labelledby="segments-heading" className="story-band story-band--paper">
        <SiteContainer className="story-split story-split--reverse">
          <div className="story-split__text">
            <Kicker>{copy.segments.kicker}</Kicker>
            <h2 id="segments-heading" className="story-heading">
              {copy.segments.title}
            </h2>
            <p className="story-copy">{copy.segments.text1}</p>
            <p className="story-copy">{copy.segments.text2}</p>
          </div>
          <figure className="story-example" aria-labelledby="segment-example-title">
            <figcaption id="segment-example-title" className="story-label">
              {copy.segments.exampleLabel}
            </figcaption>
            <p className="story-example__rule">{copy.segments.rule}</p>
            <p className="story-note">{copy.segments.note}</p>
          </figure>
        </SiteContainer>
      </section>

      <section id="templates" aria-labelledby="templates-heading" className="story-band story-band--mist">
        <SiteContainer className="story-split">
          <div className="story-split__text">
            <Kicker>{copy.templates.kicker}</Kicker>
            <h2 id="templates-heading" className="story-heading">
              {copy.templates.title}
            </h2>
            <p className="story-copy">{copy.templates.text1}</p>
            <p className="story-copy">{copy.templates.text2}</p>
          </div>
          <figure className="story-example story-example--code" aria-labelledby="template-example-title">
            <figcaption id="template-example-title" className="story-label">
              {copy.templates.exampleLabel}
            </figcaption>
            <pre className="story-code-block">
              <code lang={RELEASE_ENABLED ? (hasLocalizedSample ? locale.tag : 'en') : undefined} dir={RELEASE_ENABLED ? 'ltr' : undefined}>{template}</code>
            </pre>
            <p className="story-note">{copy.templates.note}</p>
          </figure>
        </SiteContainer>
      </section>

      <JourneyStory />

      <ApprovalAndDecisionStory />

      <section id="email" aria-labelledby="email-heading" className="story-band story-band--paper">
        <SiteContainer>
          <div className="story-email__intro">
            <Kicker>{copy.email.kicker}</Kicker>
            <h2 id="email-heading" className="story-heading">
              {copy.email.title}
            </h2>
          </div>
          <ol className="story-flow" aria-label={copy.email.flowLabel}>
            <li className="story-flow__step">
              <h3 className="story-flow__title">{copy.email.steps.account.title}</h3>
              <p className="story-flow__text">{copy.email.steps.account.text}</p>
            </li>
            <li className="story-flow__step">
              <h3 className="story-flow__title">{copy.email.steps.template.title}</h3>
              <p className="story-flow__text">{copy.email.steps.template.text}</p>
            </li>
            <li className="story-flow__step">
              <h3 className="story-flow__title">{copy.email.steps.decision.title}</h3>
              <p className="story-flow__text">{copy.email.steps.decision.text}</p>
            </li>
            <li className="story-flow__step">
              <h3 className="story-flow__title">{copy.email.steps.feedback.title}</h3>
              <p className="story-flow__text">{copy.email.steps.feedback.text}</p>
            </li>
          </ol>
          <p className="story-note story-note--wide">{copy.email.note}</p>
        </SiteContainer>
      </section>

      <section className="story-band story-band--navy story-closing" aria-labelledby="closing-heading">
        <SiteContainer className="story-closing__grid">
          <div>
            <Kicker tone="ink">{copy.closing.kicker}</Kicker>
            <h2 id="closing-heading" className="story-heading story-heading--ink">
              {copy.closing.title}
            </h2>
          </div>
          <nav aria-label={copy.closing.navLabel} className="story-closing__links">
            <Link to={hrefFor('/developers')} className="story-closing__link">
              {copy.closing.developer}
            </Link>
            <Link to="/login" className="story-closing__link">
              {copy.closing.login}
            </Link>
            <Link to={hrefFor('/#workflow')} className="story-closing__link">
              {copy.closing.howItWorks}
            </Link>
          </nav>
        </SiteContainer>
      </section>
    </div>
  );
}
