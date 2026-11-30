import { useState } from 'react';
import { ChevronLeft, ChevronRight, CircleSlash, Clock, RotateCcw } from 'lucide-react';
import { format } from './i18n/format';
import { useCatalog } from './i18n/LocaleContext';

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
 *
 * Layout: only the current stage is rendered, so the preview is as tall as that stage's content. The stage selector sits
 * above the content, and Previous, Next and Restart sit directly below it. Those controls keep their place when the stage
 * changes, so focus stays on the control the visitor used.
 */

const STAGE_IDS = [1, 2, 3] as const;

type StageId = (typeof STAGE_IDS)[number];

export function ApprovalPreview(): JSX.Element {
  const catalog = useCatalog();
  const copy = catalog.approvalPreview;
  const total = STAGE_IDS.length;
  const stageNames: Record<StageId, string> = {
    1: copy.stages.prepare,
    2: copy.stages.approve,
    3: copy.stages.decision,
  };

  const [stage, setStage] = useState<StageId>(1);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [approved, setApproved] = useState(false);
  const [announcement, setAnnouncement] = useState('');

  const goTo = (next: StageId): void => {
    if (next === stage) return;
    setStage(next);
    setAnnouncement(format(copy.announce.stage, { number: next, total, name: stageNames[next] }));
  };
  const previous = (): void => {
    if (stage > 1) goTo((stage - 1) as StageId);
  };
  const next = (): void => {
    if (stage < total) goTo((stage + 1) as StageId);
  };
  const restart = (): void => {
    setStage(1);
    setDetailsOpen(false);
    setApproved(false);
    setAnnouncement(format(copy.announce.restarted, { number: 1, total, name: stageNames[1] }));
  };
  const showApprovedExample = (): void => {
    if (approved) return;
    setApproved(true);
    setAnnouncement(copy.announce.approved);
  };

  return (
    <section className="ms-preview ms-preview-enter" aria-labelledby="approval-preview-title">
      <header className="ms-preview__bar">
        <p className="ms-preview__label">{copy.label}</p>
        <h2 id="approval-preview-title" className="ms-preview__title">
          {copy.title}
        </h2>
        <p className="ms-preview__explain">{copy.explain}</p>
        <p className="ms-preview__disclosure">{copy.disclosure}</p>
      </header>

      <div className="ms-preview__stages" role="group" aria-label={copy.stagesGroup}>
        {STAGE_IDS.map((id) => (
          <button
            key={id}
            type="button"
            className="ms-preview__stage"
            aria-current={stage === id ? 'step' : undefined}
            onClick={() => goTo(id)}
          >
            {stageNames[id]}
          </button>
        ))}
      </div>

      <div className="ms-preview__body">
        {stage === 1 ? (
          <section className="ms-preview__panel" aria-labelledby="preview-stage-1">
            <h3 id="preview-stage-1" className="ms-preview__heading">
              {copy.prepare.heading}
            </h3>
            <dl className="ms-preview__facts">
              <div>
                <dt>{copy.prepare.facts.journey}</dt>
                <dd>{copy.prepare.facts.journeyValue}</dd>
              </div>
              <div>
                <dt>{copy.prepare.facts.versionStatus}</dt>
                <dd>{copy.prepare.facts.versionStatusValue}</dd>
              </div>
              <div>
                <dt>{copy.prepare.facts.trigger}</dt>
                <dd>{copy.prepare.facts.triggerValue}</dd>
              </div>
              <div>
                <dt>{copy.prepare.facts.messageStep}</dt>
                <dd>{copy.prepare.facts.messageStepValue}</dd>
              </div>
            </dl>
            <p className="ms-preview__text">
              <strong>{copy.prepare.nextStepLabel}</strong> {copy.prepare.nextStep}
            </p>
          </section>
        ) : null}

        {stage === 2 ? (
          <section className="ms-preview__panel" aria-labelledby="preview-stage-2">
            <h3 id="preview-stage-2" className="ms-preview__heading">
              {copy.approve.heading}
            </h3>
            <p className="ms-preview__text">{copy.approve.text}</p>
            <div className="ms-preview__actions">
              <button
                type="button"
                className="ms-preview__secondary"
                aria-expanded={detailsOpen}
                aria-controls="preview-approval-details"
                onClick={() => setDetailsOpen((open) => !open)}
              >
                {copy.approve.viewApproval}
              </button>
              {/* The region stays in place so aria-controls always names an element; its content appears on request. */}
              <div id="preview-approval-details" className="ms-preview__details">
                {detailsOpen ? (
                  <dl className="ms-preview__facts">
                    <div>
                      <dt>{copy.approve.details.recordedLabel}</dt>
                      <dd>{copy.approve.details.recordedValue}</dd>
                    </div>
                    <div>
                      <dt>{copy.approve.details.allowsLabel}</dt>
                      <dd>{copy.approve.details.allowsValue}</dd>
                    </div>
                  </dl>
                ) : null}
              </div>
              {/* The same button stays in place after it is used, so keyboard focus is never lost. */}
              <button type="button" className="ms-preview__secondary" aria-disabled={approved} onClick={showApprovedExample}>
                {approved ? copy.approve.approvedShown : copy.approve.showApproved}
              </button>
            </div>
            {approved ? (
              <p className="ms-preview__status">
                <span>{copy.approve.status}</span>
              </p>
            ) : null}
          </section>
        ) : null}

        {stage === 3 ? (
          <section className="ms-preview__panel" aria-labelledby="preview-stage-3">
            <h3 id="preview-stage-3" className="ms-preview__heading">
              {copy.decision.heading}
            </h3>
            {approved ? (
              <>
                <p className="ms-decision" data-state="blocked">
                  <CircleSlash className="h-4 w-4 shrink-0" aria-hidden />
                  <span>{copy.decision.blocked}</span>
                </p>
                <p className="ms-preview__text">
                  <strong>{copy.decision.reasonLabel}</strong> {copy.decision.reason}
                </p>
                <dl className="ms-preview__facts">
                  <div>
                    <dt>{copy.decision.facts.version}</dt>
                    <dd>{copy.decision.facts.versionValue}</dd>
                  </div>
                  <div>
                    <dt>{copy.decision.facts.customer}</dt>
                    <dd>{copy.decision.facts.customerValue}</dd>
                  </div>
                  <div>
                    <dt>{copy.decision.facts.consent}</dt>
                    <dd>{copy.decision.facts.consentValue}</dd>
                  </div>
                </dl>
                <p className="ms-preview__note">{copy.decision.notSent}</p>
              </>
            ) : (
              <p className="ms-preview__text">
                <Clock className="inline h-4 w-4 align-[-2px]" aria-hidden />{' '}
                <strong>{copy.decision.notReachedLabel}</strong> {copy.decision.notReached}
              </p>
            )}
          </section>
        ) : null}
      </div>

      <div className="ms-preview__footer">
        <button type="button" className="ms-preview__nav" aria-disabled={stage === 1} onClick={previous}>
          <ChevronLeft className="ms-icon-directional h-4 w-4" aria-hidden />
          {copy.previous}
        </button>
        <button type="button" className="ms-preview__nav ms-preview__nav--primary" aria-disabled={stage === total} onClick={next}>
          {copy.next}
          <ChevronRight className="ms-icon-directional h-4 w-4" aria-hidden />
        </button>
        <button type="button" className="ms-preview__restart" onClick={restart}>
          <RotateCcw className="h-4 w-4" aria-hidden />
          {copy.restart}
        </button>
      </div>

      {/* Announces a stage change once, when the visitor makes it. The panel text is not repeated. */}
      <p className="sr-only" role="status" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}
