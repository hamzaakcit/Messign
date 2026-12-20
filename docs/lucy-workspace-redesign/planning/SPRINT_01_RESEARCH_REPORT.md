# Sprint 01 research report

**Date:** 2026-12-20
**Status:** Ready for owner review
**Scope:** Research only. No product change, visual direction, or scope change.
**Sources:** [SPRINT_01_SOURCE_REGISTER.md](./SPRINT_01_SOURCE_REGISTER.md)
**Evidence:** [../evidence/sprint-01/](../evidence/sprint-01/)

Observation, inference, and hypothesis are labeled. No finding below is validated Messign user research.

## 1. Method and limits

Research used public official documentation, one signed-out Gemini page, and the existing Messign tenant audit. No competitor account was used. No paid generation, send, or publish was performed.

Direct observation in this sprint is limited to public help pages and signed-out or marketing homepages. ChatGPT, Claude, Canva, Adobe, and Runway app surfaces were blocked by bot checks. Braze official docs were not readable. Braze interaction claims therefore rest on secondary sources and are marked open.

Logged-in behavior, refresh persistence, error recovery, and mobile product UI are unverified unless a help page states them. A help page is evidence of documented behavior, not of what a user saw.

Messign starting point remains the tenant audit. Target capabilities are not treated as operational.

## 2. Why each product was included

| Product | Question it answers | Coverage |
|---|---|---|
| ChatGPT | How a general assistant organizes ongoing work and editable drafts | Official docs. App blocked. |
| Claude | How an artifact and a project hold work beside a conversation | Official docs and help capture. App blocked. |
| Gemini | What a signed-out arrival looks like, and how Canvas documents editing | Direct signed-out observation plus Canvas help. |
| Canva | How a creative product claims to combine AI and direct editing | Public marketing and help text. App blocked. Live editor unverified. |
| Figma | How AI sits inside a professional editor with selection and permissions | Official help. Agent not used. |
| Adobe Firefly and Express | How region selection, references, history, and Keep or Discard work | Official help text. Browser blocked. |
| Runway | How video preview differs from a generation, and how versions are kept | Official Edit Studio help. No generation. |
| Linear | How attention, projects, and personal work are separated | Official docs and help capture. |
| Notion | How AI acts on records that remain directly editable | Official help. Some AI capability statements conflict across pages. |
| Braze | How campaign approval and an in-dashboard assistant are supposed to work | Official docs inaccessible. Secondary sources only. Open gap. |
| Klaviyo | How flow messages move from draft to manual review to live | Official help, fetched and captured. |
| Customer.io | How automation state, journeys, stop, and draft edits are documented | Official docs, fetched and captured. |
| Insider | How an engagement AI builds a journey without publishing it | Official Journey Agent and Agent One docs. |
| Bird | How a broadcast separates draft, audience, sender, and send | Official docs and capture. Inbox only at admin-guide level. |

## 3. Findings by user task

### A. First arrival and orientation

**Observed, Gemini signed-out, 1440px.** The page shows a composer, a seasonal line “Happy holidays!”, a suggestion “Celebrate with images”, sidebar items New chat, Agent, Scheduled, Videos (lock), Images, and “Sign in to save activity.” No recent work is visible because the visitor is signed out. Source S13. Screenshot `19-gemini-home-1440.png`.

**Documented, ChatGPT.** Projects keep related chats, files, and instructions together. A chat without a project is for self-contained work. Mobile project entry differs from the web sidebar. Source S01.

**Documented, Claude.** Classic projects are self-contained workspaces with chat history and knowledge. A beta model treats a project as one conversation that splits work into parallel threads and reports what is done and what is waiting. The beta is rolling out in stages. Source S08.

**Documented, Linear.** Inbox is the notification center. A Priority tab separates items that need attention. My issues is a curated personal view, not the whole workspace. Sources S30, S32.

**Inference.** A returning user needs a short list of unfinished work and a way to start, not every module. This is a design hypothesis. Signed-in home screens were not observed for ChatGPT, Claude, Canva, or the engagement products.

**Messign today.** The tenant lands on a customer hub. Lucy is not a persistent home. LUCY-007 is proposed. Source S55, S56.

### B. Composer, context, and clarification

**Observed, Gemini signed-out.** The composer placeholder says “Type @ for connectors, skills and more.” A model control reads “Auto.” Chat and Task are separate toggles. Voice is a microphone control. Nothing was typed. Source S13.

**Documented, ChatGPT.** Files attach from the plus control. Writing blocks can be edited directly, revised by selecting text and asking for a change, or opened in a larger editor. Undo and redo are documented. Email drafts are reviewed before send from a connected account, or opened in an email app. Sources S02, S04.

