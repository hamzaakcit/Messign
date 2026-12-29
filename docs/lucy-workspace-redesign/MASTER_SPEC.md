# Master specification

**Project:** Lucy Workspace Redesign
**Status:** Founder-approved on 2026-12-20 as the project planning reference. Sprint 01 is accepted as a research baseline with documented evidence limitations. Sprint 02 is accepted as the product-architecture baseline for progression. Sprint 03 journey planning was used as input. Model A is the provisional information architecture for design exploration. Sprint 06 Creative Directions & Visual Prototypes selected Artifact Desk as the creative and experience direction and Paper as its visual surface treatment on 2026-12-21. The refined visual direction baseline was accepted on 2026-12-29, and Sprint 07 Lucy Home design is authorized. This is not a final sidebar. This approval does not certify implementation readiness or resolve technical blockers. OD-020 through OD-028 are founder-approved, with OD-026 retirement-versus-gating deferred until dependency analysis.
**Authority:** This file is the authoritative reference for later research, design, engineering, and quality sprints after owner review. It does not authorize implementation.
**Decisions:** [OWNER_DECISIONS.md](./OWNER_DECISIONS.md)
**Roadmap:** [MASTER_ROADMAP.md](./MASTER_ROADMAP.md)
**Execution:** [planning/MASTER_EXECUTION_BLUEPRINT.md](./planning/MASTER_EXECUTION_BLUEPRINT.md)

Detailed contracts stay in the linked documents. This specification consolidates them. It does not replace their evidence.

## 1. Product vision

Lucy becomes the central AI-native customer engagement workspace. The redesign improves the authenticated product and preserves existing technical infrastructure where it still serves the product. A visual reskin of the current dashboard is out of scope.

## 2. Product positioning

Messign Engage is an AI-native Customer Engagement Workspace. Lucy is the primary product experience. Lucy is the environment in which a user understands the business, creates and edits marketing work, manages customer engagement, runs approved campaigns, handles social operations, automates workflows, reads performance, and resumes unfinished work.

Lucy is one product identity. See [planning/FINAL_PRODUCT_SCOPE.md](./planning/FINAL_PRODUCT_SCOPE.md).

## 3. Product principles

Founder-approved principles are in [OWNER_DECISIONS.md](./OWNER_DECISIONS.md).

Sprint 00E experience principles:

- Lucy First.
- Adaptive by Intent.
- Persistent by Design.
- One Coherent Experience.
- Professional Control.
- Progressive Disclosure.
- Context Awareness.
- Transparent Execution.
- Reuse First.
- Premium Craft.

Design quality rules are in [planning/DESIGN_QUALITY_CHARTER.md](./planning/DESIGN_QUALITY_CHARTER.md).

## 4. Founder decisions

Approved founder mandate, principles, and capability groups remain in [OWNER_DECISIONS.md](./OWNER_DECISIONS.md). Those decisions describe the target product. They do not describe the current implementation.

## 5. Delegated product leadership decisions

OD-020 through OD-028 are accepted as master specification planning direction. They remain classified as delegated product leadership decisions until the founder acceptance gate in Sprint 00F.

- OD-020: `main` @ `a14b8875` is the recommended historical baseline. Verify the latest appropriate `main` before implementation and reconcile feature-branch work.
- OD-021: the capability registry is the planning input. Current count is 91 after documented 00D additions.
- OD-022: Option C, Incremental Workspace Architecture.
- OD-023: web push must join centralized execution controls before Lucy execution.
- OD-024: Email Studio uses operation-specific authorization.
- OD-025: Lucy Instagram publishing stays blocked until approval matches calendar publishing.
- OD-026: legacy marketing email send-state stays out of Lucy execution until retirement or gating.
- OD-027: provisional navigation is an information-architecture starting point only.
- OD-028: strategic priority, dependency, sequence, and release readiness stay separate.

Sprint 00E commercial readiness decision: billing and complete team management are required for commercial production. They must not delay UX research, visual design, prototyping, or internal product development. See [planning/COMMERCIAL_RELEASE_GATES.md](./planning/COMMERCIAL_RELEASE_GATES.md).

## 6. Product scope

The accepted planning baseline is the 00D scope: 9 pillars, 91 capabilities, 22 conceptual Lucy tools, 9 provisional personas, 18 journeys, and 5 release layers. See [planning/FINAL_PRODUCT_SCOPE.md](./planning/FINAL_PRODUCT_SCOPE.md) and [planning/PRODUCT_SCOPE_BOUNDARIES.md](./planning/PRODUCT_SCOPE_BOUNDARIES.md).

## 7. Product pillars

Pillar ownership is in [planning/PRODUCT_PILLAR_MAP.md](./planning/PRODUCT_PILLAR_MAP.md). Each capability has one primary pillar.

## 8. Capability registry references

Canonical registry: [planning/MASTER_CAPABILITY_REGISTRY.md](./planning/MASTER_CAPABILITY_REGISTRY.md).

