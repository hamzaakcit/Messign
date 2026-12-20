# Sprint delivery contracts

**Sprint:** 00E
**Status:** Actionable contracts for the preserved Sprint 00–14 roadmap. No deadlines.

Each sprint needs explicit owner authorization before it starts. Complex sprints may use sub-sprints. No sprint is accepted merely because its documents exist.

## Sprint 00 — Product Discovery and Platform Audit

- Objective: Establish vision, audit, inventory, scope, and this specification.
- Inputs: Founder mandate.
- Scope: 00A through 00F documentation.
- Exclusions: Implementation, public website, Sprint 01 research execution during 00E.
- Technical prerequisites: None for documentation.
- Design prerequisites: None.
- Deliverables: Audit, planning, scope, and master specification packages.
- Evidence: Audit screenshots and source citations.
- Testing: None beyond audit verification already recorded.
- Acceptance: Owner review of 00E, then 00F acceptance.
- Owner approval: Required for 00F.
- Dependencies: None.
- Sub-sprints: 00A–00F.
- Rollback: Documentation only.

## Sprint 01 — Deep Competitive Research

- Objective: Research transferable principles.
- Inputs: MASTER_SPEC, [SPRINT_01_RESEARCH_PLAN.md](./SPRINT_01_RESEARCH_PLAN.md).
- Scope: Named product categories and evaluation dimensions.
- Exclusions: Visual copying, fabricated capabilities, implementation.
- Technical prerequisites: None.
- Design prerequisites: 00F authorization.
- Deliverables: Research report and evidence index.
- Evidence: Screenshots or reliable source references.
- Testing: Not applicable.
- Acceptance: Findings tied to Messign decisions; unverified claims labeled.
- Owner approval: Required to start and to accept.
- Dependencies: 00F.
- Sub-sprints: AI, creative, productivity, engagement.
- Rollback: Not applicable.

## Sprint 02 — Product Architecture and Feature Mapping

- Objective: Map approved capabilities onto Option C architecture.
- Inputs: Registry, dependency graph, guardrails.
- Scope: Capability interfaces and service reuse map.
- Exclusions: Schema finalization, implementation.
- Technical prerequisites: Blocker register.
- Design prerequisites: Sprint 01 findings if available; 00F if 02 follows 01.
- Deliverables: Architecture map.
- Evidence: Source references to reused services.
- Testing: Not applicable.
- Acceptance: Every P0 capability has an architecture home.
- Owner approval: Required.
- Dependencies: 00E, 01.
- Sub-sprints: Lucy, creative, engagement, workspace.
- Rollback: Not applicable.

## Sprint 03 — User Psychology and User Journeys

- Objective: Validate or revise provisional personas and journeys.
- Inputs: Personas, 18 journeys, Sprint 01.
- Scope: Research hypotheses and journey refinements.
- Exclusions: Treating 00D personas as validated research.
- Technical prerequisites: None.
- Design prerequisites: Sprint 01.
- Deliverables: Research findings and journey updates through change control if scope changes.
- Evidence: Research notes.
- Testing: Not applicable.
- Acceptance: Journeys remain traceable to capabilities.
- Owner approval: Required.
- Dependencies: 01.
- Sub-sprints: By persona group.
- Rollback: Preserve prior journey document.

## Sprint 04 — Information Architecture and Navigation

- Objective: Turn OD-027 into researched IA.
- Inputs: Operational interface scope, provisional navigation.
- Scope: IA, labels, access paths.
- Exclusions: Route removal, final visual sidebar.
- Technical prerequisites: None for IA research.
- Design prerequisites: Sprints 01 and 03.
- Deliverables: IA proposal.
- Evidence: Journey-to-navigation map.
- Testing: Not applicable.
- Acceptance: Independent operational access preserved.
- Owner approval: Required.
- Dependencies: 03.
- Sub-sprints: Primary and secondary navigation.
- Rollback: Current routes remain.

## Sprint 05 — Premium Design System

- Objective: Define authenticated visual system.
- Inputs: Design quality charter, Sprint 01 and 04.
- Scope: Tokens, type, components, motion limits.
- Exclusions: Marketing-site layout copy, production implementation.
- Technical prerequisites: None.
- Design prerequisites: 01, 04.
- Deliverables: Design system.
- Evidence: Component specimens.
- Testing: Accessibility review of specimens.
- Acceptance: Charter compliance.
- Owner approval: Required.
- Dependencies: 04.
- Sub-sprints: Foundations and components.
- Rollback: Not applicable.

## Sprint 06 — Creative Directions and Visual Prototypes

- Objective: Produce and select a visual direction.
- Inputs: Design system, visual approval protocol.
- Scope: At least three original directions and prototypes.
- Exclusions: Production implementation, minor color variants as directions.
- Technical prerequisites: None for prototypes.
- Design prerequisites: 05.
- Deliverables: Directions, prototypes, owner selection.
- Evidence: Desktop and mobile captures.
- Testing: Accessibility assessment.
- Acceptance: Owner selects one direction.
- Owner approval: Required.
- Dependencies: 05.
- Sub-sprints: One per direction, then refinement.
- Rollback: Preserve unselected directions as history.

## Sprint 07 — Lucy Home Experience

