import { useState } from 'react';
import { CircleSlash, Clock, Send } from 'lucide-react';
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

type ScenarioId = 'blocked' | 'defer' | 'allow';

const SCENARIOS: Array<{
  id: ScenarioId;
  button: string;
  decision: string;
  code: string;
  reasons: string[];
  retry: string | null;
  messageStatus: string;
  note: string | null;
  consent: string;
  trail: string[];
}> = [
  {
    id: 'blocked',
    button: 'Blocked: no marketing consent',
    decision: 'Blocked',
    code: 'no_consent',
    reasons: ['Consent: no marketing consent is recorded for this customer and channel.'],
    retry: null,
    messageStatus: 'Blocked. The message is not sent.',
    note: null,
    consent: 'None recorded',
    trail: [
      'Decision: deny, code no_consent, with its reason listed',
      'Message event: blocked, with the same code',
      'Message step: the message was created as queued before the check ran',
    ],
  },
  {
    id: 'defer',
    button: 'Made to wait: quiet hours',
    decision: 'Made to wait',
    code: 'quiet_hours',
    reasons: ['Quiet hours: the business’s quiet hours are running, in its time zone.'],
    retry: 'Retry time: the end of quiet hours, recorded with the decision.',
    messageStatus: 'Still queued. It is checked again at the retry time.',
    note: null,
    consent: 'Granted (example entry)',
    trail: [
      'Decision: defer, code quiet_hours, with the retry time recorded',
      'Message: still queued. No message event is written for a wait',
      'Message step: the message was created as queued',
    ],
  },
  {
    id: 'allow',
    button: 'Allowed: every check passes',
    decision: 'Allowed',
    code: 'allowed',
    reasons: [],
    retry: null,
    messageStatus: 'Allowed to send. The send is attempted next, and its outcome is recorded separately.',
    note: 'An allowed decision is not proof that the provider accepted the message, or that it was delivered.',
    consent: 'Granted (example entry)',
    trail: [
      'Decision: allow, code allowed, with an empty reasons list',
      'Send attempt: recorded as sent only if the provider accepts. Otherwise a retry or a failure is recorded',
      'Delivery report: a separate provider report, if one arrives later',
    ],
  },
];

const MOMENTS = [
  {
    id: 'draft',
    title: 'Draft version',
    text: 'A team builds the version. A draft runs no steps.',
  },
  {
    id: 'approval',
    title: 'Approval',
    text: 'An administrator approves the version. The approver and the time are recorded.',
  },
  {
    id: 'activation',
    title: 'Activation',
    text: 'The version becomes active. Activation is refused while the version is still a draft.',
  },
  {
    id: 'dispatch',
    title: 'Message dispatch',
    text: 'A queued message reaches the send gate before any send.',
  },
  {
    id: 'decision',
    title: 'Send decision',
    text: 'The gate records the outcome for this message.',
  },
] as const;

/** The checks the send decision runs, in the order the product applies them. Each line restates verified behaviour. */
const CHECKS = [
  'Before a message is sent, the send decision checks suppression and the budget cap.',
  'Before a marketing message is sent, it also checks the customer’s consent, quiet hours and the frequency cap.',
  'For live sending, it also checks the readiness items.',
  'A message that fails a check is blocked. Quiet hours and the WhatsApp 24-hour recipient limit can make it wait instead.',
  'The customer’s trail records each decision, with reasons for any block or wait. A business can switch its sending off at any time.',
];

