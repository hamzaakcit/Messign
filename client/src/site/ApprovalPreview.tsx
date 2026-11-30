import { useState, type CSSProperties } from 'react';
import { ChevronLeft, ChevronRight, CircleSlash, Clock, RotateCcw } from 'lucide-react';

/**
 * Interactive approval preview for the homepage.
 *
 * It explains one journey decision in three stages: Prepare, Approve, Decision. It is an illustration with example data.
 * Nothing in it reads or writes a workspace, the server, storage, or the URL. The state lives in this component only.
 *
 * Verified behaviour it illustrates (repository evidence, checked before this preview was written):
 * - A journey version is drafted first. Only an administrator can approve it, and activation is refused until it is
 *   approved (server/src/engage/journeyRoutes.ts; server/src/engage/journeys/journeys.ts).
 * - A message step runs only for an active version. The engine creates the message, and the send gate decides when it
 *   is dispatched (server/src/engage/journeys/engine.ts; server/src/engage/messaging/dispatch.ts).
 * - A marketing message without recorded marketing consent is denied by the gate. The message is recorded as blocked,
 *   with the reason "no marketing consent" (server/src/engage/messaging/gate.ts; the message status is blocked).
 *
 * Because the decision exists only after an approved, active version runs, the Decision stage shows no decision until the
 * example has been approved. A visitor cannot see "approval pending" and "message decided" at the same time.
 */

const STAGES = [
  { id: 1, name: 'Prepare' },
  { id: 2, name: 'Approve' },
  { id: 3, name: 'Decision' },
] as const;

type StageId = (typeof STAGES)[number]['id'];

/**
 * Inactive stages are inert: removed from focus and from the accessibility tree at once. The fade is visual only, so a
 * Tab pressed during the fade cannot land on a control that is about to disappear.
 */
const inertWhen = (inert: boolean) => (element: HTMLElement | null): void => {
  element?.toggleAttribute('inert', inert);
};

/**
 * Content that is not shown is hidden with visibility, never removed. It keeps its place in the layout, so the preview is
 * as tall as its tallest state at every width and text size, and no state change moves the page. Hidden content is not
 * focusable and is not announced.
 */
const hiddenWhen = (hide: boolean): CSSProperties | undefined => (hide ? { visibility: 'hidden' } : undefined);

