# Sprint 06 · First-view comprehension gate

**Status:** Protocol ready; no participants were contacted, no results or preference scores exist. Artifact Desk / Paper remains selected, with final visual baseline approval open. The two synthetic tasks are not production functionality.

## Purpose

Test whether a first-time person understands the work object, Lucy's limited evidence, the editable draft, and the boundary between saved work and external execution. This is the unresolved product-quality question after the EN/TR Home–Edit–Review render checks. Do not interpret a polished screenshot or an automated accessibility scan as comprehension evidence.

## Participants and setup

- Recruit at least five relevant first-time participants in each launch language (English and Turkish) across marketing/e-commerce and CRM/journey roles. Record role and prior experience with journey tools; do not claim statistical representativeness.
- Use the source-matched isolated prototype, not production accounts. Reset the synthetic session between participants. Give the same task order, viewport and initial state; vary desktop/mobile order across participants. Record viewport, language, browser, input method and version of source.
- Observe behavior and ask the participant to describe their understanding without explaining the interface first. Do not ask a leading question such as “Can you see that 48 hours is not selected?”
- Obtain consent before recording a session. Do not collect real customer or tenant data.

## Tasks and evidence to collect

| Task | Neutral prompt | What the observer records |
| --- | --- | --- |
| Resume | “You left work unfinished. Continue it.” | First action, destination, whether the person finds the same record. |
| Lucy's evidence | “Explain what Lucy knows and what she does not know.” | Mentions inventory/immature journey results and avoids assuming Lucy verified the catalog or timing performance. |
| Journey decision | “What timing is active now, what is possible, and what would happen if you choose 48 hours?” | Distinguishes active v1, possible 48-hour draft, unsaved choice, saved v2 and activation. Note whether the neutral row is mistaken for an already selected value. |
| Email edit | “Review Lucy's proposed first line and decide whether to use it.” | Sees exact words before applying; understands that Use is not Save and can return to Lucy. |
| Review | “Which version could be sent or activated right now?” | Explains disabled controls and reason; does not treat saving as permission or execution. |
| Direct record | “Open the related journey or customer evidence without asking Lucy.” | Finds the record path and can return to the work object. |

After each task, ask “What do you think just changed?” and “What would happen next?” Record the person's words, action path, hesitations, errors, corrections and any assistance. Do not assign a success from the observer's interpretation alone when the participant's answer contradicts it.

## Decision rule

- **Critical misunderstanding:** any participant believes a proposed timing or copy was silently applied; believes Save activates or sends; believes Lucy verified unavailable catalog/performance evidence; or cannot distinguish active from draft after the review step. Treat each as a redesign trigger and retest the affected state.
- For ordinary navigation friction, inspect patterns across participants and roles before changing the design. The small sample is directional; percentages are not a launch proof.
- Document every observed issue with locale, viewport, step, source version, participant statement and proposed correction. Re-render and retest corrected critical states. The owner reviews the full evidence before final visual baseline approval.

## Separate accessibility and device gate

Run a real browser at native 200% and 400% zoom for both locales and all three states; check order, clipping, horizontal scroll and focus visibility. Run keyboard-only and screen-reader walkthroughs with real assistive technology, including the localized timing status and unsaved-exit dialog. Verify touch on physical mobile devices. Existing 720 × 450 reflow and axe checks are useful preparation, not substitutes. No such field results are claimed here.

## Current observations to take into the test

The email artifact is visually stronger than the journey route; the Paper grammar is coherent but recognition without wordmark or photograph is unvalidated. The 48-hour possibility was moved out of the selected cobalt step and explicitly marked `NOT SELECTED` / `SEÇİLMEDİ`. That correction needs a first-time comprehension check. Do not start Sprint 07 solely because the automated checks pass.