export function ApprovalAndDecisionStory(): JSX.Element {
  const [scenarioId, setScenarioId] = useState<ScenarioId>('blocked');
  const scenario = SCENARIOS.find((item) => item.id === scenarioId) ?? SCENARIOS[0]!;

  return (
    <>
      <section id="approval" aria-labelledby="approval-heading" className="story-band story-band--paper">
        <SiteContainer className="story-approval">
          <div className="story-approval__intro">
            <Kicker>Approval before activation</Kicker>
            <h2 id="approval-heading" className="story-heading story-heading--strong">
              Nothing runs until an administrator has approved and activated it.
            </h2>
            <p className="story-copy">
              A journey version must be approved before it can be activated. The approval and the activation are recorded with who
              did them and when. An active journey can be deactivated at any time.
            </p>
          </div>

          <div className="story-approval__panel">
            <ol className="story-timeline" aria-label="From draft to send decision">
              {MOMENTS.map((moment, index) => {
                const isDecision = moment.id === 'decision';
                const isDispatch = moment.id === 'dispatch';
                return (
                  <li key={moment.id} className="story-timeline__step" data-kind={isDecision ? 'decision' : 'step'}>
                    <span className="story-timeline__marker" aria-hidden>
                      {isDecision ? (
                        scenario.id === 'blocked' ? (
                          <CircleSlash className="h-4 w-4" />
                        ) : scenario.id === 'defer' ? (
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
                        {isDecision ? <span className="story-timeline__outcome">: {scenario.decision}</span> : null}
                      </h3>
                      <p className="story-timeline__text">
                        {isDecision ? `${moment.text} ${scenario.messageStatus}` : moment.text}
                      </p>
                      {isDispatch ? <p className="story-timeline__note">Creating a message does not send it.</p> : null}
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
          <p className="story-note story-note--wide">
            For this journey version, nothing runs before activation, so its message steps have no decisions yet. Other journeys
            and messages have their own decisions.
          </p>
        </SiteContainer>
      </section>

      <section id="send-decisions" aria-labelledby="send-decisions-heading" className="story-band story-band--mist">
        <SiteContainer className="story-decision">
          <div className="story-decision__intro">
            <Kicker>Send decision</Kicker>
            <h2 id="send-decisions-heading" className="story-heading">
              A marketing message is sent only after a send decision allows it.
            </h2>
            <p className="story-copy">Choose an outcome to see what the gate records for one example message.</p>
          </div>

          <div className="story-outcome">
            <p className="story-label">Illustrative preview · example data</p>
            <div role="group" aria-label="Outcome to inspect" className="story-outcomes">
              {SCENARIOS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="story-outcome__button"
                  aria-pressed={item.id === scenarioId}
                  onClick={() => setScenarioId(item.id)}
                >
                  {item.button}
                </button>
              ))}
            </div>

            <div key={scenario.id} className="story-result" data-state={scenario.id}>
              <p className="story-result__pill">
                <span data-state={scenario.id} className="story-chip story-chip--result">
                  {scenario.decision}
                </span>
                <span className="story-code">Code: {scenario.code}</span>
              </p>
              <h3 className="story-result__heading">Reasons recorded</h3>
              {scenario.reasons.length > 0 ? (
                <ul className="story-result__list">
                  {scenario.reasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
              ) : (
                <p className="story-note">No reasons are listed. The decision carries the code allowed and an empty reasons list.</p>
              )}
              {scenario.retry ? <p className="story-result__retry">{scenario.retry}</p> : null}
              <p className="story-result__status">
                <strong>Message:</strong> {scenario.messageStatus}
              </p>
              {scenario.note ? <p className="story-note">{scenario.note}</p> : null}
            </div>

            <div className="story-inspect">
              <h3 className="story-inspect__title">What the team can inspect afterwards</h3>
              <ul className="story-inspect__list">
                {scenario.trail.map((line) => (
                  <li key={line}>{line}</li>
                ))}
                <li>Consent in force at the decision: {scenario.consent}</li>
              </ul>
            </div>
          </div>

          <div className="story-decision__checks">
            <h3 className="story-decision__checks-title">What the send decision checks</h3>
            <ul className="story-decision__list">
              {CHECKS.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>

          <p className="story-note story-note--hold">
            While sending is switched off, nothing is dispatched and no decision row is written. That is a hold, not a decision.
          </p>
        </SiteContainer>
      </section>
    </>
  );
}
