# Owner decisions

**Project:** Lucy Workspace Redesign
**Recorded:** 2026-12-20 (Sprint 00B)
**Status:** Approved founder decisions. These are target product capabilities, not claims about the current implementation.

This file is the source of truth for approved product direction. Later sprints may add decisions. They may not silently reverse these.

Sprint 00D adds delegated product leadership decisions OD-020 through OD-028. Those decisions define planning direction. They are not founder-approved master-specification decisions. The final master specification remains subject to the owner acceptance gate.

Sprint 00E accepts OD-020 through OD-028 as master specification planning direction. Their classification remains delegated until the founder explicitly confirms them. Sprint 00F presents those decisions for founder review. This review package does not mark them founder-approved.

## Founder approvals — 2026-12-20

On 2026-12-20 the founder approved:

- The 00E master specification as the project planning reference.
- OD-020 through OD-028. OD-026’s retirement-versus-gating implementation decision remains deferred until dependency analysis. Lucy must not use the legacy marketing email send-state path meanwhile.
- The proposed commercial release gates.
- Sprint 01 for research only.

These approvals do not authorize product implementation, branch switching, paid provider calls, message sending, content publishing, or deployment. The earlier delegated-decision history above is preserved.

## Sprint 01 acceptance and Sprint 02 authorization — 2026-12-20

Sprint 01 is accepted as a research baseline with documented evidence limitations. That acceptance does not validate competitor behavior behind inaccessible logins, complete a Messign user study, or approve a final design.

Sprint 02 is authorized for product architecture and experience mapping only. It does not authorize production UI, a final visual direction, application-code changes, or Sprint 03.

## Sprint 02 acceptance and Sprint 03 authorization — 2026-12-20

Sprint 02 is accepted as the product-architecture baseline for progression, subject to the founder’s review. That acceptance does not certify unverified functionality or resolve technical blockers.

Sprint 03 is authorized for user-research planning, task analysis, and journey mapping only. It does not authorize product implementation, a final interface design, participant contact, or Sprint 04.

## Sprint 04 authorization — 2026-12-20

The founder instruction begins Sprint 04. The approved roadmap title remains Information Architecture & Navigation. Sprint 03 outputs are used as input. This note does not add a separate Sprint 03 acceptance sentence, and it does not approve a navigation model. OD-027 remains a starting point only.

## Sprint 04 decision and Sprint 05 authorization — 2026-12-20

Model A is approved as the provisional information architecture for design exploration: Lucy Home, Projects, Library, Engagement, Social, and Insights, with Brand Hub, Connections, and Settings in secondary context. This is not approval of a final sidebar, production navigation, or capability launch.

Sprint 05 is authorized under the approved title Premium Design System. The authorization covers the design foundation only. It does not authorize production implementation, a selected visual direction, or Sprint 06.

## Sprint 06 authorization — 2026-12-20

The founder instruction begins Sprint 06 under the approved title Creative Directions & Visual Prototypes. Sprint 05 outputs are used as input. This note does not add a separate Sprint 05 acceptance sentence. Three prototype directions are submitted for owner visual review. No direction is selected. Sprint 07 must not start before that selection.

## Sprint 06 visual refinement — 2026-12-20

The owner reviewed the first Sprint 06 visual package and asked for a refinement stage. A, B, and C first screens were redesigned. A and C were then developed through editing and review. That working choice is not a founder selection. No direction is selected. Sprint 07 has not started.

## Sprint 06 direction selection — 2026-12-21

The founder selected **Artifact Desk** (`dir=desk`) as the creative and experience direction after reviewing the visual-authorship candidate from source `0edcfd14` and evidence `cc6bc041`. Directions A, B, and C remain comparison history. This decision supersedes earlier current-status statements that no direction had been selected; those statements remain accurate records of their earlier review gates.

This is a direction selection, **not final visual baseline approval**. The selected direction needs targeted visual refinement and final owner review. Sprint 07 remains unauthorized and has not started. This decision does not approve the prototype as production UI, authorize merging PR #162, alter application code, or resolve accessibility, provider, persistence, permission, or security gates.

## Sprint 06 visual treatment selection — 2026-12-21

The founder selected **Paper** as the visual surface treatment within the already selected Artifact Desk direction after reviewing the Paper/Ink static study (source `8b324c1b`, evidence in `evidence/sprint-06/refine/study/captures/`). Ink remains comparison evidence. This choice does not approve the study as a final visual baseline or select final production tokens.

Before Paper is integrated into the isolated interactive prototype, correct the two-option decision: a winter collection choice must resolve the bouquet-specific CTA without claiming catalog access; a one-bouquet choice may change the first line while keeping its CTA. Replace three repeated full-photo email previews with a full current artifact and compact, inspectable differences. Connect Lucy’s decision more directly to the selected line and edit the English/Turkish copy for naturalness. See [planning/SPRINT_06_PAPER_CORRECTION_BRIEF.md](./planning/SPRINT_06_PAPER_CORRECTION_BRIEF.md).

