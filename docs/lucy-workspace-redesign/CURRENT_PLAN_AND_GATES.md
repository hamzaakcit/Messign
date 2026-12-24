# Current plan and decision gates

**As of:** 2026-12-24 (Europe/Istanbul)  
**Project:** Messign Engage · Lucy Workspace Redesign  
**Authority:** [MASTER_SPEC.md](./MASTER_SPEC.md), [MASTER_ROADMAP.md](./MASTER_ROADMAP.md), [OWNER_DECISIONS.md](./OWNER_DECISIONS.md), and [sprint contracts](./planning/SPRINT_DELIVERY_CONTRACTS.md). This is a living status companion, not a change to those decisions.

**Repository access:** The repository is private. [Private review workflow](./evidence/sprint-06/refine/study/decision-desk/PRIVATE_REPO_REVIEW.md) documents authenticated evidence and local prototype preview. This changes access, not product scope or the visual gate.

## Exact position

Sprint **06 — Creative Directions & Visual Prototypes** is in progress. Three original directions were produced; the founder chose **Artifact Desk**, then **Paper** as its surface treatment. That settles the direction, not the final visual baseline. The founder rejected later small Folio/Air adjustments as below the quality bar. Two subsequent composition studies were rejected internally. The current prototype and older captures are exploration history, not an approved implementation template.