Accepted counts:

| Status | Count |
|---|---|
| verified | 15 |
| implemented-unverified | 19 |
| partial | 33 |
| missing | 16 |
| proposed | 8 |
| Total | 91 |

Strategic priorities: P0 24, P1 55, P2 9, P3 3. Four-field priorities are in [planning/CAPABILITY_PRIORITY_MATRIX.md](./planning/CAPABILITY_PRIORITY_MATRIX.md).

Contracts: [planning/PRODUCT_CAPABILITY_CONTRACTS.md](./planning/PRODUCT_CAPABILITY_CONTRACTS.md).
Tools: [planning/LUCY_TOOL_CAPABILITY_REGISTRY.md](./planning/LUCY_TOOL_CAPABILITY_REGISTRY.md).
Traceability: [planning/REQUIREMENTS_TRACEABILITY_MATRIX.md](./planning/REQUIREMENTS_TRACEABILITY_MATRIX.md).

## 9. User personas

Nine provisional personas are in [planning/PRODUCT_PERSONAS.md](./planning/PRODUCT_PERSONAS.md). They are hypotheses, not validated research.

## 10. Core user journeys

Eighteen target journeys are in [planning/CORE_USER_JOURNEYS.md](./planning/CORE_USER_JOURNEYS.md).

## 11. Lucy experience contract

[planning/LUCY_EXPERIENCE_CONTRACT.md](./planning/LUCY_EXPERIENCE_CONTRACT.md). Unavailable or unverified functionality must not be presented as operational.

## 12. Adaptive workspace requirements

Modes and transitions: [planning/ADAPTIVE_WORKSPACE_MAPPING.md](./planning/ADAPTIVE_WORKSPACE_MAPPING.md).
Future design brief: [planning/ADAPTIVE_WORKSPACE_DESIGN_BRIEF.md](./planning/ADAPTIVE_WORKSPACE_DESIGN_BRIEF.md).

## 13. Persistent workspace requirements

Domain model: [planning/WORKSPACE_DOMAIN_MODEL.md](./planning/WORKSPACE_DOMAIN_MODEL.md).
Continuity: [planning/WORKSPACE_CONTINUITY_REQUIREMENTS.md](./planning/WORKSPACE_CONTINUITY_REQUIREMENTS.md).

Important work must survive refresh, logout, browser closure, and session change. Browser memory and `sessionStorage` are not sufficient.

## 14. Creative studio requirements

Creative capabilities are CREATE-001 through CREATE-012, plus PROJECT-003. Reuse strategy: [planning/EDITOR_REUSE_STRATEGY.md](./planning/EDITOR_REUSE_STRATEGY.md). Image editing and video editing are strategic P1 and currently missing.

## 15. Engagement requirements

Channel scope: [planning/CHANNEL_PRODUCT_SCOPE.md](./planning/CHANNEL_PRODUCT_SCOPE.md). No channel is fully operational. Draft, approval, schedule, and execution stay distinct.

## 16. Social intelligence requirements

Social capabilities include calendar, Instagram publishing, connections, inbox, direct messages, comments, Facebook, and social analytics. Lucy publishing stays blocked until OD-025 safeguards exist.

## 17. Customer intelligence requirements

Customers, segments, consent history, and customer insight remain independently accessible. Personal data stays out of model prompts.

## 18. Automation requirements

Journeys, triggers, campaign automation, monitoring, and later permission-controlled autonomy. Activation stays separate from draft save. See AUTOMATE-001 through AUTOMATE-008.

## 19. Business intelligence requirements

Campaign, website, social, business, revenue, growth, recommendation, and predictive capabilities. Predictions appear only when data supports them, with uncertainty disclosed.

## 20. Brand intelligence requirements

[planning/BRAND_INTELLIGENCE_SCOPE.md](./planning/BRAND_INTELLIGENCE_SCOPE.md). Confirmed brand facts stay distinct from inferred suggestions.

## 21. Workspace management requirements

Projects, library, artifacts, versions, tasks, connections, roles, settings, team management, and billing. Billing and complete team management are commercial-production requirements. See [planning/COMMERCIAL_RELEASE_GATES.md](./planning/COMMERCIAL_RELEASE_GATES.md).

## 22. Independent operational interfaces

[planning/OPERATIONAL_INTERFACE_SCOPE.md](./planning/OPERATIONAL_INTERFACE_SCOPE.md). Users are not forced to perform every operational task through conversation. No route is removed by this specification.

## 23. Information architecture principles

OD-027 provisional navigation was the starting point for Sprint 04. Model A is now the provisional information architecture for design exploration. It is not a final sidebar. Existing operational interfaces remain accessible until replacement or consolidation is verified.

Primary starting point: Lucy, Projects, Library, Engagement, Social, Insights.
Secondary starting point: Brand Hub, Connections, Settings.

## 24. Design principles

