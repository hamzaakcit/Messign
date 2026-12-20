# Sprint 01 Messign application

**Date:** 2026-12-20
**Status:** Research recommendations. Not approved product decisions. Scope is unchanged.

Each item names the Lucy task, the user experience, capability status, dependencies, and a later prototype check. Status words match the registry: verified, implemented-unverified, partial, missing, proposed.

P1 capabilities are not equal. Research and later design should follow user value, frequency, existing evidence, and dependencies. The approved vision stays intact.

## Priority for later research and design

These are research priorities, not launch commitments.

1. **Resume and persistence.** LUCY-005 missing, FOUNDATION-008 proposed, PROJECT-001 missing. Without this, home and composer research cannot be prototyped honestly.
2. **Composer with visible context.** LUCY-006 proposed, LUCY-003 verified only as a tab-local composer, BRAND-002 proposed, BRAND-001 partial and not on the tenant surface.
3. **Email draft to editor.** CREATE-005 verified only for empty studio and project list. Handoff defects are known.
4. **Journey inspect and draft.** AUTOMATE-001 verified for opening a fixture journey. Lucy journey preparation is missing. Activation was not clicked.
5. **Review before any external action.** SECURITY-002 partial, FOUNDATION-004 implemented-unverified, ENGAGE-001 partial.
6. **Defer as design focus until foundations exist:** inbox MANAGE-006 missing, image editor CREATE-002 missing, timeline editor CREATE-004 missing, live SMS ENGAGE-002 partial, pop-ups ENGAGE-005 partial, autonomy AUTOMATE-006 partial and P2.

## Recommendations

### R1. Keep a durable artifact beside the conversation

- **Class:** ADAPT FOR MESSIGN
- **Task:** Create and edit a branded email; resume unfinished work.
- **Why:** Claude, Gemini, and current ChatGPT all document an editable object that outlives a single reply. Messign email already has projects and versions, but Lucy drafts do not.
- **User experience:** The user sees the draft as an object they can reopen, not only as chat text.
- **IDs and journeys:** LUCY-005 missing, PROJECT-003 partial, CREATE-005 verified only in the limited sense above. Journeys 4 and 13.
- **Dependencies:** Persistence, tenant isolation, editor handoff. Email Studio singleton and sessionStorage handoff remain blockers.
- **Later check:** In a labeled prototype, leave the draft, refresh, and confirm the same draft returns.

### R2. Show the context Lucy is using

- **Class:** ADOPT AS A PRINCIPLE
- **Task:** Any draft that depends on brand, audience, or channel.
- **Why:** Figma and Insider document selection-scoped context. A hidden audience is a send risk.
- **User experience:** Before a draft is treated as ready, the user can see and change brand, channel, and audience, or see that they are missing.
- **IDs:** BRAND-002 proposed, BRAND-003 partial, AUTOMATE-002 partial, MANAGE-001 verified.
- **Dependencies:** Tenant brand store does not exist. Customer personal data must stay out of prompts. SECURITY-005 implemented-unverified.
- **Later check:** Ask a tester to change the audience and confirm the draft is no longer described as ready.

### R3. Ask only when a missing fact changes the result

- **Class:** INVESTIGATE WITH USERS
- **Task:** Composer clarification.
- **Why:** LUCY-008 already aims at few questions. Competitor clarification policy was not observed.
- **User experience:** Lucy proceeds when the missing fact does not change the draft, and asks when channel, product, or audience would change it.
- **IDs:** LUCY-008 implemented-unverified.
- **Later check:** Compare a short clarification with an immediate draft on the email and Instagram journeys.

### R4. Open a real editor for layout work

- **Class:** ADAPT FOR MESSIGN
- **Task:** Email editing; later image and video.
- **Why:** A writing block is enough for copy. Email layout, image regions, and video keyframes need an editor. Adobe and Runway document selection, preview, and Keep or Discard.
- **User experience:** Lucy drafts. The user edits the object directly and can return to the conversation.
- **IDs:** CREATE-005, CREATE-006 partial and not on the tenant surface, CREATE-002 missing, CREATE-004 missing.
- **Dependencies:** Unlayer tenant embedding is unresolved. Do not design a final editor chrome in this sprint.
- **Later check:** Edit one email block without regenerating the whole email.

### R5. Separate preview from costly generation

- **Class:** ADAPT FOR MESSIGN
- **Task:** Reel preparation.
- **Why:** Runway documents a still preview before video generation, and versions of that preview.
- **User experience:** The user reviews a package or still before a paid or long generation, and can return to an earlier version.
- **IDs:** CREATE-009 partial, CREATE-003 implemented-unverified, CREATE-004 missing, CREATE-012 implemented-unverified on `main` only.
- **Dependencies:** Paid generation was not invoked. Quota foundations are a commercial gate, not a Sprint 01 decision.
- **Later check:** Prototype the review step with a fixture reel. Do not call a paid provider.

