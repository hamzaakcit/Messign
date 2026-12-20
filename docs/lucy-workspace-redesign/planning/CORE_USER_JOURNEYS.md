# Core user journeys

**Sprint:** 00D
**Status:** Target behavior. Not screen designs. Missing capabilities stay missing until built and verified.

Each journey assumes a signed-in tenant user. Lucy must say when a required capability is unavailable.

## 1. Create an Instagram post

- Start: Lucy home, brand context available or explicitly missing.
- Intent: Create a post for a product.
- Interpretation: Creative draft, not publish.
- Context: Brand facts, product facts, prior posts if permitted.
- Clarification: Channel and product if missing.
- Transitions: Conversation to Content Editor, then Library.
- Actions: Accept draft, edit caption or image, save.
- Artifacts: Post draft and versions.
- Editing: Caption and image edit.
- Approval: Required before publish.
- Execution: Publish only after OD-025 safeguards.
- Persistence: Draft survives refresh.
- Recovery: Reopen from Library or project.
- Success: Saved draft, unpublished.
- Dependencies: CREATE-007, BRAND-001, MANAGE-002. Publish depends on MANAGE-004.
- Missing today: Tenant creative Lucy, tenant library, approval-consistent publish.

## 2. Create and edit a generated image

- Start: Lucy or Creative Canvas.
- Intent: Generate an image, then change it.
- Interpretation: Generate, then edit.
- Context: Brand colors and product.
- Clarification: Subject and format if missing.
- Transitions: Conversation to Creative Canvas.
- Actions: Generate, edit, save version.
- Artifacts: Image versions.
- Editing: Conversational and manual.
- Approval: Only if later published.
- Execution: None for edit.
- Persistence: Both versions.
- Recovery: Restore prior version.
- Success: Edited image saved.
- Dependencies: CREATE-001, CREATE-002, PROJECT-003.
- Missing today: Image editor. Generation unverified.

## 3. Create and edit a Reel

- Start: Lucy or Video Workspace.
- Intent: Create a Reel and adjust it.
- Interpretation: Reel package first; timeline edit if requested.
- Context: Brand, product, reel library.
- Clarification: Length and offer if missing.
- Transitions: Conversation to Video Workspace.
- Actions: Generate package, preview, edit timeline, save.
- Artifacts: Reel versions.
- Editing: Timeline editor.
- Approval: Before publish.
- Execution: None until approved publish.
- Persistence: Job and versions.
- Recovery: Reopen job and last version.
- Success: Edited Reel saved.
- Dependencies: CREATE-003, CREATE-004, CREATE-009, CREATE-012.
- Missing today: Timeline editor. Reel library runtime on `main` unverified.

## 4. Create an email campaign

- Start: Lucy or Campaigns.
- Intent: Email a segment.
- Interpretation: Prepare campaign, do not send.
- Context: Templates, segments, consent, readiness.
- Clarification: Audience and template if missing.
- Transitions: Conversation to Campaign Workspace, Templates, Segments.
- Actions: Draft email, choose audience, preview, request approval.
- Artifacts: Email and campaign draft.
- Editing: Email Studio or template editor.
- Approval: Required before send.
- Execution: Gate, consent, permission.
- Persistence: Draft campaign.
- Recovery: Reopen draft.
- Success: Approved or pending campaign, not silently sent.
- Dependencies: CREATE-005, ENGAGE-001, ENGAGE-010, MANAGE-009, AUTOMATE-002.
- Missing today: Saved campaign draft and schedule. Live SES unverified.

## 5. Create a multichannel product launch

- Start: Lucy, new project.
- Intent: Launch a product across email, Instagram, and site.
- Interpretation: One project with several artifacts.
- Context: Brand, product, channels connected or not.
- Clarification: Channels and date.
- Transitions: Project to several editors.
- Actions: Generate each artifact, edit, request approvals.
- Artifacts: Project, email, post, optional pop-up.
- Editing: Per artifact.
- Approval: Per external channel.
- Execution: Separate per channel.
- Persistence: Project and artifacts.
- Recovery: Resume the project.
- Success: Launch project with saved drafts.
- Dependencies: CREATE-011, PROJECT-001, ENGAGE-005.
- Missing today: Lucy projects, tenant pop-ups, some channel drafts.

## 6. Create an abandoned-cart campaign