This authorizes scoped Sprint 06 visual-study corrections and isolated prototype refinement. It does not authorize Sprint 07, production application changes, PR merge, sending, publishing, or deployment. Final visual baseline approval remains an explicit later owner gate.

Sprint 00E also records a delegated commercial readiness decision: billing and complete team management are required for commercial production, and they must not delay UX research, visual design, prototyping, or internal product development. See [planning/COMMERCIAL_RELEASE_GATES.md](./planning/COMMERCIAL_RELEASE_GATES.md).

## Mandate

Lucy becomes the central AI-native customer engagement workspace. The redesign improves the authenticated product experience and preserves the existing technical infrastructure where it still serves the product.

This project is separate from the public Messign website redesign. The public website, its approved design decisions, localization architecture, functionality, and existing development roadmap stay unchanged.

The objective is a fundamental improvement of the authenticated experience. A visual reskin of the current dashboard is out of scope.

## Approved product principles

1. Lucy-first product architecture.
2. Intelligent workspace as the authenticated homepage.
3. Adaptive, task-specific interfaces.
4. Context-aware intelligent prompt composer.
5. Minimal and intelligent clarification questions.
6. Conversational and professional visual editing.
7. Proactive business intelligence.
8. Persistent brand intelligence.
9. Hybrid conversation and project organization.
10. Parallel task execution.
11. Role-based and permission-based personalization.
12. AI-guided onboarding.
13. Task-specific autonomy and execution permissions.
14. Abstract, premium Lucy visual identity.
15. Continuous learning from approved business data and user feedback.

## Target capability groups

The future Lucy experience organizes functionality around five user objectives.

### CREATE

Image generation, image editing, video generation, video editing, email design, Instagram posts, Instagram Stories, Instagram Reels, marketing copy, multichannel creative production.

### ENGAGE

Email campaigns, SMS campaigns, WhatsApp Business campaigns, web push notifications, website pop-ups, transactional communication, multichannel customer engagement.

### MANAGE

Social media management, content scheduling, publishing, unified inbox, direct messages, comment management, content library, projects and campaigns.

### AUTOMATE

Customer journeys, customer segmentation, behavioral triggers, automated replies, campaign automation, permission-controlled autonomous execution.

### UNDERSTAND

Customer intelligence, campaign analytics, revenue attribution, social media analytics, business performance, growth opportunities, proactive recommendations.

## Safety rules for this project

Until the owner approves a later sprint that explicitly authorizes implementation:

- Do not delete existing pages or components.
- Do not disable existing functionality.
- Do not modify production application behavior.
- Do not change existing API contracts.
- Do not modify database schemas or run migrations.
- Do not delete database records.
- Do not remove existing integrations.
- Do not rotate API keys or expose secrets.
- Do not generate paid AI content unnecessarily.
- Do not send campaigns or messages, or publish social content.
- Do not deploy to production.
- Do not modify the public website.

Sprint 00B additionally forbids committing or pushing without explicit authorization.

## Approval gates

- Only the owner can approve a sprint.
- Sprint 00B must not advance to Sprint 00C without explicit approval.
- Removing a navigation item never authorizes deleting the underlying functionality.
- Recommendations in Sprint 00B are proposals. They are not approved product decisions.

## Delegated product leadership decisions — Sprint 00D

Recorded 2026-12-20. Originally delegated planning direction. Founder-approved on 2026-12-20, with OD-026 retirement-versus-gating deferred until dependency analysis. These decisions do not authorize implementation, branch changes, or removal of existing functionality.

### OD-020 — Development baseline

Accept `main` at `a14b8875` as the recommended historical development baseline identified during the audit.

Before future implementation, verify the latest appropriate `main` commit and reconcile valuable functionality from the current feature branch. Do not lose existing feature-branch work.

Sprint 00D does not switch branches, merge, rebase, reset, or modify the working tree.

### OD-021 — Capability registry

Accept the 85-capability registry as the canonical planning input. Preserve capability identifiers, implementation statuses, and evidence levels.

Expand the registry only where a genuine omission or necessary capability decomposition is identified.

### OD-022 — Architecture direction

Select Option C: Incremental Workspace Architecture.

Introduce the future Lucy experience progressively through controlled capability interfaces, reusable services, and durable workspace infrastructure. Do not require a complete backend rewrite. One Lucy user experience does not require one monolithic backend.

### OD-023 — Web push execution

Web push must participate in centralized execution safety controls. Applicable send-mode restrictions, tenant ownership, consent, authorization, approval, and audit requirements must be enforced before Lucy can execute push campaigns.

Technical semantics are defined in a later architecture phase. Current push behavior is unchanged by this decision.

