# Sprint 06 — review and revision continuity

**Status:** Artifact Desk / Paper remains selected. This is an isolated EN/TR prototype refinement, not final visual baseline approval. Sprint 07, production UI, merge and deployment remain paused.

## Product correction

Email Review previously labeled its back link “Back to Lucy” while opening the editor. Both review screens offered a version comparison but no explicit route to revise the saved draft. The customer could inspect a proposed version yet had no visible correction path.

Email and Journey Review now lead Back to Lucy to the corresponding Home and place **Revise draft line** or **Revise draft timing** beside the comparison context. Opening the editor starts with the latest saved content, not a fabricated fresh choice. Save is disabled until the person changes it. A changed save creates another simulated immutable version (v3, v4, …); Review compares it with the immediately preceding version. Home resumes the latest saved version. Restoring the original email sentence or the 24-hour journey wait creates a new revision rather than silently overwriting the earlier proposal. Approval, scheduling, sending and journey activation remain disabled with separate reasons.

The history arrays exist only in `sessionStorage` for the isolated study. They demonstrate version relationships in this browser session; they are **not** a tenant-safe persistence design, cross-session recovery or a production editor contract. An unsaved edit is still lost on refresh. Review shows the latest two versions, not a full history or version restoration UI. Journey v3 may return to the active v1's 24-hour timing; that records a revised draft, not an activation.

## Evidence

- EN/TR at 1440, 390 and 320 px: six Email loops and six Journey loops through v2 → v3 → v4. Email revisions and Journey timing reversions preserve prior content in their local history arrays. The Review link works by keyboard; Back to Lucy reaches Home; revised Home resumes the latest draft. A warning protects both revised editors' unsaved work when leaving via the back link; Stay retains the change.
- Eight revised-review axe checks at desktop and 320 px (both work types and languages) found no automated WCAG A/AA violations. No horizontal overflow was observed in the revised Journey review. The existing 24 Email and 32 Journey capture checks, 32 cross-work states, 28 unsaved-navigation paths, 24 mobile navigation layouts and 18 reflow/accessibility-tree checks passed.
- Source-matched screenshots and raw results are in `captures/review-continuity/`. The initial v2 Review, subsequent v3 editing and comparison, and original-wording or timing restoration are represented in EN/TR.

## Critical assessment

The comparison now supports a real human decision: return to Lucy or correct the saved draft without an invisible overwrite. The latest version is distinct from the active journey configuration and no external action is implied. The review is still text-heavy on 320 px, and the synthetic Still Objects artifact does not establish Messign recognition or first-time comprehension. Physical devices, native screen readers, native browser zoom, representative tenant creative material, production persistence, permissions and provider gates remain unverified. These are open before final Sprint 06 visual baseline approval.