- Objective: Design the Lucy homepage.
- Inputs: [LUCY_HOME_DESIGN_BRIEF.md](./LUCY_HOME_DESIGN_BRIEF.md), selected direction.
- Scope: Home experience design.
- Exclusions: Dashboard-first home, production release without foundation.
- Technical prerequisites: Persistence contracts for production release.
- Design prerequisites: 06.
- Deliverables: Home design and prototype.
- Evidence: Role variants and viewports.
- Testing: Prototype review.
- Acceptance: Brief success criteria.
- Owner approval: Required.
- Dependencies: 06, Track B for production.
- Sub-sprints: Design and later implementation.
- Rollback: Current `/marketing` remains.

## Sprint 08 — Intelligent Composer and Conversation

- Objective: Design and later implement persistent conversation and composer.
- Inputs: Composer brief, LUCY-005, LUCY-006.
- Scope: Conversation and composer.
- Exclusions: External execution tools.
- Technical prerequisites: Tenant-safe persistence and permissions for production.
- Design prerequisites: 06, 07.
- Deliverables: Composer design; later persistence implementation when authorized.
- Evidence: Recovery tests and visual states.
- Testing: Persistence and clarification tests.
- Acceptance: Thread recovery and simple default composer.
- Owner approval: Required.
- Dependencies: 07, Track B.
- Sub-sprints: Design, persistence, composer.
- Rollback: Current Lucy routes remain.

## Sprint 09 — Adaptive Workspace Architecture

- Objective: Design and later implement adaptive workspace continuity.
- Inputs: Workspace brief, continuity requirements.
- Scope: Modes, isolation, recovery.
- Exclusions: Final layout in the brief stage.
- Technical prerequisites: Workspace identity and editor isolation for production.
- Design prerequisites: 06–08.
- Deliverables: Workspace architecture and prototype.
- Evidence: Parallel workspace and recovery tests.
- Testing: Isolation and unsaved-change tests.
- Acceptance: Mode change does not lose work.
- Owner approval: Required.
- Dependencies: 08.
- Sub-sprints: Modes and isolation.
- Rollback: Independent editors remain.

## Sprint 10 — Creative Studios and Editors

- Objective: Integrate and design creative editors.
- Inputs: Editor reuse strategy, CREATE capabilities.
- Scope: Email, image, video, social creative.
- Exclusions: Claiming missing editors operational before they exist.
- Technical prerequisites: Artifact versions, scoped editor state, Unlayer constraints.
- Design prerequisites: 06, 09.
- Deliverables: Editor designs and later integration.
- Evidence: Version restore and viewport captures.
- Testing: Editor isolation and recovery.
- Acceptance: Saved edit reopens.
- Owner approval: Required.
- Dependencies: 09.
- Sub-sprints: Email, image, video, social creative.
- Rollback: Independent Email Studio remains.

## Sprint 11 — Engagement and Social Management

- Objective: Integrate engagement and social operations.
- Inputs: Channel scope, operational interfaces.
- Scope: Campaigns, journeys access, social, inbox later in the same sprint family.
- Exclusions: Unverified channels presented as operational.
- Technical prerequisites: Approval, consent, send-mode, provider verification.
- Design prerequisites: 04, 06.
- Deliverables: Engagement and social designs and later integration.
- Evidence: Permission and approval tests.
- Testing: External execution safety.
- Acceptance: Draft, approval, and execution remain distinct.
- Owner approval: Required.
- Dependencies: 09, Track B.
- Sub-sprints: Email, WhatsApp, push, social, inbox.
- Rollback: Current engage tabs remain.

## Sprint 12 — Brand Intelligence, Projects and Personalization

- Objective: Brand Hub, projects, and personalization.
- Inputs: Brand scope, PROJECT-001.
- Scope: Brand, projects, role-aware personalization.
- Exclusions: Automated learning without user control.
- Technical prerequisites: Tenant brand records and project identity.
- Design prerequisites: 06, 07.
- Deliverables: Brand and project designs and later integration.
- Evidence: Tenant isolation of brand records.
- Testing: Brand correction and project recovery.
- Acceptance: Confirmed facts stay distinct from suggestions.
- Owner approval: Required.
- Dependencies: 08, 09.
- Sub-sprints: Brand, projects, personalization.
- Rollback: Existing brand profile remains.

## Sprint 13 — Frontend Integration and Quality Engineering

- Objective: Integrate approved experience with foundations and test it.
- Inputs: Prior sprint outputs, quality strategy.
- Scope: Integration and quality engineering.
- Exclusions: Production release.
- Technical prerequisites: Track B gates for included features.
- Design prerequisites: Approved visual baseline.
- Deliverables: Integrated build and test evidence.
- Evidence: Test reports and visual evidence standard.
- Testing: Full quality strategy for included scope.
- Acceptance: Included capabilities meet acceptance criteria.
- Owner approval: Required.
- Dependencies: 07–12.
- Sub-sprints: By release layer.
- Rollback: Feature flags or retained current routes.

## Sprint 14 — Final Quality Gate and Production Release

- Objective: Decide release readiness.
- Inputs: Sprint 13 evidence, commercial gates, blocker register.
- Scope: Quality gate and authorized release only.
- Exclusions: Release with open execution blockers.
- Technical prerequisites: Pilot or production gate as authorized.
- Design prerequisites: Approved visual baseline.
- Deliverables: Release recommendation.
- Evidence: E4 where a live channel is claimed, full test evidence.
- Testing: Release acceptance suite.
- Acceptance: Owner release decision.
- Owner approval: Required.
- Dependencies: 13.
- Sub-sprints: Preview, internal, pilot, production.
- Rollback: Documented rollback to previous release.

## Roadmap preservation

Sprint titles and order remain those in [MASTER_ROADMAP.md](../MASTER_ROADMAP.md). These contracts add execution detail. They do not add deadlines.
