import { CircleSlash } from 'lucide-react';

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
  return (
    <figure className="story-stage" aria-labelledby="hero-stage-caption">
      <p className="story-label">Illustrative preview · example data</p>
      <div className="story-stage__grid">
        <article className="story-stage__card story-stage__card--profile" aria-labelledby="hero-profile-title">
          <h3 id="hero-profile-title" className="story-stage__title">
            Customer profile
          </h3>
          <p className="story-stage__value">Example customer</p>
          <p className="story-stage__meta">
            External ID <span className="story-nowrap">customer-1001</span>
          </p>
          <p className="story-stage__line">
            Marketing consent, email: <strong>Not recorded</strong>
          </p>
        </article>

        <article className="story-stage__card story-stage__card--journey" aria-labelledby="hero-journey-title">
          <h3 id="hero-journey-title" className="story-stage__title">
            Journey: Follow-up message
          </h3>
          <ul className="story-stage__steps">
            <li>
              <span className="story-chip" data-state="granted">
                Approved
              </span>{' '}
              by an administrator
            </li>
            <li>
              <span className="story-chip" data-state="granted">
                Active
              </span>
            </li>
            <li>Message step: email, queued</li>
          </ul>
        </article>

        <article className="story-stage__card story-stage__card--decision" aria-labelledby="hero-decision-title">
          <h3 id="hero-decision-title" className="story-stage__title">
            Send decision, at dispatch
          </h3>
          <p className="story-result__pill">
            <span className="story-chip story-chip--result" data-state="deny">
              <CircleSlash className="h-4 w-4" aria-hidden />
              Blocked
            </span>
          </p>
          <p className="story-stage__line">Marketing consent is required before this message can be sent.</p>
        </article>
      </div>
      <figcaption id="hero-stage-caption" className="story-stage__caption">
        The order is approval, then activation, then the send decision at dispatch. The three cards describe the same example
        customer.
      </figcaption>
    </figure>
  );
}