- Start: Lucy or Journeys.
- Intent: Recover abandoned carts.
- Interpretation: Journey draft, not activation.
- Context: Cart events, consent, templates.
- Clarification: Delay and channel.
- Transitions: Conversation to Automation Builder.
- Actions: Prepare journey, save draft, request approval.
- Artifacts: Journey version.
- Editing: Journey form.
- Approval: Required before activation.
- Execution: Activation and gate after approval.
- Persistence: Journey draft.
- Recovery: Reopen draft.
- Success: Approved journey ready to activate, or still draft.
- Dependencies: AUTOMATE-001, AUTOMATE-003, AUTOMATE-007, ENGAGE-006.
- Missing today: Lucy journey preparation. Trigger runtime unverified.

## 7. Build a customer segment

- Start: Segments or Lucy.
- Intent: Define an audience.
- Interpretation: Segment draft.
- Context: Customer fields and consent.
- Clarification: Rule if ambiguous.
- Transitions: Conversation to Segments.
- Actions: Set rules, preview count, save.
- Artifacts: Segment version.
- Editing: Segment form.
- Approval: None for save; campaign use is later.
- Execution: None.
- Persistence: Segment version.
- Recovery: Reopen segment.
- Success: Saved segment.
- Dependencies: AUTOMATE-002, MANAGE-001.
- Missing today: Fixture had no segment. Lucy segment tool not built.

## 8. Create and approve a customer journey

- Start: Journeys.
- Intent: Create and approve a journey.
- Interpretation: Draft, then approval by an authorized user.
- Context: Templates and triggers.
- Clarification: Entry condition.
- Transitions: Automation Builder to approval.
- Actions: Save, submit, approve, optionally activate.
- Artifacts: Journey versions and approval.
- Editing: Before approval.
- Approval: Required.
- Execution: Activation is separate.
- Persistence: Versions and approval.
- Recovery: Reopen version and decision.
- Success: Approved journey, activation only if requested and permitted.
- Dependencies: AUTOMATE-001, AUTOMATE-007.
- Missing today: Approval click was not verified.

## 9. Schedule a week of social content

- Start: Calendar or Lucy.
- Intent: Plan seven days of posts.
- Interpretation: Draft schedule, not publish.
- Context: Library, brand, connected accounts.
- Clarification: Channels and cadence.
- Transitions: Conversation to Calendar and Library.
- Actions: Create drafts, place on calendar, request approval.
- Artifacts: Posts and schedule.
- Editing: Per post.
- Approval: Before publish.
- Execution: Publish only when due and approved.
- Persistence: Drafts and calendar rows.
- Recovery: Reopen the week.
- Success: Scheduled drafts.
- Dependencies: MANAGE-003, CREATE-007, MANAGE-004.
- Missing today: Tenant calendar. Publish safeguards incomplete.

## 10. Review and respond to customer messages

- Start: Inbox or Lucy.
- Intent: Reply to a customer.
- Interpretation: Read thread, draft reply.
- Context: Thread, customer, consent where relevant.
- Clarification: Tone if needed.
- Transitions: Inbox to Conversation.
- Actions: Read, draft, edit, request send.
- Artifacts: Reply draft.
- Editing: Reply editor.
- Approval: Before send unless autonomy granted.
- Execution: Connected account and permission.
- Persistence: Thread and draft.
- Recovery: Reopen unsent reply.
- Success: Reply sent or saved as draft.
- Dependencies: MANAGE-006, MANAGE-007, MANAGE-008.
- Missing today: Entire inbox.

## 11. Analyze campaign performance

- Start: Insights or Lucy.
- Intent: Understand a campaign result.
- Interpretation: Read metrics, explain limits.
- Context: Campaign or journey id.
- Clarification: Time window if missing.
- Transitions: Conversation to Intelligence Workspace.
- Actions: Open results, ask for explanation.
- Artifacts: Optional saved note.
- Editing: None of source metrics.
- Approval: None to read.
- Execution: None.
- Persistence: Metrics remain in source records.
- Recovery: Reopen the same result view.
- Success: User sees metrics and data limits.
- Dependencies: UNDERSTAND-002, ENGAGE-011.
- Missing today: Thin fixture data. Live delivery unverified.

## 12. Discover a business growth opportunity

- Start: Lucy home.
- Intent: Find a useful next action.
- Interpretation: Recommendation with evidence.
- Context: Performance, carts, consent-safe aggregates.
- Clarification: None if evidence is sufficient; otherwise say data is insufficient.
- Transitions: Conversation to Insights.
- Actions: Review, dismiss, or start a draft.
- Artifacts: Recommendation.
- Editing: User may reject it.
- Approval: Before any resulting external action.
- Execution: Never automatic from the recommendation alone.
- Persistence: Recommendation and decision.
- Recovery: Reopen the recommendation.
- Success: User understands the opportunity and its evidence.
- Dependencies: UNDERSTAND-006, UNDERSTAND-007.
- Missing today: Tenant growth opportunities.

