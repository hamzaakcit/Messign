# Sprint 01 comparison matrix

**Date:** 2026-12-20
**Sources:** [SPRINT_01_SOURCE_REGISTER.md](./SPRINT_01_SOURCE_REGISTER.md)

Each comparison states differences, trade-offs for a Messign user, evidence gaps, and one later design question. No layout is selected.

## 1. Lucy Home and returning-user experience

| Product | What the evidence shows | Difference |
|---|---|---|
| Gemini, signed out | Composer first. Sign-in required to save activity. No recent work. | Arrival is a start action, not a resume surface. |
| ChatGPT | Projects are the documented place for continuing work. Home itself was not observed. | Continuity is a container, not proven as the first screen. |
| Claude | Projects hold history and knowledge. Beta projects report done versus waiting. | Returning work is organized by project, with a newer parallel-thread model still rolling out. |
| Linear | Inbox and My issues separate attention from the full workspace. | Returning means “what needs me,” not “what can I create.” |
| Messign tenant | Lands on customers. Lucy is not a persistent home. | The current home is an operational list. |

**Trade-off.** A composer-first home helps a new task and hides unfinished work. An attention list helps resume and can bury creation. A customer list helps operations and does not start a creative task.

**Gap.** Signed-in homes were not observed. Messign users have not been asked what they need on return.

**Later question.** On return, should Lucy home lead with unfinished projects, items waiting for approval, or the composer?

## 2. Composer, context, and clarification

| Product | Documented or observed input | Context handling |
|---|---|---|
| Gemini signed-out | Text, attach, voice, @ for connectors and skills, Chat versus Task | Context tools are named in the composer. Signed-in behavior unverified. |
| ChatGPT | Files, writing-block selection, voice documented | Project instructions apply inside a project. |
| Claude | Files in chat or project; voice transcript saved | Project knowledge and instructions. |
| Figma | Prompt plus selected layer and attached files | Selection scopes the edit. Seat controls whether edits are allowed. |
| Insider Journey Agent | Natural language inside a draft journey | Canvas selection scopes the edit. Disabled channels are named. |

**Trade-off.** Hidden context is faster and easier to get wrong. Visible context slows the first prompt and makes brand, audience, and channel inspectable.

**Gap.** Clarification-versus-proceed behavior was not observed live.

**Later question.** Which context must be visible on the composer before Lucy drafts: brand, channel, audience, or connected account?

## 3. Chat-to-editor or artifact handoff

| Product | Handoff |
|---|---|
| Claude | Artifact opens beside the chat when the result is worth editing and reusing. |
| ChatGPT | Current path is an editable writing or code block, with Open editor. Canvas is legacy on current models. |
| Gemini | Canvas panel beside the chat. Direct edit and select-and-ask. |
| Canva | Marketing claim: conversation and editable design stay in Canva. Not observed. |
| Insider | Chat builds the journey canvas. Content and publish stay on the canvas. |
| Messign | Email Studio is a separate route. Audit found singleton state and sessionStorage handoff. |

**Trade-off.** Keeping the draft in the chat is light and weak for layout work. Opening a full editor is necessary for email and journeys, and can lose the conversation if the handoff is only temporary browser state.

**Gap.** Live expand-and-return behavior was not observed.

**Later question.** When Lucy produces an email, should the editor open beside the conversation, and what must remain visible when the user returns?

## 4. Creative editing and version control

| Product | Editor or not | Version or recovery |
|---|---|---|
| ChatGPT images | Prompt create and edit. Not documented as a layered editor. | Not established in the sources read. |
| Canva | Help describes a photo editor. Cora claims native editable designs. Live use not observed. | Not observed. |
| Figma | Full design editor. Agent edits the file when the user may edit. | File history is a Figma capability not re-verified here. |
| Adobe Express | Generative result, then Keep or Discard. | Discard restores the prior state for that action. |
| Firefly | Brush, prompt, references, history panel. | History panel documented. |
| Runway Edit Studio | Keyframe, prompt, still preview, then video generation. | Prompt versions and the original clip remain selectable. |
| Messign | Email versions exist. Image editor and timeline editor are missing. | Lucy message drafts have no versions. |