### R6. Do not treat a generation screen as an editor

- **Class:** REJECT
- **Task:** Image and Reel editing.
- **Why:** ChatGPT image edit is documented as description-based. Messign regeneration is not an editor. Calling it an editor would overstate CREATE-002 and CREATE-004.
- **User experience:** The user would be told they can edit when they can only regenerate.
- **Later check:** Label any prototype control as generate, preview, or edit, and test whether users can change one region.

### R7. Give unfinished, running, failed, and waiting-for-review states separate places

- **Class:** ADOPT AS A PRINCIPLE
- **Task:** Resume work while another task runs.
- **Why:** Linear separates attention. Klaviyo separates Needs Review. Customer.io separates running, scheduled, and stopped. Messign has no Lucy task list.
- **User experience:** The user can see what is unfinished, what is running, what failed, and what waits for them.
- **IDs:** PROJECT-002 missing, AUTOMATE-008 partial, FOUNDATION-009 proposed.
- **Dependencies:** Durable tasks, cancel, and isolation.
- **Later check:** Start two fixture tasks and confirm both remain visible after refresh.

### R8. Keep operational records reachable without chat

- **Class:** ADOPT AS A PRINCIPLE
- **Task:** Inspect a journey, a customer, or a campaign.
- **Why:** Klaviyo, Customer.io, Bird, Linear, and Notion keep the record as the place of work. OD-027 already keeps independent interfaces. This research supports that direction and does not finalize navigation.
- **User experience:** Lucy can open the journey. The user can also open Journeys and read the same record.
- **IDs:** MANAGE-001 verified, AUTOMATE-001 verified for open, ENGAGE-001 partial, MANAGE-006 missing.
- **Later check:** Complete the abandoned-cart inspect task once through Lucy and once through Journeys.

### R9. Separate draft, review, and external action

- **Class:** ADOPT AS A PRINCIPLE
- **Task:** Email campaign, journey activation, Instagram publish, customer reply.
- **Why:** Klaviyo, Bird, Customer.io, and Insider Journey Agent documentation all keep preparation apart from execution. Messign already requires this in the target journeys. Current Instagram publish skips approved status.
- **User experience:** A Lucy draft is labeled draft. Send, publish, or activate is a separate reviewed action that can be unavailable, with the reason shown.
- **IDs:** SECURITY-002 partial, SECURITY-004 proposed, FOUNDATION-004 implemented-unverified, MANAGE-004 implemented-unverified, AUTOMATE-007 implemented-unverified.
- **Dependencies:** Send gate, consent, approval. Push and legacy email exceptions remain open.
- **Later check:** Prototype a review step. Do not send.

### R10. Do not adopt autonomous send or channel choice for the first experience

- **Class:** REJECT
- **Task:** Multichannel launch and journeys.
- **Why:** Insider documents Co-Pilot autonomy. That mode was not observed, and Messign Lucy permissions are missing. AUTOMATE-006 is P2.
- **User experience:** Lucy would choose audience, channel, or send without a review the user can see.
- **Later check:** Not a Sprint 02 prototype requirement. Revisit only after a permission model exists.

### R11. Do not force every professional task through conversation

- **Class:** REJECT
- **Task:** Customer records, journey editing, template editing.
- **Why:** The approved direction is Lucy-first, not Lucy-only. Engagement products keep builders and records.
- **User experience:** An expert can open the journey form and change a delay without restating the whole journey to Lucy.
- **Later check:** Time an expert changing one journey delay with and without chat.

### R12. Treat Braze approval and Operator behavior as unverified

- **Class:** INVESTIGATE WITH USERS
- **Task:** Approval design.
- **Why:** Official Braze pages were inaccessible. Secondary summaries are not enough to copy a control.
- **User experience:** None claimed.
- **Later check:** Read official Braze docs or an authorized demo before using Braze as a design reference.

### R13. Use a short returning-user list, not a crowded dashboard

- **Class:** INVESTIGATE WITH USERS
- **Task:** Lucy home.
- **Why:** Signed-in competitor homes were not observed. The tenant audit shows the current home is a customer list. A useful blank state is a hypothesis.
- **User experience:** A returning user sees unfinished work and a way to start. Operational modules stay one step away.
- **IDs:** LUCY-007 proposed.
- **Later check:** Ask returning users what they looked for first. Do not pick a layout in Sprint 01.

