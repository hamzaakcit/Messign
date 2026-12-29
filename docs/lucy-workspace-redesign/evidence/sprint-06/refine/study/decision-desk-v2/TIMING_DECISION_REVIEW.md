# Sprint 06 — timing decision truth and composition

**Status:** Artifact Desk / Paper remains selected; final visual baseline is not approved. Isolated prototype only. Sprint 07, production UI, PR merge, and deployment remain paused.

## Problem

The journey Home labeled an unmade timing choice as a draft v2 and showed the active 24-hour wait under that draft label. A returning user could infer that a new version had already been created. The desktop Lucy side also left a large blank field where the active versus possible timing difference should have been legible.

## Revision

- Before a choice, Home labels the five-step map **Active v1 · reference** and the work item **V2 idea · not saved**. Its primary action resumes the timing decision, not a nonexistent saved version.
- On Edit, the 24-hour option starts unchanged with Save disabled. Selecting 48 hours marks the heading and preview as an **unsaved local choice**; returning to 24 hours restores the unchanged label. Leaving with 48 hours selected still asks whether to discard it.
- After Save, Home and Review identify **saved draft v2**, while the active v1 remains 24 hours. Approval and activation remain distinct disabled controls with reasons. The saved Home no longer repeats a speculative “draft is possible” sentence.
- On desktop, a restrained two-line time ruler compares the second wait at 24 and 48 hours. It conveys duration only, with no performance or delivery claim. Mobile keeps the concise Lucy explanation and action instead of adding another graphic.

## Evidence

Fresh EN/TR Home, Edit, Review and saved-Home captures at 1440, 768, 390 and 320 px were inspected; ten representative images and raw metrics are archived in `captures/timing-truth/`. The 1440 × 900 supporting records end at 882 px before Save and 845 px after Save. At 320 × 844 the selected wait, Lucy question and primary action remain in the first view in both languages. Thirty-two journey states, 60 route-comparison layouts, eight keyboard/state/accessibility-tree journeys, 28 cross-work states, 18 reflow/AX checks, and 12 automated journey axe samples passed. The tests cover the prototype, not actual tenant persistence or external execution.

## Remaining quality gates

The Home map and time ruler are still built on synthetic records; representative sanitized tenant creative content is unavailable. We have not observed first-time users reading the active/reference versus proposed/draft relationship, nor tested a physical device, native screen reader, or provider path. The mobile source record sits below the first viewport, though the selected wait and Lucy decision remain visible. Founder final visual approval remains open.
