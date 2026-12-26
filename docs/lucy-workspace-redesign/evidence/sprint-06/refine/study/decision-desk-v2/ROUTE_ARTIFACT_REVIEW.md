# Sprint 06 · Journey artifact composition · 2026-12-27

**Status:** Artifact Desk / Paper remains selected; final visual baseline is not approved. This is an isolated synthetic journey prototype. Sprint 07, production UI, PR merge and deployment remain paused.

## Creative problem and treatment

The five equal-width desktop journey nodes made the object look like a generic workflow diagram. The selected wait was a narrow highlighted column, even though the real work is a decision about that step. This pass gives steps 01–03 a compact vertical record sequence, steps 04–05 a larger decision and consequence area, and keeps Lucy's bounded question alongside it. The current 24-hour wait has the main cobalt selection; a separately labeled 48-hour possibility stays in a neutral row below. Home, live draft preview and review's optional route use the same desktop grammar. DOM order remains 01→05.

The desktop layout changes only above 1000 px. The previously verified mobile route remains pixel-identical at 320 px in Turkish (SHA-256 `1b7affe0bbd47713be7bce60973d40c1d306c8182a2f88d0498c1dc4e4b05624`). No journey timing, evidence claim, save behavior, approval, activation or linked email work changed.

## Visual comparison

| Stage | Before | After |
| --- | --- | --- |
| EN Home · 1440 × 900 | [before](captures/route-artifact/before-en-home-desktop.png) | [after](captures/route-artifact/after-en-home-desktop.png) |
| EN Edit · 1440 × 900 | [before](captures/route-artifact/before-en-edit-desktop.png) | [after](captures/route-artifact/after-en-edit-desktop.png) |
| EN Review · 1440 × 900 | [before](captures/route-artifact/before-en-review-desktop.png) | [after](captures/route-artifact/after-en-review-desktop.png) |

[Turkish Home](captures/route-artifact/after-tr-home-desktop.png) · [Turkish Edit](captures/route-artifact/after-tr-edit-desktop.png) · [Turkish Review](captures/route-artifact/after-tr-review-desktop.png) · [1001 px Turkish Edit](captures/route-artifact/after-tr-edit-1001.png) · [unchanged Turkish 320 px Home](captures/route-artifact/after-tr-home-narrow.png). The optional route falls below the first review viewport; [EN full-page review](captures/route-artifact/after-en-review-full.png) and [TR full-page review](captures/route-artifact/after-tr-review-full.png) show it.

## Verification

Source `journey.css` Git blob `6d70fc17d464d44d585bc567fa69650acceb8966`; HTML/JS and the email work source are unchanged. The 32-state EN/TR journey capture and 28-state cross-work walkthrough passed. Twelve automated axe samples reported no WCAG A/AA violations. Additional EN/TR Home, Edit and Review checks at 1001 and 1024 px found no horizontal overflow or missing selected step. Raw [metrics](captures/route-artifact/metrics.json) and [axe results](captures/route-artifact/axe-results.json) accompany the captures.

## Critical assessment

The selected step now carries enough visual weight to read as the artifact under discussion. The vertical record left and decision right better relate Lucy's question to a specific piece of work, while avoiding another photograph or decorative effect. The new layout uses more of the first desktop viewport: at 1440 × 900 the supporting records end at approximately 881 px. In the editor, both the editable radio choice and the corresponding draft map remain visible.

The 01–03 left column followed by 04–05 right column is understandable by numbering, but a first-time person may read the two columns as parallel branches. The route is still a reconstruction, not a tenant journey canvas. The typography and diagram semantics need independent comprehension and real screen-reader checks. Native 200% zoom and physical-device testing are open. This candidate improves the weak second artifact; it does not independently close the final Sprint 06 visual gate.
