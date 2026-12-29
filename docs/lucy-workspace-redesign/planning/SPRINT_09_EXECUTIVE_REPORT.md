# Sprint 09 — owner review

**Adaptive Workspace Architecture · isolated design candidate · 2026-12-29**

Lucy now carries one synthetic project between two independent tasks: email copy (`EM-204`) and cart-journey timing (`JY-014`). Each opens a task-specific focused editor and returns to its conversation without silently changing the saved version. Switching away with unsaved changes asks to save, discard or stay. Refresh restores the active task, mode and working copy in this browser-only study.

The eight-mode contract is documented in `evidence/sprint-09/adaptive/SPRINT_09_WORKSPACE_ARCHITECTURE.md`. Only the conversation, email editing and journey-timing examples are interactive; image, video, campaign, intelligence and operational modes remain future contracts. No channel execution or backend is involved.

Browser checks passed 32 EN/TR layouts at 1440/768/390/320 px, 16 selected axe samples and two isolation/recovery flows. Native assistive technology, devices, real zoom, human comprehension, tenant persistence, multiple-window conflicts and real editor isolation remain open.

**Owner gate:** review the visual and transition design before Sprint 10. Production integration and PR merge are separate decisions.