**Trade-off.** Prompt-only revision is fast and makes small fixes expensive. A real editor costs more to build and lets a professional change one object. A preview before a costly video generation reduces wasted runs.

**Gap.** No live edit was performed. Paid generation was out of scope.

**Later question.** For a Reel, is the first useful workspace a previewable package with versions, with timeline editing deferred?

## 5. Project organization and parallel tasks

| Product | Organization | Parallel work |
|---|---|---|
| ChatGPT | Project with chats, files, instructions | Multiple chats inside a project. Live switching not observed. |
| Claude classic | Project with chats and knowledge | Separate chats. |
| Claude beta | One project conversation, parallel threads | Documented, staged rollout, not observed. |
| Linear | Project groups issues toward an outcome | Issues have status and assignee. |
| Runway | Session versions grouped by source video | User can queue another variation while one generates. |
| Messign | Offers, email projects, and campaigns are separate. Lucy projects missing. | Parallel Lucy tasks missing. Email Studio is a singleton. |

**Trade-off.** One thread per task is simple and fragments a launch. One project with several artifacts matches a launch and needs durable task identity.

**Gap.** Refresh recovery was not tested in competitor accounts.

**Later question.** When a Reel is still generating, what must the user see in order to start an email without losing the Reel?

## 6. Approval, execution, and autonomous action

| Product | Draft versus execution |
|---|---|
| Klaviyo | Draft, manual Needs Review, live. Manual to live does not auto-release the review queue. |
| Customer.io | Running versus stopped. Stop chooses finish or exit now. Sent messages are not recalled. Queue Draft is the documented default. |
| Bird | Autosaved draft. Send is a separate reviewed action. |
| Insider Journey Agent | Builds structure. Cannot launch or publish. |
| Insider Agent One | Documents autonomy modes, including controlled autonomy. Not observed live. |
| Braze | Official text unread. Secondary sources describe approval and a human launch. Open. |
| Messign | Consent and settings verified. Live send not exercised. Lucy cannot be assumed to have send permission. Some paths skip the gate or approval. |

**Trade-off.** A review queue is safe and slow. Automatic live send is fast and hard to undo. Documented autonomy modes are a vendor model, not a Messign requirement.

**Gap.** Braze live controls unverified. Messign approval clicks were not all exercised in the audit.

**Later question.** For a first tenant pilot, should every Lucy-prepared send stop in a review state equivalent to Klaviyo manual, even when the user asks Lucy to send?

## 7. Operational navigation

| Product | Direct records |
|---|---|
| Klaviyo | Flows, library, message analytics, Needs Review list. |
| Customer.io | Automation list, journey log for one person, status actions. |
| Bird | Broadcast list and composer. Inbox admin for conversations. |
| Linear | Inbox, projects, issues. |
| Notion | Databases remain the record. AI chat can build or fill them. |
| Messign | Customers and journeys are reachable. Tenant library, calendar, inbox, and Brand Hub are not. |

**Trade-off.** Chat-only operations hide the record a professional must inspect. A full operations suite on the home screen recreates the current hub and weakens Lucy as the starting point.

**Gap.** Logged-in navigation was not walked.

**Later question.** Which records must a tenant open without asking Lucy: customers, journeys, campaigns, templates, or all of these?

## 8. Desktop and mobile

| Evidence | What it shows |
|---|---|
| Gemini signed-out desktop | Composer and sidebar at 1440px. |
| Klaviyo help at 390px | Documentation reflows. Cookie banner covers the lower third. Not the product. |
| Claude artifact help | Mobile can view and edit artifacts. Sharing settings stay on web or desktop. Not observed on a phone. |
| ChatGPT projects help | Mobile project entry differs from the web sidebar. Not observed. |
| Other products | Mobile product UI not observed. |

**Trade-off.** A split conversation and editor that works at 1440px may not fit at 390px. Collapsing the editor can hide the draft.

**Gap.** No competitor mobile product session was completed.

**Later question.** On a phone, should Lucy keep the conversation and open the editor as a separate step, with an explicit return?
