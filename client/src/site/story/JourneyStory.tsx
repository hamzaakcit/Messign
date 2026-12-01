import { useState } from 'react';
import { useCatalog } from '../i18n/LocaleContext';
import { Kicker, SiteContainer } from '../ui';

/**
 * The journey: its versions, triggers and steps, shown as one illustrative sequence the visitor can inspect in any order.
 *
 * Question it answers: what does each step of a journey do, and what does it leave the customer with?
 * Default: the Trigger step is selected. Every example is labelled as illustrative. Selecting a step changes the text
 * below it; nothing navigates away and nothing is requested.
 *
 * Verified behaviour it illustrates (repository evidence):
 * - Triggers are an event, an API call, a date attribute, or a segment (server/src/engage/journeys/definition.ts).
 * - A profile already in a journey is not enrolled again; re-entry defaults to never (journeys/enroll.ts;
 *   journeys/definition.ts). A segment run enrolls each matching customer once per run (segments/runs.ts).
 * - Steps are wait (a delay of at least one minute, or a wait for an event with a timeout that continues or exits),
 *   branch (the first matching condition wins, otherwise the fallback), message (email or WhatsApp), and exit
 *   (definition.ts; journeys/engine.ts).
 * - A message step creates a queued message from the business's one active account for that channel; with none, or with
 *   more than one, the step fails rather than guessing (journeys/engine.ts, createStepMessage).
 * - A holdout customer's message step is recorded as held out and creates no message (journeys/engine.ts).
 * - Creating a message does not send it: the send gate runs at dispatch (messaging/dispatch.ts).
 */

const STEP_IDS = ['trigger', 'wait', 'message', 'exit'] as const;

type StepId = (typeof STEP_IDS)[number];

export function JourneyStory(): JSX.Element {
  const copy = useCatalog().engage.journeys;
  const [selected, setSelected] = useState<StepId>('trigger');
  const current = copy.steps[selected];

  return (
    <section id="journeys" aria-labelledby="journeys-heading" className="story-band story-band--navy">
      <SiteContainer>
        <div className="story-journey__intro">
          <Kicker tone="ink">{copy.kicker}</Kicker>
          <h2 id="journeys-heading" className="story-heading story-heading--ink">
            {copy.title}
          </h2>
          <p className="story-copy story-copy--ink">{copy.text}</p>
        </div>

        <div className="story-track-frame">
          <p className="story-label story-label--ink">{copy.label}</p>
          <ol className="story-track" aria-label={copy.stepsLabel}>
            {STEP_IDS.map((id, index) => {
              const isSelected = id === selected;
              return (
                <li key={id} className="story-track__item">
                  <button type="button" className="story-node" aria-pressed={isSelected} onClick={() => setSelected(id)}>
                    <span className="story-node__index" aria-hidden>
                      {index + 1}
                    </span>
                    <span className="story-node__label">{copy.steps[id].label}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          <p className="story-track-note">{copy.note}</p>

          <div key={selected} className="story-explain">
            <p className="story-explain__example">{current.example}</p>
            <h3 className="story-explain__title">{current.label}</h3>
            <p className="story-explain__purpose">{current.purpose}</p>
            <ul className="story-explain__list">
              {current.behaviour.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </div>
        </div>
      </SiteContainer>
    </section>
  );
}
