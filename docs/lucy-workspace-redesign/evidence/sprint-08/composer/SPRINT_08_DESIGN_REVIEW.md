# Sprint 08 design review — Intelligent Composer & Conversation

**Status:** Design candidate for founder visual review, 2026-12-29. Sprint 07 Artifact Desk / Paper is the inherited visual baseline. This prototype is isolated and does not replace any authenticated route.

## Product decision

A task has one visible brief, one relevant context row, a conversation that clarifies uncertainty, and the current artifact beside it. The default composer has a text field and one Continue action. Optional voice and attachment affordances are disclosed as unavailable rather than presented as functional. Brand, audience and channel can be inspected and corrected. A context unsupported by this fixed study stops before creating a draft.

Lucy asks whether the Sunday offer covers one bouquet or the winter collection, and offers an option that avoids the offer claim. The reference image cannot establish catalog or offer rules. The answer changes the copy only after a simulated local save. This is an authored fixture, not an AI response.

| State | User can tell | Persistence in this study |
|---|---|---|
| Start | No draft exists; the brief is editable | Unsent text survives local rerender in this tab |
| Clarify | Exactly one unresolved business fact, three answers | Brief and context in browser storage |
| Working | Simulated progress; no new draft yet | Previous saved version remains |
| Draft / Resume | Which version is saved and what it says | Browser-local record survives refresh |
| Error | New version was not saved; retry or change answer | Previous saved version remains intact |

## Visual review

- The Paper desk uses a restrained serif task heading, cobalt interaction markers and a single email artifact. It carries Sprint 07's identity into the composer rather than adding a chat-only landing page.
- On desktop, conversation and current work share a ruled frame. On mobile, they stack in reading order; clarification actions stay within the 844 px initial viewport at 320 and 390 px.
- The artwork is the existing fictional Still Objects fixture. It helps evaluate composition but cannot establish quality with real tenant campaigns or different media.
- The header's other operational destinations are labels in this isolated study. Their independent routes remain a product requirement, not functionality demonstrated here.

## Verification

`qa.cjs` passed 36 layouts (EN/TR × six states × 1440, 390 and 320 px), with no horizontal overflow. It checked the default action and clarification controls within first view, saved versus unsaved draft visibility, 16 selected axe WCAG 2.0/2.1 AA samples, and full EN/TR interaction loops. The loops cover empty and unrelated brief rejection, context mismatch, progressive disclosure, refresh recovery, an edited answer that retains the earlier version, a failed save, retry, and absence of execution controls. Raw measurements: `captures/results.json`.

## Critique and open gates

The mobile clarification remains compact and the working sequence is illustrative. A fixed fixture cannot prove Lucy's ability to classify arbitrary requests, ask the right question or maintain context across many tasks. The desktop frame has more blank room after the first task; visual quality should be retested with longer conversation and additional artifact types. Voice and attachment handling, editor handoff, real provider behavior, tenant content, physical-device keyboard, native screen reader, actual 200% browser zoom, and participant comprehension have not been verified.

Production requires tenant-safe conversation/project/task/artifact/version records, operation-specific permissions, durable retry semantics, data retention, audit and connection/consent guards. A browser store is not a substitute. No external execution action belongs in this Sprint 08 design gate. Existing Lucy routes remain until later integration and rollback approval.

**Owner decision requested:** accept this as a design baseline for Sprint 08, or name visual/interaction refinements. Do not infer production approval, Sprint 09 authorization or PR merge from the automated checks.

The `error-with-prior-en-390.jpg` and `error-with-prior-tr-390.jpg` captures come from the completed revision flow rather than the stateless error preview. They visibly show the failed new version beside the retained saved version 2. The stateless error preview remains in the source for state inspection.
