# Sprint 06 — saved-draft review comprehension

**Status:** Isolated Artifact Desk / Paper prototype. This is not final visual baseline approval. Sprint 07 and production integration remain paused.

## Change

Email Review now marks only the changed words in the adjacent prior/current saved lines. The full email stays immediately available: visible as the artifact on desktop, and in a native, keyboard-operable disclosure on mobile. The mobile reading order is version comparison → unchanged context and revision → unchanged journey disclosure → full email disclosure → separate blocked approval, scheduling and sending controls. The Review does not modify a draft or imply that a send occurred.

The underlying version history still uses browser-session synthetic state. This is not tenant persistence or a production approval implementation.

## Evidence

- `review-focus.cjs`: EN/TR at 1440, 1001, 1000, 768, 390 and 320 px. Twelve comparison, layout, keyboard disclosure and axe WCAG A/AA checks passed, with no horizontal overflow. The 1000/1001 pair covers the desktop/tablet breakpoint.
- On the revised English example, the highlighted words are “here” and “ready”; the surrounding sentence remains readable. For a wholly rewritten Turkish sentence, the whole changed sentence is marked. The latest saved wording appears inside the expanded email.
- Collapsing the full email saves 403–420 px of mobile page height across the four 390/320 checks. The disclosure opens and closes with Enter. At 768 px, the comparison takes the full reading width and the full email is disclosed on demand. Desktop retains the full artifact without a hidden summary.
- A blank or whitespace-only edited line cannot create a version. The editor marks the field invalid and gives a localized, visible reason; entering meaningful text re-enables Save. The prior saved history remains untouched. The blank editor passed four additional axe samples.
- The earlier six EN/TR revision loops and 24 state captures still passed. Fresh frames and raw measurements are in `captures/review-focus/`; the version-loop regression frames are in `captures/review-continuity/`.

## Open quality limits

The 320 px comparison still occupies substantial vertical space, and blocked controls sit below the first viewport. The synthetic photograph and copy do not prove first-time comprehension with representative Messign content. Automated axe and headless keyboard checks do not replace native screen-reader, physical-device and browser-zoom review. The current session-only history loses unsaved changes on refresh. Approval, schedule and send remain intentionally unavailable in the prototype. Final owner visual baseline approval is still open.
