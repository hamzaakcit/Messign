import { useState } from 'react';
import { CircleSlash, Clock, Send } from 'lucide-react';
import { Kicker, SiteContainer } from '../ui';

/**
 * Approval, activation, dispatch and the send decision: the strongest composition on the page. It has two anchors,
 * #approval (the sequence) and #send-decisions (the outcomes and what the team can inspect afterwards).
 *
 * Question it answers: who approves a journey before it runs, and what happens when a message reaches the send gate?
 * Default: the blocked outcome is selected, because it is the check a visitor most needs to see explained.
 *
 * The moments are shown in the order the product runs them. A send decision is only ever shown after the journey version
 * has been approved and activated, so no outcome appears before activation.
 *
 * Verified behaviour it illustrates (repository evidence):
 * - Approve and activate are administrator actions (server/src/engage/journeyRoutes.ts: requireEngageAdmin). Approval
 *   records who and when (journeys/journeys.ts: approvedBy, approvedAt). Activation is refused for a draft version
 *   (journeys/journeys.ts: "is not approved"). Deactivation is an administrator action (journeyRoutes.ts).
 * - A message step runs only for an active version; the message is created queued (journeys/engine.ts).
 * - The gate runs at dispatch, before any send (messaging/dispatch.ts: dispatchMessage calls evaluateGate first).
 * - An allow decision is recorded with code "allowed" and an empty reasons list (messaging/gate.ts: recordDecision with
 *   reasons = [] on the allow path). A missing marketing consent is a deny: decision "deny", code "no_consent", reason
 *   "consent", message event "blocked" (gate.ts; dispatch.ts). Quiet hours are a defer: decision "defer", code
 *   "quiet_hours", a retry time, and next_attempt_at set on the message (gate.ts: DEFERRING_RULES, retryAt).
 * - A switched-off send returns a hold before any row is read or written (gate.ts: evaluateGate; dispatch.ts).
 * - The customer's trail lists each decision with its reasons and the consent record in force (profileTrail.ts).
 * - Provider delivery reports are recorded separately from the decision (messaging/messages.ts: ingestProviderEvents).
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
    messageStatus: 'Handed to the sending account. The sent event is recorded.',
    consent: 'Granted (example entry)',
    trail: [
      'Decision: allow, code allowed, with an empty reasons list',
      'Message event: sent, recorded when the provider accepts the request',
      'Delivery reports, if any, arrive separately. An allowed decision is not proof of delivery.',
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
            Before activation, no message step runs and no decision exists. The outcomes below are for a message that reached dispatch
            after activation.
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
            <p className="story-copy">
              Before a message is sent, the send decision checks suppression and the budget cap. Before a marketing message is sent,
              it also checks the customer’s consent, quiet hours and the frequency cap. For live sending, it also checks the
              readiness items.
            </p>
            <p className="story-copy">
              A message that fails a check is blocked. Quiet hours and the WhatsApp 24-hour recipient limit can make it wait instead.
              The customer’s trail records each decision, with reasons for any block or wait. A business can switch its sending off at
              any time.
            </p>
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
                <p className="story-note">
                  No reasons are listed. An allowed decision carries the code allowed and an empty reasons list.
                </p>
              )}
              {scenario.retry ? <p className="story-result__retry">{scenario.retry}</p> : null}
              <p className="story-result__status">
                <strong>Message:</strong> {scenario.messageStatus}
              </p>
            </div>

            <div className="story-inspect">
              <h3 className="story-inspect__title">What the team can inspect afterwards</h3>
              <p className="story-note">The customer’s trail for this example:</p>
              <ul className="story-inspect__list">
                {scenario.trail.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <p className="story-note">Consent in force at the decision: {scenario.consent}.</p>
            </div>

            <p className="story-note story-note--hold">
              While sending is switched off, nothing is dispatched and no decision row is written. That is a hold, not a decision.
            </p>
          </div>
        </SiteContainer>
      </section>
    </>
  );
}
