# Sprint 06 — Artifact Desk / Paper baseline candidate

**Decision status:** Artifact Desk / Paper is the selected direction. The final visual baseline awaits owner approval. This is isolated prototype work; Sprint 07, production UI, merge and deployment remain paused.

## What the candidate communicates

Home resumes a specific unfinished email and puts the current artifact beside Lucy's bounded observation and exact proposal. The person decides whether to edit; a proposed sentence never silently changes or saves the draft. The editor holds the selected line, a live email preview and unsaved-work protection. Saving creates a separate simulated draft version. Review compares the immediately prior and current versions, offers a correction route, and keeps approval, scheduling and sending separately blocked. Email, Journey and the synthetic Customer record are directly reachable in both languages, including on a narrow phone.

The source facts are limited to an isolated test customer, consent, an active journey fixture and sandbox message records. Still Objects and its email are invented. Lucy has no catalog or inventory access in this study. The prototype demonstrates a design decision, not tenant data integration, operational permissions or production persistence.

## This closing pass

- A blank or whitespace-only edit no longer creates a misleading saved version. The reason is visible and localized; a valid edit restores Save without changing the prior version.
- At 768 px, editing aligns the working field and email preview in a contiguous two-column surface. Review uses a full-width comparison with on-demand artifact preview instead of two cramped columns.
- The mobile Review marks changed words and keeps the full email accessible by keyboard in a disclosure. At 390/320 px it reduces default page height by roughly 400 px without hiding the version change or revision action.

## Verification and visual evidence

`capture-spread.cjs` captured 36 EN/TR Home, Edit and Review states at 1440 × 900, 1280 × 800, 768 × 1024, 768 × 900, 390 × 844 and 320 × 844. `review-focus.cjs` passed 12 review checks at 1440, 1001, 1000, 768, 390 and 320 px in both languages, with keyboard disclosure, no horizontal overflow, invalid-edit recovery and axe checks. Six Email revision loops, six Journey revision loops, 28 unsaved-navigation paths, 24 mobile navigation layouts, 32 cross-work states and 18 reflow/accessibility-tree checks passed after the source change.

Representative source-matched captures are in `captures/spread/` and `captures/review-focus/`, with all layout measurements in their JSON files. The scripts reproduce the complete local matrix; selected EN/TR desktop, tablet and narrow frames are checked into the PR to keep the visual gate reviewable. Previous iterations and comparison history remain in their own evidence folders.

## Critical visual assessment

The strongest screen is Home: the artifact, Lucy's stated uncertainty and next action occupy one authored work surface. The corrected tablet editor and Review no longer rely on empty space or cramped typography. Review is readable at 320 px, but the blocked actions follow the first viewport. This is appropriate to their unavailable state, yet the vertical length is still substantial. The synthetic Still Objects imagery makes a coherent study and cannot establish how diverse real tenant assets will behave. The Paper language is distinctive through typography, record identity, selected content and cobalt action, but recognition without the wordmark is a hypothesis rather than measured user evidence.

Physical-device touch and keyboard behavior, native screen-reader announcements, real 200% browser zoom, independent first-time comprehension and representative tenant creative content were not verified. Headless viewport and axe checks are supporting evidence, not substitutes. No production persistence, provider call or external action was tested.

## Owner gate

Review the EN/TR Home, Editor and Review captures as one system. Either approve Artifact Desk / Paper as Sprint 06's **visual direction baseline**, with the stated prototype limits carried into Sprint 07 and later technical gates, or identify a specific visual or comprehension defect to refine. Approval of this baseline would authorize Sprint 07 Lucy Home design only; it would not authorize production integration, merge or launch.
