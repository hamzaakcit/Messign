import { CircleSlash } from 'lucide-react';
import { useCatalog } from '../i18n/LocaleContext';

/**
 * The Engage hero illustration: three product surfaces that describe one example customer.
 *
 * Question it answers: what does the product put together, and in what order does a send decision happen?
 * It is static, so it needs no interaction to be read. Everything in it is example data.
 *
 * It shows one coherent sequence, and only one: the journey version is approved and active, and the decision is taken at
 * dispatch, after activation. It does not show a draft next to an active version, or a decision before activation
 * (see the approval section for the full order).
 */
export function HeroStage(): JSX.Element {
  const copy = useCatalog().engage.heroStage;
  return (
    <figure className="story-stage" aria-labelledby="hero-stage-caption">
      <p className="story-label">{copy.label}</p>
      <div className="story-stage__grid">
        <article className="story-stage__card story-stage__card--profile" aria-labelledby="hero-profile-title">
          <h3 id="hero-profile-title" className="story-stage__title">
            {copy.profile.title}
          </h3>
          <p className="story-stage__value">{copy.profile.value}</p>
          <p className="story-stage__meta">
            {copy.profile.externalId} <span className="story-nowrap">{copy.profile.externalIdValue}</span>
          </p>
          <p className="story-stage__line">
            {copy.profile.consentLabel} <strong>{copy.profile.consentValue}</strong>
          </p>
        </article>

        <article className="story-stage__card story-stage__card--journey" aria-labelledby="hero-journey-title">
          <h3 id="hero-journey-title" className="story-stage__title">
            {copy.journey.title}
          </h3>
          <ul className="story-stage__steps">
            <li>
              <span className="story-chip" data-state="granted">
                {copy.journey.approved}
              </span>{' '}
              {copy.journey.approvedBy}
            </li>
            <li>
              <span className="story-chip" data-state="granted">
                {copy.journey.active}
              </span>
            </li>
            <li>{copy.journey.messageStep}</li>
          </ul>
        </article>

        <article className="story-stage__card story-stage__card--decision" aria-labelledby="hero-decision-title">
          <h3 id="hero-decision-title" className="story-stage__title">
            {copy.decision.title}
          </h3>
          <p className="story-result__pill">
            <span className="story-chip story-chip--result" data-state="deny">
              <CircleSlash className="h-4 w-4" aria-hidden />
              {copy.decision.blocked}
            </span>
          </p>
          <p className="story-stage__line">{copy.decision.reason}</p>
        </article>
      </div>
      <figcaption id="hero-stage-caption" className="story-stage__caption">
        {copy.caption}
      </figcaption>
    </figure>
  );
}