export function ApprovalPreview(): JSX.Element {
  const [stage, setStage] = useState<StageId>(1);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [approved, setApproved] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const stageName = (id: StageId): string => STAGES[id - 1]!.name;
  const goTo = (next: StageId): void => {
    if (next === stage) return;
    setStage(next);
    setAnnouncement(`Stage ${next} of ${STAGES.length}: ${stageName(next)}`);
  };
  const previous = (): void => {
    if (stage > 1) goTo((stage - 1) as StageId);
  };
  const next = (): void => {
    if (stage < STAGES.length) goTo((stage + 1) as StageId);
  };
  const restart = (): void => {
    setStage(1);
    setDetailsOpen(false);
    setApproved(false);
    setAnnouncement(`Example restarted. Stage 1 of ${STAGES.length}: Prepare`);
  };
  const showApprovedExample = (): void => {
    if (approved) return;
    setApproved(true);
    setAnnouncement('Approved example shown. The decision stage is now available.');
  };

  const isActive = (id: StageId): boolean => stage === id;

  return (
    <section className="ms-preview ms-preview-enter" aria-labelledby="approval-preview-title">
      <header className="ms-preview__bar">
        <p className="ms-preview__label">Interactive preview · example data</p>
        <h2 id="approval-preview-title" className="ms-preview__title">
          Journey: Follow-up message
        </h2>
        <p className="ms-preview__explain">
          Journeys wait for approval. Marketing sends are decided before they are sent.
        </p>
        <p className="ms-preview__disclosure">Interactions do not change a live workspace.</p>
      </header>

      <div className="ms-preview__stages" role="group" aria-label="Preview stages">
        {STAGES.map((item) => (
          <button
            key={item.id}
            type="button"
            className="ms-preview__stage"
            aria-current={isActive(item.id) ? 'step' : undefined}
            onClick={() => goTo(item.id)}
          >
            {item.name}
          </button>
        ))}
      </div>

      <div className="ms-preview__body">
        {/* Stage 1 */}
        <section
          ref={inertWhen(!isActive(1))}
          className="ms-preview__panel"
          data-active={isActive(1)}
          aria-hidden={!isActive(1)}
          aria-labelledby="preview-stage-1"
        >
          <h3 id="preview-stage-1" className="ms-preview__heading">
            Prepare
          </h3>
          <dl className="ms-preview__facts">
            <div>
              <dt>Journey</dt>
              <dd>Follow-up message</dd>
            </div>
            <div>
              <dt>Version status</dt>
              <dd>Draft, not approved</dd>
            </div>
            <div>
              <dt>Trigger</dt>
              <dd>An event, an API call, a date, or a segment</dd>
            </div>
            <div>
              <dt>Message step</dt>
              <dd>A template, with variables filled in when the message is created</dd>
            </div>
          </dl>
          <p className="ms-preview__text">
            <strong>Next step:</strong> an administrator approves this version. Activation is refused until it is approved.
          </p>
        </section>

        {/* Stage 2 */}
        <section
          ref={inertWhen(!isActive(2))}
          className="ms-preview__panel"
          data-active={isActive(2)}
          aria-hidden={!isActive(2)}
          aria-labelledby="preview-stage-2"
        >
          <h3 id="preview-stage-2" className="ms-preview__heading">
            Approve
          </h3>
          <p className="ms-preview__text">
            Approval is a separate step. Only an administrator can approve a version, and activation is refused until it is
            approved.
          </p>
          <button
            type="button"
            className="ms-preview__secondary"
            aria-expanded={detailsOpen}
            aria-controls="preview-approval-details"
            onClick={() => setDetailsOpen((open) => !open)}
          >
            View approval
          </button>
          <div id="preview-approval-details" className="ms-preview__details" style={hiddenWhen(!detailsOpen)}>
            <dl className="ms-preview__facts">
              <div>
                <dt>What is recorded</dt>
                <dd>The approver and the time of approval.</dd>
              </div>
              <div>
                <dt>What approval allows</dt>
                <dd>Activation. Customers enter a journey only while its version is active.</dd>
              </div>
            </dl>
            {/* The same button stays in place after it is used, so keyboard focus is never lost. */}
            <button
              type="button"
              className="ms-preview__secondary"
              aria-disabled={approved}
              onClick={showApprovedExample}
            >
              {approved ? 'Approved example shown' : 'Show an approved example'}
            </button>
            <p className="ms-preview__status" style={hiddenWhen(!approved)}>
              <span>Version status: Approved (example). Stage 3 is now available.</span>
            </p>
          </div>
        </section>

        {/* Stage 3 */}
        <section
          ref={inertWhen(!isActive(3))}
          className="ms-preview__panel"
          data-active={isActive(3)}
          aria-hidden={!isActive(3)}
          aria-labelledby="preview-stage-3"
        >
          <h3 id="preview-stage-3" className="ms-preview__heading">
            Decision
          </h3>
          {/* Both outcomes occupy the same cell; only the one that matches the example is shown. */}
          <div className="ms-preview__variants">
            <div className="ms-preview__variant" style={hiddenWhen(!approved)}>
              <p className="ms-decision" data-state="blocked">
                <CircleSlash className="h-4 w-4 shrink-0" aria-hidden />
                <span>Blocked</span>
              </p>
              <p className="ms-preview__text">
                <strong>Reason:</strong> Marketing consent is required before this message can be sent.
              </p>
              <dl className="ms-preview__facts">
                <div>
                  <dt>Journey version</dt>
                  <dd>Approved, then active (example)</dd>
                </div>
                <div>
                  <dt>Customer</dt>
                  <dd>Example customer</dd>
                </div>
                <div>
                  <dt>Marketing consent</dt>
                  <dd>Not recorded</dd>
                </div>
              </dl>
              <p className="ms-preview__note">A blocked message is not sent.</p>
            </div>
            <div className="ms-preview__variant" style={hiddenWhen(approved)}>
              <p className="ms-preview__text">
                <Clock className="inline h-4 w-4 align-[-2px]" aria-hidden />{' '}
                <strong>Not reached yet.</strong> A message step runs only for an active version, so this example has no decision
                until its journey is approved in stage 2.
              </p>
            </div>
          </div>
        </section>
      </div>

      <div className="ms-preview__footer">
        <button
          type="button"
          className="ms-preview__nav"
          aria-disabled={stage === 1}
          onClick={previous}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden />
          Previous
        </button>
        <button
          type="button"
          className="ms-preview__nav ms-preview__nav--primary"
          aria-disabled={stage === STAGES.length}
          onClick={next}
        >
          Next
          <ChevronRight className="h-4 w-4" aria-hidden />
        </button>
        <button type="button" className="ms-preview__restart" onClick={restart}>
          <RotateCcw className="h-4 w-4" aria-hidden />
          Restart example
        </button>
      </div>

      {/* Announces a stage change once, when the visitor makes it. The panel text is not repeated. */}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}
