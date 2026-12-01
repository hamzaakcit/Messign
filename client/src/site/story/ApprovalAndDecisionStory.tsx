import { useState } from 'react';
import { CircleSlash, Clock, Send } from 'lucide-react';
import { format } from '../i18n/format';
import { useCatalog } from '../i18n/LocaleContext';
import { Kicker, SiteContainer } from '../ui';

/**
 * Approval, activation, dispatch and the send decision. It has two anchors, #approval (the sequence) and #send-decisions
 * (the outcomes, what the gate checks, and what the team can inspect afterwards).
 *
 * Question it answers: who approves a journey before it runs, and what happens when a message reaches the send gate?
 * Default: the blocked outcome is selected, because it is the check a visitor most needs to see explained.
 *
 * Reading order is the same on every width: the send-decisions section reads introduction, selector, the selected result
 * and its trail, the list of checks, then the hold note. On a wide screen the selector and result sit beside the
 * introduction and the checks, so the outcomes can be compared without scrolling.
 *
 * Verified behaviour it illustrates (repository evidence):
 * - Approve and activate are administrator actions (server/src/engage/journeyRoutes.ts: requireEngageAdmin). Approval
 *   records who and when (journeys/journeys.ts: approvedBy, approvedAt). Activation is refused for a draft version
 *   (journeys/journeys.ts: "is not approved"). Deactivation is an administrator action (journeyRoutes.ts).
 * - A message step runs only for an active version; the message is created queued (journeys/engine.ts).
 * - The gate runs at dispatch, before any send (messaging/dispatch.ts: dispatchMessage calls evaluateGate first).
 * - Allow: the gate records decision "allow", code "allowed", and an empty reasons list (messaging/gate.ts, the allow path).
 *   After an allow, the application attempts the send. The attempt is recorded as "sent" only when the provider accepts the
 *   request; a transient error is recorded as retry_scheduled, and a permanent one as failed (messaging/dispatch.ts).
 *   Delivery and bounce are recorded only from later provider reports (messaging/messages.ts: ingestProviderEvents).
 * - Deny: a missing marketing consent is decision "deny", code "no_consent", reason "consent", and a "blocked" message event
 *   (gate.ts; dispatch.ts).
 * - Defer: quiet hours are decision "defer", code "quiet_hours", with a retry time. The message stays queued, and no message
 *   event is written (gate.ts: DEFERRING_RULES, retryAt; dispatch.ts).
 * - A switched-off send returns a hold before any row is read or written (gate.ts: evaluateGate; dispatch.ts).
 * - The customer's trail lists each decision with its reasons and the consent record in force (profileTrail.ts).
 */

const SCENARIO_IDS = ['blocked', 'defer', 'allow'] as const;
const MOMENT_IDS = ['draft', 'approval', 'activation', 'dispatch', 'decision'] as const;

type ScenarioId = (typeof SCENARIO_IDS)[number];

interface Outcome {
  readonly button: string;
  readonly decision: string;
  readonly code: string;
  readonly reasons?: readonly string[];
  readonly retry?: string;
  readonly messageStatus: string;
  readonly note?: string;
  readonly consent: string;
  readonly trail: readonly string[];
}

export function ApprovalAndDecisionStory(): JSX.Element {
  const copy = useCatalog().engage;
  const approval = copy.approval;
  const decisions = copy.decisions;
  const [scenarioId, setScenarioId] = useState<ScenarioId>('blocked');
  const scenario = decisions.outcomes[scenarioId] as Outcome;
  const reasons = scenario.reasons ?? [];

  return (
    <>
      <section id="approval" aria-labelledby="approval-heading" className="story-band story-band--paper">
        <SiteContainer className="story-approval">
          <div className="story-approval__intro">
            <Kicker>{approval.kicker}</Kicker>
            <h2 id="approval-heading" className="story-heading story-heading--strong">
              {approval.title}
            </h2>
            <p className="story-copy">{approval.text}</p>
          </div>

          <div className="story-approval__panel">
            <ol className="story-timeline" aria-label={approval.timelineLabel}>
              {MOMENT_IDS.map((id, index) => {
                const moment = approval.moments[id];
                const isDecision = id === 'decision';
                const isDispatch = id === 'dispatch';
                return (
                  <li key={id} className="story-timeline__step" data-kind={isDecision ? 'decision' : 'step'}>
                    <span className="story-timeline__marker" aria-hidden>
                      {isDecision ? (
                        scenarioId === 'blocked' ? (
                          <CircleSlash className="h-4 w-4" />
                        ) : scenarioId === 'defer' ? (
                          <Clock className="h-4 w-4" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )
                      ) : (
                        index + 1
                      )}
                    </span>
                    <div className="story-timeline__body">
                      <h3 className="story-timeline__title">
                        {moment.title}
                        {isDecision ? (
                          <span className="story-timeline__outcome">{format(approval.moments.decision.outcome, { decision: scenario.decision })}</span>
                        ) : null}
                      </h3>
                      <p className="story-timeline__text">
                        {isDecision ? `${moment.text} ${scenario.messageStatus}` : moment.text}
                      </p>
                      {isDispatch ? <p className="story-timeline__note">{approval.moments.dispatch.note}</p> : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
          <p className="story-note story-note--wide">{approval.note}</p>
        </SiteContainer>
      </section>

      <section id="send-decisions" aria-labelledby="send-decisions-heading" className="story-band story-band--mist">
        <SiteContainer className="story-decision">
          <div className="story-decision__intro">
            <Kicker>{decisions.kicker}</Kicker>
            <h2 id="send-decisions-heading" className="story-heading">
              {decisions.title}
            </h2>
            <p className="story-copy">{decisions.text}</p>
          </div>

          <div className="story-outcome">
            <p className="story-label">{decisions.label}</p>
            <div role="group" aria-label={decisions.groupLabel} className="story-outcomes">
              {SCENARIO_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  className="story-outcome__button"
                  aria-pressed={id === scenarioId}
                  onClick={() => setScenarioId(id)}
                >
                  {(decisions.outcomes[id] as Outcome).button}
                </button>
              ))}
            </div>

            <div key={scenarioId} className="story-result" data-state={scenarioId}>
              <p className="story-result__pill">
                <span data-state={scenarioId} className="story-chip story-chip--result">
                  {scenario.decision}
                </span>
                <span className="story-code">{format(decisions.codeLabel, { code: scenario.code })}</span>
              </p>
              <h3 className="story-result__heading">{decisions.reasonsHeading}</h3>
              {reasons.length > 0 ? (
                <ul className="story-result__list">
                  {reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              ) : (
                <p className="story-note">{decisions.noReasons}</p>
              )}
              {scenario.retry ? <p className="story-result__retry">{scenario.retry}</p> : null}
              <p className="story-result__status">
                <strong>{decisions.messageLabel}</strong> {scenario.messageStatus}
              </p>
              {scenario.note ? <p className="story-note">{scenario.note}</p> : null}
            </div>

            <div className="story-inspect">
              <h3 className="story-inspect__title">{decisions.inspectHeading}</h3>
              <ul className="story-inspect__list">
                {scenario.trail.map((line) => (
                  <li key={line}>{line}</li>
                ))}
                <li>{format(decisions.consentInForce, { consent: scenario.consent })}</li>
              </ul>
            </div>
          </div>

          <div className="story-decision__checks">
            <h3 className="story-decision__checks-title">{decisions.checksHeading}</h3>
            <ul className="story-decision__list">
              {decisions.checks.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>

          <p className="story-note story-note--hold">{decisions.hold}</p>
        </SiteContainer>
      </section>
    </>
  );
}