## 13. Resume an unfinished project

- Start: Login or Lucy home.
- Intent: Continue yesterday’s work.
- Interpretation: Open the project and last task.
- Context: Project, conversation, artifacts, unsaved warning if needed.
- Clarification: Which project if several.
- Transitions: Home to the last workspace mode.
- Actions: Resume, save, or discard.
- Artifacts: Existing project artifacts.
- Editing: Continue editing.
- Approval: Unchanged.
- Execution: None on resume.
- Persistence: Server records.
- Recovery: Refresh and login both restore the project.
- Success: User continues without recreating work.
- Dependencies: PROJECT-001, FOUNDATION-008, LUCY-005.
- Missing today: Lucy project and conversation persistence.

## 14. Manage multiple parallel creative tasks

- Start: Lucy with one task already running.
- Intent: Start a second task without losing the first.
- Interpretation: New task identity.
- Context: Running tasks and their artifacts.
- Clarification: Only if the new request conflicts with a running task.
- Transitions: Task list to either workspace.
- Actions: Start, switch, cancel, retry.
- Artifacts: Separate task outputs.
- Editing: Independent editor instances.
- Approval: Per artifact.
- Execution: None unless separately requested.
- Persistence: Each task status.
- Recovery: Both tasks visible after refresh.
- Success: Two tasks remain independent.
- Dependencies: PROJECT-002, FOUNDATION-009, AUTOMATE-008.
- Missing today: Task list and editor isolation.

## 15. Connect a communication channel

- Start: Connections.
- Intent: Connect email, WhatsApp, Instagram, or site push.
- Interpretation: Admin setup, not a Lucy secret read.
- Context: Current connection state.
- Clarification: Which channel.
- Transitions: Connections, then Lucy can use the connected state without seeing secrets.
- Actions: Enter credentials, save, test if a safe test exists.
- Artifacts: Connected account record.
- Editing: Replace credentials.
- Approval: Admin action.
- Execution: Connection only.
- Persistence: Encrypted account.
- Recovery: Show disconnected or failed state.
- Success: Channel shows connected.
- Dependencies: PLATFORM-004, SECURITY-003.
- Missing today: Live credentials not inspected.

## 16. Complete AI-guided onboarding

- Start: First login.
- Intent: Get the workspace ready.
- Interpretation: Guide brand, connection, and first draft.
- Context: Empty tenant state.
- Clarification: Minimal setup questions.
- Transitions: Onboarding to Lucy home.
- Actions: Provide brand facts, skip optional steps, start first task.
- Artifacts: Brand draft and onboarding state.
- Editing: Correct entered facts.
- Approval: None.
- Execution: No send during onboarding.
- Persistence: Onboarding progress.
- Recovery: Resume onboarding after refresh.
- Success: User reaches Lucy home with saved setup.
- Dependencies: PLATFORM-008, BRAND-001, LUCY-007.
- Missing today: Tenant onboarding unverified.

## 17. Update brand guidelines

- Start: Brand Hub.
- Intent: Change tone or colors.
- Interpretation: Update confirmed brand facts.
- Context: Current approved guidelines.
- Clarification: None if the user is editing directly.
- Transitions: Brand Hub, then Lucy uses the new facts.
- Actions: Edit, confirm, save.
- Artifacts: Brand version.
- Editing: Direct form.
- Approval: User confirmation makes the guideline approved.
- Execution: None.
- Persistence: Tenant brand record.
- Recovery: Reopen saved guidelines.
- Success: Later drafts use the updated confirmed facts.
- Dependencies: BRAND-001, BRAND-003.
- Missing today: Tenant Brand Hub.

## 18. Review and approve a Lucy-proposed campaign

- Start: Lucy recommendation or approval queue.
- Intent: Approve or reject a proposed campaign.
- Interpretation: Show draft, audience, consent, and risk. Do not send on open.
- Context: Campaign draft, readiness, approver role.
- Clarification: None if the draft is complete.
- Transitions: Conversation to Campaign Workspace and approval.
- Actions: Review, edit, approve, reject, or schedule.
- Artifacts: Campaign draft and approval record.
- Editing: Before approval.
- Approval: Required.
- Execution: Only after approval, permission, consent, and gate.
- Persistence: Draft, approval, and later execution.
- Recovery: Reopen the same approval.
- Success: Explicit approval or rejection, with no silent send.
- Dependencies: ENGAGE-001, SECURITY-002, SECURITY-004, FOUNDATION-004.
- Missing today: Lucy campaign proposal and approval identity.
