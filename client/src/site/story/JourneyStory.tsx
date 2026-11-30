import { useState } from 'react';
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

type StepId = 'trigger' | 'wait' | 'message' | 'exit';

const STEPS: Array<{
  id: StepId;
  label: string;
  example: string;
  purpose: string;
  behaviour: string[];
}> = [
  {
    id: 'trigger',
    label: 'Trigger',
    example: 'Example: an order-placed event',
    purpose: 'Decides which customers start the journey.',
    behaviour: [
      'The trigger is an event, an API call, a date attribute, or a segment.',
      'A customer who is already in the journey is not enrolled again. Re-entry is off unless the journey allows it.',
      'A segment trigger enrolls each matching customer once per scheduled run.',
    ],
  },
  {
    id: 'wait',
    label: 'Wait',
    example: 'Example: wait 60 minutes',
    purpose: 'Pauses the customer’s run before the next step.',
    behaviour: [
      'A fixed wait is at least one minute.',
      'A wait for an event ends when the event arrives, or when its timeout passes. Then the journey continues or exits, as configured.',
    ],
  },
  {
    id: 'message',
    label: 'Message',
    example: 'Example: an email from a template',
    purpose: 'Creates a message for the customer, from an approved template.',
    behaviour: [
      'Creating the message does not send it. The message is queued, and the send gate decides at dispatch.',
      'The step uses the business’s one active account for that channel. With none, or with more than one, the step fails instead of guessing.',
      'A customer in the holdout group has this step recorded as held out, and no message is created.',
    ],
  },
  {
    id: 'exit',
    label: 'Exit',
    example: 'Example: the run ends',
    purpose: 'Ends the customer’s run in this journey.',
    behaviour: ['The customer’s run ends here. A later trigger can start the journey again only if re-entry is allowed.'],
  },
];

export function JourneyStory(): JSX.Element {
  const [selected, setSelected] = useState<StepId>('trigger');
  const current = STEPS.find((step) => step.id === selected) ?? STEPS[0]!;

  return (
    <section id="journeys" aria-labelledby="journeys-heading" className="story-band story-band--navy">
      <SiteContainer>
        <div className="story-journey__intro">
          <Kicker tone="ink">Build the journey</Kicker>
          <h2 id="journeys-heading" className="story-heading story-heading--ink">
            A journey is a sequence of steps, each with one job.
          </h2>
          <p className="story-copy story-copy--ink">
            A journey has versions. A version has a trigger, its steps, and an optional holdout group. Select a step to see what it
            does.
          </p>
        </div>

        <div className="story-track-frame">
          <p className="story-label story-label--ink">Illustrative sequence · example data</p>
          <ol className="story-track" aria-label="Journey steps">
            {STEPS.map((step, index) => {
              const isSelected = step.id === selected;
              return (
                <li key={step.id} className="story-track__item">
                  <button
                    type="button"
                    className="story-node"
                    aria-pressed={isSelected}
                    onClick={() => setSelected(step.id)}
                  >
                    <span className="story-node__index" aria-hidden>
                      {index + 1}
                    </span>
                    <span className="story-node__label">{step.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>

          <p className="story-track-note">
            One illustrated path, read in order. Branches, waits for events and holdout groups are not shown in this sequence.
          </p>

          <div key={current.id} className="story-explain">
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
