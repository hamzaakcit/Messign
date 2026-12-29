# Sprint 12 · Brand and project contract

## Product boundary

Brand Hub is independently reachable. Lucy consumes confirmed brand facts and can present inferred suggestions with source and uncertainty. Suggestions never become brand truth through display, repetition, or a generated answer. A person with the appropriate right must review, correct, and confirm them. Removing a fact removes it from Lucy's usable context; its history remains available under a separate retention policy.

Projects give a durable identity to related conversation, tasks, artifacts, versions, and review states. Opening a project or linked record must return to the same work after refresh and from another authorized session. A project is not a new copy of the underlying campaign, email, or social record. Home is a continuation surface and must not imply that archived or empty projects have an active campaign.

Role-aware personalization changes presentation priority and available actions. It does not change underlying truth or silently infer a user's authority. Executive sees the decision and evidence limit; Creative sees the artifact; Marketing sees the work queue. Professional records remain directly reachable.

## Prototype behavior and boundaries

The prototype shows two confirmed facts, one synthetic website suggestion, local correction and removal, an explicit guideline confirmation, two linked project records plus local creation, archive, restore, task context, and refresh recovery. Edited fact versions advance locally; a removed fact disappears from Lucy's confirmed preview. The creative view disables brand editing and confirmation. These are visual examples, not permission checks.

State lives in one browser's localStorage. English and Turkish fixture names translate on language switch; user-authored edits stay verbatim. The underlying campaign, email, and social IDs are synthetic labels. No generation, send, publish, analytics, tenant request, website crawl, or automatic learning occurs.

## Later production data and execution requirements

1. Tenant-scoped brand fact, source, status, editor, version, timestamps, and history. Separate user-confirmed fact, catalog-sourced fact, and inferred suggestion. A source claim must identify what was actually inspected and when.
2. Tenant-scoped project identity and membership relations to conversations, tasks, artifacts, versions, campaign/journey/customer records, and approvals. Preserve operational record IDs. Archive is reversible and must not erase linked records.
3. Server authorization for reading, proposing, correcting, confirming, removing, and restoring facts. Draft rights can differ from approval and execution. The UI preset cannot grant a right.
4. Explicit user review for suggested facts and clear provenance for corrections. A removed or superseded fact must be invalidated in subsequent Lucy context and cached prompts. Audit who changed it; define retention and deletion behavior.
5. Concurrency control for edits, tenant isolation at API and storage boundaries, recovery across devices, and an unsaved-change policy. Do not use localStorage or sessionStorage as the sole source.
6. Recommendations require evidence, timeframe, uncertainty, proposed action, and permissions. If data is absent, show that limit. External send/publish/activate still needs separate authorization, consent, send gate, and audit.

## Readiness

Current audit classifies tenant Brand Hub and Lucy projects as missing; role and permission work is not implemented here. Sprint 12 therefore supplies an experience contract and a tested prototype only. Tenant isolation, durable recovery, permission enforcement, AI context invalidation, and provider paths require engineering and independent verification before production claims.
