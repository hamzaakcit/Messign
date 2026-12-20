# Sprint 01 executive report

**Date:** 2026-12-20
**Status:** Accepted on 2026-12-20 as a research baseline, with documented evidence limitations. This acceptance does not validate competitor behavior behind inaccessible logins, complete a Messign user study, or approve a final design.
**Authorization:** Research only. No implementation, branch change, paid provider call, send, publish, or deploy.

Detail: [SPRINT_01_RESEARCH_REPORT.md](./SPRINT_01_RESEARCH_REPORT.md)
Comparisons: [SPRINT_01_COMPARISON_MATRIX.md](./SPRINT_01_COMPARISON_MATRIX.md)
Application: [SPRINT_01_MESSIGN_APPLICATION.md](./SPRINT_01_MESSIGN_APPLICATION.md)
Sources: [SPRINT_01_SOURCE_REGISTER.md](./SPRINT_01_SOURCE_REGISTER.md)
Evidence: [../evidence/sprint-01/README.md](../evidence/sprint-01/README.md)

## 1. Executive findings

Products that help a person finish work keep the result as an editable object, show the state of that object, and keep an external action separate from a draft.

For Lucy, the research supports five principles, still subject to owner review and later user tests:

- A draft must survive leaving the conversation.
- Brand, audience, and channel must be visible and correctable.
- Layout work needs a real editor, with a way back to the conversation.
- Unfinished, running, failed, and waiting-for-review work must be distinguishable.
- Lucy may prepare. Send, publish, and activate stay explicit, permissioned actions.

No final layout, type, or color is proposed.

## 2. Evidence coverage and limits

Official documentation was read for ChatGPT, Claude, Gemini, Canva, Figma, Adobe, Runway, Linear, Notion, Klaviyo, Customer.io, Insider, and Bird.

Direct captures are public help pages, three marketing homepages, and one signed-out Gemini screen. See [../evidence/sprint-01/](../evidence/sprint-01/).

Not observed: logged-in workspaces, competitor mobile apps, refresh behavior, and live clarification. ChatGPT, Claude, Canva, Adobe, and Runway browsers were blocked by bot checks. Braze official docs returned 403, and a guessed approvals URL returned 404. Braze claims in secondary articles are not treated as verified.

No Messign user research was conducted. No paid generation was run.

## 3. Strongest patterns and trade-offs

- **Artifact beside the chat.** Useful for drafts. Weak if the artifact cannot be edited directly. ChatGPT’s current documented path is writing blocks; canvas is legacy on current models.
- **Selection-scoped edit.** Useful for changing one part. Requires the user to see what is selected.
- **Preview before costly generation.** Useful for Reels. Adds a step.
- **Draft, manual review, live.** Useful for sends. Slower than automatic send.
- **AI builds structure; the person fills content and launches.** Useful for journeys. The canvas remains necessary.
- **Direct operational records.** Useful for professionals. Must stay reachable without turning home into a full dashboard.

## 4. Patterns to reject

- Treating regeneration as an image or video editor.
- Letting Lucy send, publish, or choose a channel autonomously in the first experience.
- Forcing customer, journey, or template work to happen only in chat.
- Copying a competitor home, canvas, or journey builder.
- Using unread Braze documentation as a design requirement.
- Treating all 55 P1 capabilities as equal near-term design work.

## 5. Lucy Home, Composer, and Adaptive Workspace

Home should help a returning user resume work and start a new task. The exact balance is a user-research question. The current tenant home is a customer hub, which is operational and is not a Lucy home.

The composer should accept text and, where already intended, files and voice. Context in use should be inspectable. Clarification should be tested, not assumed.

The workspace should open the right editor for the artifact and keep the conversation recoverable. The current Email Studio handoff is not a safe model to copy.

## 6. Creative editing and continuity

Email is the nearest creative workflow because a studio and versions already exist, with known handoff defects. Image editing and timeline editing are missing and should stay labeled future. A Reel can be researched as a previewable package before a timeline editor exists.

Continuity depends on persistence that Messign does not yet have for Lucy conversations, projects, or parallel tasks.

## 7. Engagement, social, and permissions

Journey inspection can start from the verified journey open path. Campaign send, live providers, and approval clicks remain unverified or unclicked. Inbox and comment management are missing. Instagram publish must not be described as approval-safe.

The research supports a visible review step, a reason when an action is blocked, and a stop or pause control before any autonomy.

## 8. Capability map

| Area | Current evidence | Research implication |
|---|---|---|
| Tenant isolation, login, consent, sending settings, customer trail | Verified within audit limits | Preserve. Lucy must use the same boundaries. |
| Email Studio list and empty state | Verified, limited | Nearest editor handoff to design later. |
| Journey open | Verified for a fixture | Inspect path exists. Activation unverified. |
| Lucy persistence, projects, parallel tasks | Missing | Blocks an honest home and resume prototype. |
| Brand Hub and brand memory | Partial or proposed; tenant Brand Hub missing | Context visibility cannot be real until brand facts are tenant-reachable. |
| Image editor, video editor, inbox | Missing | Do not design them as if they exist. |
| Send gate | Implemented-unverified; push and legacy email exceptions | Review UI must not hide these gaps. |

## 9. Highest-priority user-research questions

1. On return, what does a tenant look for first?
2. Which context must be visible before a draft is trusted?
3. When should Lucy ask, and when should it draft?
4. Can a user move from a Lucy draft into an editor and back without losing work?
5. Can a user tell draft, waiting for review, scheduled, and sent apart?
6. Which records must be openable without chat?

## 10. Proposed Sprint 02 scope

Sprint 02 should not start until the owner accepts this research.

Proposed scope, if accepted: product architecture and feature mapping for Lucy Home, Composer, and Adaptive Workspace, using this research and the existing registry. Label any prototype. Do not implement production UI. Do not choose a final visual direction. Do not expand into inbox, image editor, or timeline editor as if those products exist.

## 11. Decisions requiring owner input

1. Accept, revise, or reject this Sprint 01 research package.
2. Confirm whether Sprint 02 may begin, and whether its scope is the proposal in section 10.
3. OD-026 retirement versus gating remains deferred. No new decision is requested beyond keeping Lucy off the legacy marketing email send path.
4. Whether a later session should use an authorized Braze account or official docs access to close the Braze gap. This sprint did not create an account.

## 12. Change declaration and document index

Changed or created, documentation only:

- `OWNER_DECISIONS.md` — founder approvals dated 2026-12-20; delegated history preserved
- `MASTER_SPEC.md`, `MASTER_ROADMAP.md`, `PROGRESS.md`, `ACCEPTANCE_CRITERIA.md`, `UX_RESEARCH.md`, `PRODUCT_INVENTORY.md`, `VISUAL_REVIEW_LOG.md`
- `planning/SPRINT_00F_FOUNDER_PACKAGE.md` — status note only
- `planning/SPRINT_01_RESEARCH_PLAN.md` — status
- `planning/SPRINT_01_RESEARCH_REPORT.md`
- `planning/SPRINT_01_COMPARISON_MATRIX.md`
- `planning/SPRINT_01_MESSIGN_APPLICATION.md`
- `planning/SPRINT_01_SOURCE_REGISTER.md`
- `planning/SPRINT_01_EXECUTIVE_REPORT.md`
- `evidence/sprint-01/` — public captures and README

Unchanged: application code, schemas, routes, public website, branch `feat/email-studio-persist-send`. No commit, push, or deploy.
