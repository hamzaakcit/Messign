# Sprint 06 · Artifact Desk workbench and review order

**Status:** Artifact Desk / Paper remains the selected direction. This is an isolated `craft=spread` prototype refinement, not the approved final visual baseline. Sprint 07, production implementation, PR merge and deployment remain paused.

## Product and visual correction

The first Working Folio editing view repeated Lucy's proposed sentence in both the editor and right-hand note, while the live email sat below the note. The edit now places the selected field beside the live email. Lucy's evidence and uncertainty follow the artifact; the duplicate proposal is removed from the desktop right-hand note. The editor still contains the original line, exact proposed line, editable textarea, Use, Save, and Keep controls. Typing or using the suggestion updates the visible email but does not save it. Back to Lucy still opens the explicit unsaved-exit decision.

The first review view led with the journey diagram. Review now leads with the v1-to-v2 wording comparison and the unchanged audience/channel statement. The journey reference and its source inspection follow, before the disabled external-action controls. Approve, Schedule, and Send each carry a distinct local reason; none becomes enabled. This is a clearer explanation of a simulated design state, not an authorization implementation.

## Source-matched evidence

- Source Git blobs: `app.js` `5b1c5738e38e03e98709666bd8639d2150824069`; `style.css` `5109d5b41b70150dffd02a2d042676185f6d745a`; capture script `a2f9b45ab58720acdc5a55751fb1ca25ab18150f`.
- Fresh original EN/TR edit and review frames at 1440 × 900, 390 × 844, and 320 × 844 are in `captures/workbench/`. The wider capture run also includes 768 × 900 and 720 × 450 reflow equivalence; raw measurements and axe results are retained alongside the selected frames.
- All 24 EN/TR Home/Edit/Review responsive states passed the capture assertions. Edit preview matched the textarea after Use. Desktop preview and selected line appeared in the first viewport. Review comparison preceded the journey in measured screen order. The three disabled controls had different adjacent reasons. No horizontal overflow was measured.
- Axe-core reported no automated WCAG 2.0/2.1 A/AA violations in EN/TR Home, Edit, and Review at 1440 and 320. This is not a screen-reader or physical-device result.

## Critical assessment and next gate

The edit now behaves like work on a real artifact rather than a detached form beside a second copy of Lucy's answer. Review makes the actual change legible before process controls. At 320 px, the comparison stacks and remains readable, though it creates a long page. The layout still uses a fictional email and generated campaign plate; no publication rights or real tenant capture are established. The photograph-hidden Paper view remains restrained, and a second work type has not yet demonstrated that this visual language scales beyond an email. Native 200% browser zoom, screen reader, physical devices, cross-browser behavior, and participant comprehension are still open.

**Decision:** Keep as a working candidate. Do not request final visual baseline approval yet. The next meaningful Sprint 06 proof should show a different Messign work object using the same decision and artifact grammar, then compare the complete EN/TR flow under the remaining accessibility and comprehension gates.
