# Mobile selected-artifact composition · internal review

**2026-12-24 · Source `bc9cafefcbcd5b6af7608bc822196ddbe53b87cd` · Sprint 06 working study.** Artifact Desk + Paper remain selected. This prototype is not a final visual baseline.

The [source-matched capture run](https://github.com/hamzaakcit/Messign/actions/runs/51594727762) passed. Its 56 EN/TR captures include 1440 × 900, 390 × 844, 320 × 844, plain states and simulated customer/journey source inspection. Representative originals are in [captures/mobile-focus/](./captures/mobile-focus/). The repository is private and the full Actions artifact is temporary.

## What changed

At 390 and 320, a single focused paper surface places the email heading, thumbnail, current selected line, Lucy's stated evidence limit, exact suggested line and Review action together. The full editable HTML email preview follows in the scroll, then the supporting source cards. The selected copy and exact suggestion are visible before any action; Review opens the editor and does not silently change the draft. The photo is a fictional generated campaign plate. The photograph/wordmark-hidden view keeps the selected text and decision intact.

The desktop Dossier composition remains the earlier aligned arrangement. The source inspector, editor and review paths were retained. No real Lucy inference, persistence, approval or external execution was added.

## Evidence and critique

The capture explicitly checked that current and proposed lines fit inside the first 844 px viewport at 390 and 320 in both languages. It passed with no measured horizontal overflow. On the 320 English frame the Review action is near the lower edge, while Turkish has slightly more room. The captured mobile home now shows the selected artifact instead of only the top of the full email. The desktop editor still shows editable field and actions in its first 900 px.

The focused surface is still text dense at 320, with several small labels and evidence lines. The full email repeats the selected line below it; that is a deliberate detail-to-full-document sequence, but it needs independent comprehension testing. The large task heading still uses significant first-screen space. After a simulated save and return, Lucy's home note has not been designed as a durable resolved state. The reference art is synthetic, and publication rights must be established. Native 200% zoom, physical touch/keyboard, screen reader and participant checks remain open.

**Decision:** This is a stronger mobile concept than the prior reflow but not a final visual baseline. Next pass should simplify the task introduction and resolve the post-save home state while keeping current/suggested wording legible and the full draft reachable. Then test the actual interaction and accessibility on devices before owner final-baseline review. Sprint 07, production UI, PR merge and deployment remain paused.