**Documented, Claude.** Files attach to a chat or to a project. Voice transcripts are saved; audio is deleted by default. Source S09, S10.

**Documented, Gemini Canvas.** The user can edit text directly, select a passage and ask for a change, or use length and tone controls. Versions can be stepped with Previous Version and Next Version. Source S14.

**Documented, Figma.** The agent can take designs, images, files, and connected-app information as context. Edit rights depend on seat and file access. View-only users can chat without changing the file. Source S20.

**Documented, Insider Journey Agent.** If the user selects canvas elements first, edits stay inside that selection. If the request is outside the selection, the agent says so. Disabled channels produce a suggested alternative rather than a silent swap. Source S49.

**Not observed.** When each product asks a clarifying question versus proceeds. Gemini help says some premade Gems may ask follow-up questions. That is not a measured clarification policy.

### C. Conversation to workspace

**Documented, Claude.** An artifact opens beside the conversation when the result is substantial, editable, and reusable. The user can edit it, return to it, and share it. Mobile can view and edit; some sharing stays on web or desktop. Source S07.

**Documented, ChatGPT.** As of the 28 May 2026 release note, canvas is no longer available on current GPT-5.5 Instant or Thinking. Writing and code blocks keep the draft inside the conversation, with Open editor for more room. Source S02, S03.

**Documented, Gemini.** Canvas opens as a panel for a doc, app, slides, or code. Changes autosave. The user can switch to code view. Source S14.

**Documented, Canva.** The Cora marketing page says the assistant opens from the homepage or from the editor, and that results are native editable designs. This is a vendor claim. The live handoff was not observed. Source S16.

**Documented, Insider.** Journey Agent updates the canvas while the user chats. The user then fills content on the canvas and publishes in the usual way. Source S49.

**Inference.** A handoff fails when the result exists only as chat text, or when opening an editor hides the conversation and the draft. Messign Email Studio already has a separate editor, but the audit found a singleton store and a sessionStorage handoff. Those are current limitations, not research findings about competitors.

### D. Creative production and editing

**Email.** ChatGPT writing blocks are documented for email drafts, with recipient review before send. Bird documents a broadcast composer: audience, sender, subject, preview text, template, autosave on first real change, and a separate Review then Send or schedule step. Opening a template without changing it does not create a draft. Sources S02, S52. Messign Email Studio empty state and project list were verified earlier. Generation was not invoked. CREATE-005 is verified only for that limited behavior. Unlayer is not on the tenant surface.

**Image.** Adobe Firefly documents brush selection, reference images, and a history panel. Express documents choosing a result, then Keep or Discard. ChatGPT documents create and edit-by-description, not a layered editor. Canva help describes a photo editor with crop, adjust, Magic Edit, and Magic Grab, and says some features depend on plan. Sources S05, S18, S23–S26. Messign has no image editor. CREATE-002 is missing. Generation is implemented-unverified and was not invoked.

**Social.** Canva marketing pages say Magic Design can produce social formats and that the user then opens the result in the editor. This was not observed live. Messign Instagram draft creation is implemented-unverified on the platform surface and absent from the tenant hub. Publish does not currently require approved status.

**Video.** Runway Edit Studio is documented as an editor: upload a clip, pick a keyframe, prompt, preview the still before generating the video, keep prompt versions, compare before and after, and return to the original. Clips are limited to 2–30 seconds. Generation costs credits. This is an editor with a preview step, not only a prompt box. A timeline inside an agent is a changelog claim and was not observed. Sources S27–S29. Messign reel generation is preview and generate. CREATE-004 timeline editing is missing. The reel library exists on `main` only and was not runtime-verified.

### E. Projects, content, and parallel work

**Documented.** ChatGPT projects group chats, files, and instructions. Claude classic projects group chats and knowledge. Claude’s beta project model runs threads in parallel and continues if the laptop is closed; this is staged and not observed. Linear projects group issues around an outcome and have status, lead, and milestones. Notion relates projects and tasks in databases. Runway documents that a generation can continue while the user queues another variation. Sources S01, S08, S27, S31, S34.

**Not verified.** Refresh and session recovery in any competitor account. Messign Lucy conversations and parallel tasks are missing. Email projects exist. Tenant customer panels lose the open panel on refresh.

### F. Engagement and social operations

**Documented, Klaviyo.** Flows are a visual sequence with trigger, delays, splits, and per-message status. The flow library is a starting point. Analytics can be shown on the canvas. Source S43.

**Documented, Customer.io.** An automation has trigger, optional goal, exit criteria, and workflow. A person’s path is a journey that can be opened and ended. Statuses are running, scheduled, not started, stopped, and archived. Source S45, S46.