[planning/DESIGN_QUALITY_CHARTER.md](./planning/DESIGN_QUALITY_CHARTER.md). Sprint 00E did not select a color palette, typography system, or layout concept. Sprint 06 has now selected Artifact Desk (`dir=desk`) as the creative and experience direction and Paper as its visual treatment, subject to corrections and final visual baseline approval. Do not copy marketing-site layouts into the authenticated application.

## 25. Localization requirements

English first. Turkish second. The architecture must remain able to add languages. Public website localization stays unchanged. Future evidence captures English and Turkish where relevant.

## 26. Accessibility requirements

Future target: WCAG 2.2 AA for authenticated Lucy and operational interfaces. This target is not claimed as achieved. See [planning/NON_FUNCTIONAL_REQUIREMENTS.md](./planning/NON_FUNCTIONAL_REQUIREMENTS.md).

## 27. Performance requirements

Future targets are in [planning/NON_FUNCTIONAL_REQUIREMENTS.md](./planning/NON_FUNCTIONAL_REQUIREMENTS.md). They are not claimed as achieved.

## 28. Security requirements

Tenant isolation, organization isolation, connected-account ownership, secret non-disclosure, prompt privacy, audit logging, and send-mode controls. Current findings remain in [audit/SECURITY_CLOSURE_REPORT.md](./audit/SECURITY_CLOSURE_REPORT.md) and [planning/TECHNICAL_BLOCKER_REGISTER.md](./planning/TECHNICAL_BLOCKER_REGISTER.md).

## 29. Authorization and approval requirements

[planning/PERMISSION_AND_APPROVAL_MATRIX.md](./planning/PERMISSION_AND_APPROVAL_MATRIX.md). OD-024 requires operation-specific authorization. Draft, approval, schedule, and execution remain separate. Lucy external execution stays blocked where safeguards are missing.

## 30. Data durability requirements

Conversations, projects, tasks, artifacts, versions, approvals, and executions need durable identity and recovery. See section 13. No physical schema is finalized here.

## 31. Commercial readiness requirements

[planning/COMMERCIAL_RELEASE_GATES.md](./planning/COMMERCIAL_RELEASE_GATES.md) and [planning/COMMERCIAL_READINESS_REQUIREMENTS.md](./planning/COMMERCIAL_READINESS_REQUIREMENTS.md). Usage accounting and quota foundations must exist before unrestricted costly AI generation or channel execution.

## 32. Technical architecture constraints

Option C. Tenant Lucy stays on the engage boundary. Guardrails: [planning/MASTER_EXECUTION_BLUEPRINT.md](./planning/MASTER_EXECUTION_BLUEPRINT.md). No physical schema, API endpoint, or speculative infrastructure is introduced by this sprint.

## 33. Release architecture

[planning/RELEASE_ARCHITECTURE.md](./planning/RELEASE_ARCHITECTURE.md). Layers: Foundation, Core, Integration, Expansion, Intelligence. Later release does not remove a capability from the final product.

## 34. Quality assurance requirements

[planning/QUALITY_ENGINEERING_STRATEGY.md](./planning/QUALITY_ENGINEERING_STRATEGY.md) and [planning/VISUAL_EVIDENCE_STANDARD.md](./planning/VISUAL_EVIDENCE_STANDARD.md). Screenshots alone are not proof of functional correctness.

## 35. Explicit scope exclusions

Public website redesign. Generic Company-OS expansion. A second product identity beside Lucy. Production deployment in the current documentation sprints. See [planning/PRODUCT_SCOPE_BOUNDARIES.md](./planning/PRODUCT_SCOPE_BOUNDARIES.md).

## 36. Known blockers and limitations

[planning/TECHNICAL_BLOCKER_REGISTER.md](./planning/TECHNICAL_BLOCKER_REGISTER.md). No blocker is resolved by documentation alone.

## 37. Owner approval gates

[planning/PROJECT_GOVERNANCE.md](./planning/PROJECT_GOVERNANCE.md). A sprint is not accepted merely because documentation is complete. Sprint 00F is the founder acceptance gate for this specification. Sprint 00E does not start Sprint 00F or Sprint 01.

## 38. Change management protocol

[planning/CHANGE_CONTROL_PROTOCOL.md](./planning/CHANGE_CONTROL_PROTOCOL.md). Approved requirements are not silently rewritten.

## Decision classes

| Class | Status |
|---|---|
| Founder vision and principles | Approved |
| OD-020 through OD-028 | Delegated planning direction, awaiting Sprint 00F |
| Sprint 00E commercial readiness decision | Delegated planning direction, awaiting Sprint 00F |
| Sprint 06 visual direction | Artifact Desk / Paper accepted as design baseline on 2026-12-29; prototype limits carried forward |
| Later schema decisions | Not made |

## Non-goals for the current phase

- No redesign implementation.
- No public website changes.
- No production deployment.
- No schema changes.
- No Sprint 01 research execution.