Sprint **07 has not started**. PR [#162](https://github.com/hamzaakcit/Messign/pull/162) is open and unmerged. No Lucy production UI, schema, route, integration, send, publish, or deployment was changed by the current visual work. Separate draft PR [#163](https://github.com/hamzaakcit/Messign/pull/163) addresses inherited `xlsx` audit findings but is not part of the visual decision.

| Stage | Current state | What is still needed |
| --- | --- | --- |
| 00 · Discovery, audit, scope, specification | Founder planning baseline accepted, with documented audit limits | Verify latest implementation baseline before coding |
| 01 · Competitive research | Research baseline accepted | No logged-in competitor or Messign participant study was proven |
| 02 · Product architecture | Architecture baseline accepted | Production contracts and implementation still needed |
| 03 · Psychology and journeys | Provisional roles and journeys documented | Participant validation remains open |
| 04 · IA and navigation | Model A provisional for exploration | Final sidebar/route behavior not approved |
| 05 · Premium design system | Foundation and specimens available | Final product visual language depends on 06 |
| **06 · Creative directions** | **Artifact Desk + Paper selected; final visual baseline open** | Product-grounded, coherent EN/TR evidence and owner visual acceptance |
| 07–14 | Not started | Their individual gates below |

**Decision Desk checkpoint:** [Source-matched internal review](./evidence/sprint-06/refine/study/decision-desk/DECISION_DESK_REVIEW.md) retained Dossier as a working study candidate and rejected Sequence. The final visual baseline is still open; a finished asset and credible record inspection are the next design work. This is not Sprint 07 authorization.

## Immediate Sprint 06 work

The [product-grounded visual brief](./evidence/sprint-06/refine/PRODUCT_GROUNDED_NEXT_PASS.md) uses three audited tenant surfaces: Email Studio's empty start, customer consent/message trail, and an opened cart journey version. A new email draft and a proposed journey version are **prototype concepts**; the screenshots do not establish that Lucy generates, persists, or activates them.

1. Develop two genuinely different compositions **within Artifact Desk/Paper**, across returning Home, focused editing, and material-change review. Include a second work object, a journey-version proposal, so the home does not rely solely on the Lilyana campaign.
2. Render the same coherent task in EN/TR at desktop, 390 px and 320 px; include a photograph/wordmark-hidden case. Validate the fixture's audience, consent, copy, version, and outcome statements before rendering.
3. Critique visual authorship, first-screen comprehension, mobile density, continuity, and permission clarity. Reject weak studies internally; passing layout or smoke checks is insufficient.
4. For the candidate that survives critique, test keyboard path, reflow/200% zoom, contrast, reduced motion, and screen reader where available. Label physical-device and participant evidence accurately.
5. Ask the owner to accept or reject the **final Sprint 06 visual baseline**. Only after that gate may Sprint 07 be authorized. The selected direction itself is already decided.

## Remaining sprint map

| Sprint | Product question and deliverable | Evidence/acceptance focus | Major dependency or boundary |
| --- | --- | --- | --- |
| **07 · Lucy Home Experience** | How does a returning user resume work or start a new task? Design Home, active tasks, projects, contextual opportunities, role-aware actions, and direct record access. | EN/TR role and viewport prototypes; a user can identify unfinished work, resume it, or start a task without a dashboard wall. | Requires 06 visual baseline. Production Home needs durable task/artifact and permission contracts; current `/marketing` remains as rollback. |
| **08 · Intelligent Composer & Conversation** | Simple natural-language entry, relevant authorized context, clarification, voice/attachments, progress, failure and recovery. Design first, then implement persistence when separately authorized. | A draft is saved before success is claimed; thread reopens after refresh/login; another tenant cannot read it; ordinary user need not choose model/provider. | Tenant-safe conversation persistence and operation-specific Lucy permissions. No external execution tools in this sprint's composer scope. |
| **09 · Adaptive Workspace Architecture** | Move between conversation and task-appropriate canvas/editor without losing identity, selected artifact, unsaved edits, or parallel work. | Two workspaces stay independent; refresh restores mode and last saved artifact; mobile can choose full-screen editor when split view is too narrow. | Durable workspace identity, artifact-id handoff, isolated editor state. Current Email Studio singleton and sessionStorage handoff must be resolved before embedding. |
| **10 · Creative Studios & Editors** | Integrate Email Studio; design and stage image, video, and social creative editors. Preserve versions, editing and restore. | Saved edit reopens; editor instances do not share state; width and Unlayer behavior are tested. | Artifact/version model and 09 isolation. Image/video editors are missing today and must remain labeled as future until built and verified. |
| **11 · Engagement & Social Management** | Bring campaigns, journeys, channel operations and social work into Lucy while retaining direct operational records. Inbox is a later sub-sprint in this family. | Draft, review, approval, schedule, and execution are separate; permission, consent and refusal reasons are visible; external actions are audited. | Instagram approval consistency; push send-mode controls; legacy email path decision; E4 provider evidence for any live channel claim. Do not present inbox, live SMS or unverified publish as ready. |
| **12 · Brand Intelligence, Projects & Personalization** | Brand Hub with confirmed facts versus suggestions; durable projects; role-aware experience. | Users can inspect/correct/remove brand facts; a project reopens; tenant boundaries hold. | Tenant brand records and project identity; no uncontrolled automatic learning. |
| **13 · Frontend Integration & Quality Engineering** | Integrate only approved designs and technically eligible capabilities into the authenticated app. | Full functional, visual, accessibility, localization, security, isolation, recovery, performance and regression evidence for included scope. | Track B gates for each feature; retain existing routes or feature flags for rollback. This sprint is not production release. |
| **14 · Final Quality Gate & Production Release** | Decide the eligible release level and whether to ship. | Technical Preview → Internal → Customer Pilot → Commercial Production each has distinct evidence; live claims need E4 receipts; owner makes the release decision. | No release with open execution blockers. Billing, complete team management, usage, quotas, monitoring, audit, privacy and retention are commercial-production requirements, not blockers to current design work. |

## Cross-sprint technical critical path

- **Before implementation:** verify the latest appropriate `main`, reconcile feature-branch Email Studio and reel work, and repair reproducible tenant seed. Historical SHA `a14b8875` is not a substitute for a fresh baseline review.
- **Before production Lucy Home/Composer:** tenant-safe persistent conversations, tasks and artifacts; operation-specific authorization; recovery after refresh/login; tenant isolation.
- **Before embedding editors:** workspace-scoped Email Studio state, durable artifact-id handoff, tenant access and sufficient Unlayer width.
- **Before external execution:** approval and role checks, consent, send-mode controls, audit, quotas, revocation where applicable, and provider verification. Recommendations alone cannot send or publish.
- **Before customer pilot/commercial launch:** onboarding, invitations/roles, usage controls, support/monitoring, plus the appropriate commercial gate. Strategic priority does not imply immediate release eligibility.

The open blocker inventory remains [TECHNICAL_BLOCKER_REGISTER.md](./planning/TECHNICAL_BLOCKER_REGISTER.md). None is marked fixed by a visual prototype. OD-026, whether to retire or gate the legacy marketing email send-state path, remains deferred pending dependency analysis.

## Reporting rule

Every subsequent update should state **current sprint, selected decisions, completed evidence, rejected work, open defects, next deliverable, and release impact**. Source checks and mock interactions must not be described as visual approval or live capability. A new sprint starts only after its required owner gate; no time-based deadline is imposed.