### OD-024 — Email Studio permissions

Do not require administrator status for ordinary content creation. Use operation-specific authorization. Distinguish generate, edit, save draft, manage templates, publish templates, approve campaigns, schedule campaigns, and execute campaigns. Apply least privilege.

### OD-025 — Instagram approval

All Instagram publishing paths exposed through Lucy must enforce the appropriate approval policy. Direct publishing must not bypass controls enforced by calendar publishing. Do not expose external publishing capabilities until the relevant safeguards are implemented and verified.

### OD-026 — Legacy marketing email

The legacy marketing email send-state path must not become part of the new Lucy execution architecture without remediation. Prefer controlled retirement after dependency analysis and safe migration. If retirement is not appropriate, bring the path under the applicable centralized execution controls. Preserve existing functionality until a future implementation decision authorizes changes.

### OD-027 — Navigation

Accept the provisional navigation as a starting point for future information architecture research.

Primary: Lucy, Projects, Library, Engagement, Social, Insights.

Secondary: Brand Hub, Connections, Settings.

This is not a final sidebar design. Existing operational interfaces must remain accessible until their replacement or consolidation is verified.

### OD-028 — Product expansion

Preserve the complete approved product vision. Do not automatically defer every missing capability to a distant expansion phase. Separate strategic product priority, implementation dependency, development sequence, and release readiness.

## Relationship to earlier product decisions

Earlier accepted ADRs remain in force for the current system, including the send gate (ADR-004), tenant isolation (ADR-002, ADR-017), the AI boundary (ADR-009), and the one Lucy page (ADR-016). Where current code has drifted from an ADR, the audit records the drift. The ADR is not rewritten by this project unless the owner later approves a change.

## Sprint 06 visual baseline and Sprint 07 design authorization — 2026-12-29

After the final Artifact Desk / Paper EN/TR Home, Editor and Review package was presented, the founder replied “devam” to the explicit proposal to accept this visual baseline and begin Sprint 07. Record this as approval of the **Sprint 06 visual direction baseline** and authorization for **Sprint 07 Lucy Home design and isolated prototyping**. The known prototype limits remain: physical devices, native screen reader, real browser zoom, independent comprehension and representative tenant creative material were not verified. This approval is not production UI acceptance, permission or persistence verification, a PR merge, channel execution, or deployment. Later Sprint 07 owner approval remains a separate gate.

## Sprint 07 visual baseline and Sprint 08 design authorization — 2026-12-29

After the refined Lucy Home review, the founder replied “ok devam” to the proposed continuation. Record Sprint 07's Artifact Desk / Paper Home as a **design baseline** and authorize Sprint 08 Intelligent Composer & Conversation design in an isolated prototype. This does not approve production UI, tenant persistence, operational permissions, PR merge, external execution or release. Physical-device, native screen-reader, real zoom, representative tenant content and participant comprehension remain later gates. Sprint 08 visual approval is separate.

## Sprint 08 design baseline and Sprint 09 design authorization — 2026-12-29

After the Sprint 08 EN/TR composer visual review and its explicit open design gate, the founder replied “Devam”. Record the fixed-fixture composer and conversation as a **design baseline for progression** and authorize Sprint 09 Adaptive Workspace Architecture design in an isolated prototype. This is not approval of arbitrary AI behavior, tenant-safe persistence, editor integration, production UI, PR merge or external execution. Native accessibility, devices, real zoom, tenant content and user comprehension remain open. Sprint 09 visual acceptance is separate.

## Sprint 09 design baseline and Sprint 10 design authorization — 2026-12-29

After the Sprint 09 EN/TR adaptive workspace visual review, the founder replied “Devam”. Record the two-task adaptive study as a **design baseline for progression** and authorize Sprint 10 Creative Studios & Editors design in an isolated prototype. This does not approve production editor integration, tenant persistence, image or video editing, publishing, PR merge or release. Sprint 10 visual approval remains a separate gate.

## Sprint 10 design baseline and Sprint 11 design authorization — 2026-12-29

After the Sprint 10 EN/TR Creative Studios visual review, the founder replied “Devam”. Record the four-artifact study as a **design baseline for progression** and authorize Sprint 11 Engagement & Social Management design in an isolated prototype. This does not approve production editor integration, tenant persistence, a real image or video editor, channel publishing, send, PR merge or release. Sprint 11 owner visual approval remains separate.

## Sprint 11 design baseline and Sprint 12 design authorization — 2026-12-30

After the Sprint 11 EN/TR engagement and social visual review, the founder replied “Devam”. Record Sprint 11 as a **design baseline for progression** and authorize Sprint 12 Brand Intelligence, Projects and Personalization in an isolated prototype. This does not approve production engagement execution, tenant records, role authorization, PR merge or release. Sprint 12 visual acceptance remains a separate gate.