### R14. Make blocked actions explain the block

- **Class:** ADAPT FOR MESSIGN
- **Task:** Send, publish, or generate when a channel, consent, permission, or quota is missing.
- **Why:** Bird documents refusal when an audience cannot be reached. Insider documents naming a disabled channel. Gemini signed-out locks Videos and says sign-in is required to save activity.
- **User experience:** The user sees why the action is unavailable and what would make it available. Lucy does not imply the action happened.
- **IDs:** ENGAGE-007 verified, ENGAGE-008 verified, SECURITY-001 partial, FOUNDATION-006 implemented-unverified.
- **Later check:** Prototype three blocked states: no consent, employee role, send mode off.

### R15. Linear’s issue model is not the Messign work model

- **Class:** NOT APPLICABLE
- **Task:** Project organization.
- **Why:** Linear issues, cycles, and triage solve software delivery. Messign work is conversations, artifacts, campaigns, and journeys. The transferable part is attention and status, already covered in R7.
- **Later check:** None.

## Journey notes

### 1. Create and edit a branded email

- **Goal:** A saved, editable email draft. Not a send.
- **Messign now:** Email Studio project list verified. Generation not invoked. Unlayer not on the tenant surface. Brand Hub not on the tenant surface.
- **Research:** Writing blocks, Canvas direct edit, Bird composer fields, Keep or Discard.
- **Principles:** R1, R2, R4, R9.
- **Needs:** Persisted draft, brand context the user can correct, editor return path.
- **Validate later:** Can the user change one section and find the draft after refresh?

### 2. Create an Instagram post and prepare it for review

- **Goal:** A saved post draft ready for review. Not published.
- **Messign now:** Platform Studio draft path implemented-unverified. Tenant library missing. Publish skips approved status.
- **Research:** Canva claims editable social designs. Not observed live.
- **Principles:** R2, R6, R9.
- **Needs:** Tenant draft persistence, library, approval before publish.
- **Validate later:** Does the user understand the post is unpublished?

### 3. Create a Reel and return later

- **Goal:** Reopen a Reel package or preview later.
- **Messign now:** Reel generation implemented-unverified. Timeline editor missing. Library runtime on this checkout unverified.
- **Research:** Runway preview, versions, and return to the original. Not generated here.
- **Principles:** R5, R6, R7.
- **Needs:** Durable job, preview, versions. Paid generation stays gated.
- **Validate later:** After leaving the page, can the user find the same Reel and its status?

### 4. Ask Lucy to prepare a multichannel product launch

- **Goal:** One project with several drafts. No channel sends by itself.
- **Messign now:** Lucy projects missing. Multichannel production partial. Tenant pop-ups missing.
- **Research:** Projects as shared context. Insider keeps channel content and publish outside the structure agent.
- **Principles:** R1, R7, R8, R10.
- **Needs:** Project identity, per-artifact approval, unavailable channels named.
- **Validate later:** Can the user see which channel drafts exist and which channels are unavailable?

### 5. Build or inspect an abandoned-cart journey

- **Goal:** Inspect or draft a journey. Not activate it.
- **Messign now:** Fixture journey open verified. Activate not clicked. Lucy journey preparation missing. Trigger runtime unverified.
- **Research:** Klaviyo flow structure and manual status. Customer.io journey log and stop. Insider Journey Agent builds structure and does not publish.
- **Principles:** R8, R9, R11.
- **Needs:** Draft versus active, approval, send gate, consent.
- **Validate later:** Can the user tell a draft journey from an active one?

### 6. Review a customer message and prepare a response

- **Goal:** Read a message and save a reply draft. Send only if a future inbox and permission exist.
- **Messign now:** Customer trail verified. Inbox, DMs, and comments missing. Do not imply an inbox exists.
- **Research:** Bird inbox admin concepts only. Live reply UI not observed.
- **Principles:** R9, R14. The reply surface itself is future work.
- **Needs:** Thread persistence, consent where relevant, send permission.
- **Validate later:** After an inbox exists, can the user save a reply without sending it?

### 7. Resume an unfinished project while another task is running

- **Goal:** Return to one task without losing the other.
- **Messign now:** Lucy persistence and parallel tasks missing. Customer panel state is lost on refresh.
- **Research:** Claude beta threads and Runway queued variations are documented, not observed. Messign cannot claim this behavior.
- **Principles:** R1, R7.
- **Needs:** Server-side project, task status, editor isolation.
- **Validate later:** Refresh during a running fixture task and confirm both tasks remain.

## What this sprint does not decide

Layout, type, color, navigation labels, and whether any P1 capability is a launch requirement. Those stay with later sprints and founder approval.
