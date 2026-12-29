# Sprint 09 — Adaptive Workspace Architecture

**Status:** Isolated design candidate, 2026-12-29. Artifact Desk / Paper is the selected visual baseline. No authenticated route, backend, database schema, provider, or public website was changed.

## Principle

One task identity follows the user between Lucy's conversation and the right working surface. Mode is a view of a task, not a separate copy of its content. The artifact and saved version remain the source of truth. An editor can have an unsaved working copy without changing that version. Opening another task never reuses the first editor's buffer.

## Mode contract

| Mode | Entry from | Working surface | Exit / state | This prototype |
|---|---|---|---|---|
| Conversation | Lucy Home, project, or Back to Lucy | Thread and current artifact together | Saved artifact remains beside thread | Illustrated with email and journey |
| Creative Canvas | Image task or artifact | Composition and selection tools | Save image version before leaving | Contract only; editor missing |
| Content Editor | Email or social draft | Full-width editable artifact, Lucy note alongside where usable | Save version, discard, or stay | Email first-line edit simulated locally |
| Video Workspace | Reel task or saved package | Preview, cover, timeline when available | Separate render job and versions | Contract only; timeline editor missing |
| Campaign Workspace | Campaign draft | Audience, content, readiness and approval | Draft, approval and send separate | Contract only; no execution |
| Automation Builder | Journey draft | Trigger, wait, branch and exit | Save journey version; activation separate | Wait value simulated locally |
| Intelligence Workspace | Campaign or journey record | Source metrics, window and limits | Read-only source record and optional note | Contract only; provider metrics unverified |
| Operational Management | Customer, inbox, library or connection record | Direct professional record access | Return to originating task | Contract only; missing inbox not shown as live |

The prototype supports two representative mode changes: `EM-204` conversation → email editor → conversation, and `JY-014` conversation → timing editor → conversation. The other six mode contracts do not imply an operational feature.

## Identity and state

- Project `P-04` owns two synthetic work items. Each task retains its own `taskId`, `threadId`, `artifactId`, saved version, working copy and last mode. The UI shows record IDs; the actual prototype stores one browser-local object.
- A save creates the next local version of that task. A change to the working copy is labeled unsaved and does not alter the previously saved value.
- A task switch or Back to Lucy from a dirty editor opens a focused decision: Save version, Discard changes, or Stay. Invalid data cannot be saved through the dialog. Other task data is not mutated.
- Refresh restores the current task, focused mode and local working copy. This is a browser-only demonstration; production needs tenant-safe server persistence, recovery semantics and audit.
- The project task switcher is visible without chat. It is not a replacement for independent Customers, Journeys, Campaigns and other operational destinations. Those labels are inert in this isolated study.

## Layout rules

At wide widths, focused editing gives the artifact most of the canvas and places a compact Lucy note beside it. At narrow widths the note and artifact stack in source order, with the editor taking full width. A task-specific Edit/Adjust action appears near the task identity and again on its artifact, avoiding a hidden mode switch. There is no automatic mode change while typing or saving. A mode entry never sends, publishes, approves or activates.

## Production dependency boundary

Track B must provide stable tenant-scoped project, thread, task, artifact and version identities, editor-instance isolation, operation-specific permissions, recoverable writes and conflict handling. Email Studio's module singleton and sessionStorage handoff cannot be reused as production workspace state. Later Sprint 10 must prove editor reuse or isolation with real components; this prototype does not claim that Unlayer or a video editor is embedded. Existing operational routes remain available for rollback.

## Evidence and open questions

`qa.cjs` passed 32 EN/TR task/mode layouts across 1440, 768, 390 and 320 px, 16 selected axe WCAG samples and two complete isolation/recovery flows. The flows include invalid timing, modal focus containment, save, discard, stay and refresh. Source-matched captures are under `captures/`.

Native screen reader, hardware keyboard, real browser zoom, physical devices, first-time comprehension, multiple simultaneous windows, server concurrency, editor handoff and varied tenant content remain untested. The prototype's two fixtures cannot prove the eight-mode system will scale. The focused mobile editor requires scrolling for Save and preview; testing with real content is a later quality gate.