**Documented, Insider.** Journey structure, content, segments, send time, and publish are separate jobs. Journey Agent does not write message content, pick a segment, or launch. Source S49.

**Documented, Bird.** Broadcasts are one operational object. WhatsApp marketing requires an approved template, a consented audience, and a plan for replies. Inbox admin docs describe agents, routing, teams, and feeds. Sources S52–S54.

**Messign today.** Customers, consent, sending settings, and opening a fixture journey were verified within audit limits. Campaign send was not clicked. Inbox, DMs, and comments are missing. Tenant library, calendar, and Brand Hub are missing. Social publish is implemented-unverified and skips the approved check.

### G. Trust, permissions, and execution

**Documented, Klaviyo.** Draft sends nothing. Manual keeps the message active but queues recipients in Needs Review until a person sends or cancels. Live sends automatically. Switching manual to live does not release messages already waiting in Needs Review. Source S43, S44.

**Documented, Customer.io.** Only running accepts new people. Stop can let current journeys finish or exit immediately. Already-sent email, SMS, and push are not recalled. Queue Draft is documented as the default sending behavior until the user changes it. Draft mode, where rolled out, lets a live automation keep running while edits wait for publish. Sources S45, S47, S48.

**Documented, Bird.** Send is a separate action after Review. A scheduled broadcast stays editable until sending starts. An empty or fully suppressed audience is refused at send time. Source S52.

**Documented, Insider.** Journey Agent cannot launch, pause, or publish. Agent One documents Command, Advance, and Co-Pilot modes. Those modes were not observed in a live account. Source S49, S50.

**Braze, open.** Official docs were not readable. Secondary sources say approval is off by default, a later edit resets approval, and Operator prepares work that a person still launches. Those claims are not treated as observed. Sources S37–S42.

**Messign today.** Consent and sending settings were verified. The send gate exists and live send was not exercised. Push does not check SEND_MODE. Legacy marketing email send ignores SEND_MODE and is outside tenant reach. Lucy has no permission model. Instagram publish does not require approved status.

### H. Visual craft

Public help pages that loaded used a readable heading, a short purpose statement, and a contents list. That observation is about documentation, not product UI.

The signed-out Gemini page used one composer, a short seasonal prompt, and a narrow sidebar. That is one public arrival screen, not a recommendation to copy its layout, type, or color.

Product typography, density, motion, and accessibility of the logged-in apps were not observed. No visual direction is selected.

The Klaviyo help page at 390px remained readable above a cookie banner. That is documentation reflow, not evidence of Klaviyo’s mobile product.

## 4. Psychology hypotheses

These are design hypotheses. They are not evidence that Messign users prefer a pattern.

| Topic | Practical implication | Hypothesis to test later |
|---|---|---|
| Cognitive load | A home that lists every channel, campaign, and recommendation at once forces the user to scan before acting. | A returning tenant can resume unfinished work faster if the first screen shows a short unfinished list and one composer. |
| Recognition versus recall | Named drafts, statuses, and recent projects can be recognized. A blank composer asks the user to remember where work lives. | Users reopen work more reliably from a visible recent list than from memory of a chat title. |
| Progressive disclosure | Klaviyo and Customer.io keep advanced flow settings behind the object the user opened. | Experts still need the full journey and customer record one step away, without putting every control on Lucy home. |
| Control and reversibility | Keep or Discard, Undo, Needs Review, and Stop with an explicit choice make an action inspectable. | Users will trust Lucy more when a draft, an approval, and a send are separate visible states. |
| Trust in generated work | A preview, a version list, and a before-and-after comparison give the user something to judge. | Users will reject a generated email or reel more confidently if they can compare it with the previous version. |
| Context visibility | Brand, audience, channel, and account should be visible before an external action. | Users will catch a wrong audience if the audience is shown on the review step, not only inside the prompt. |
| Feedback and progress | Long jobs need a status that survives leaving the page. Runway documents continuing other edits while a generation runs. | Users will start a second task only if the first task remains visible and recoverable. |
| Continuity | Losing the open panel on refresh breaks continuity. Messign already shows this on customer detail. | Resume must restore the project, the artifact, and the conversation, or say what could not be restored. |
| First-time versus expert | A first-time user needs a useful blank state. An expert needs direct access to customers, journeys, and templates. | The same home can serve both if Lucy is primary and operational records stay reachable. |

## 5. Open gaps

- Logged-in ChatGPT, Claude, Canva, Figma, Adobe, Runway, Linear, Notion, Braze, Klaviyo, Customer.io, Insider, and Bird.
- Official Braze documentation text.
- Whether signed-in homes show recent work, and how.
- Live clarification behavior.
- Mobile product behavior.
- Refresh persistence in competitor products.
- Any preference claim about Messign users.
