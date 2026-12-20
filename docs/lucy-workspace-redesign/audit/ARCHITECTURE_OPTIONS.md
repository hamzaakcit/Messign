# Architecture options

**Sprint:** 00B.1
**Status:** Investigation options. Not implementation instructions. Not approved decisions.
**Evidence:** tenant runtime, Lucy backend comparison, persistence feasibility, component matrix, security closure.

The future workspace needs a tenant-safe Lucy conversation, durable artifacts, and reuse of existing engage tools. No current Lucy backend provides all three.

## Option A — Extend existing Lucy

Reuse one current Lucy implementation as the foundation.

The only tenant-reachable Lucy API is Engage Lucy messages. Extending that path would keep tenant auth and admin checks, and it would start from a stateless copy form. It would not bring Email Studio persistence, Instagram/reel Studio, or conversation history.

Extending marketing Lucy Studio would reuse the richer brief UI and draft idempotency. Tenants cannot call that API. `reimbursementAuth` is bound to `messign`.

Extending Dora would reuse streaming and tools. The rail is unmounted, tenant tokens cannot call Dora, and history writes omit tenant context.

| Criterion | Assessment |
|---|---|
| Tenant safety | Safe only if the extended path is Engage Lucy messages. Unsafe if marketing or Dora is extended for tenants. |
| Data integrity | Weak. No conversation store on the tenant path. |
| Reusability | Low to medium. One surface grows; the others remain. |
| Preservation | High for the chosen path, low for the others. |
| Maintainability | Poor if the other Lucy stacks stay live beside it. |
| Performance | Fine for request/response copy. No job model. |
| Development complexity | Lowest short-term if limited to engage copy. |
| Migration risk | High later, when persistence and other channels are added onto a narrow base. |
| Testing complexity | Moderate. |
| Extensibility | Weak for CREATE and MANAGE. |
| Adaptive workspace | Weak. The tenant composer is a tab form. |
| Parallel tasks | Not supported. |

Option A is acceptable only as a temporary tenant copy improvement. It is not a workspace architecture.

## Option B — Unified orchestration layer

Add one orchestrator that calls existing services and tools, and leave journeys, templates, Email Studio, the send gate, and channel adapters in place.

| Criterion | Assessment |
|---|---|
| Tenant safety | Can be high if the orchestrator lives behind `/api/engage` and never calls marketing or Dora for tenants. |
| Data integrity | High only after new conversation, task, and artifact links exist. The layer itself does not create them. |
| Reusability | High. Existing tools stay. |
| Preservation | High. |
| Maintainability | Good if the layer is thin. Poor if it reimplements generators. |
| Performance | Extra hop. Acceptable if jobs stay async. |
| Development complexity | High. Needs contracts for every tool. |
| Migration risk | Medium. Old UIs can remain during cutover. |
| Testing complexity | High. Every tool needs a tenant contract test. |
| Extensibility | High. |
| Adaptive workspace | High, once workspace state exists. |
| Parallel tasks | High if the orchestrator records jobs. |

Option B is the right long-term shape. Building the full layer before conversation persistence and permission rules exist would create a large untested control plane.

## Option C — Incremental workspace architecture

Introduce the workspace gradually. Put a tenant-safe shell on the engage boundary. Adapt existing panels through the interfaces in the embeddability matrix. Persist conversations and tasks before adding channels. Consolidate Lucy backends after the shell can reopen work.

| Criterion | Assessment |
|---|---|
| Tenant safety | High if the first slice uses engage auth and leaves marketing Lucy and Dora isolated. |
| Data integrity | Can be introduced with the first persisted conversation and artifact links. |
| Reusability | High. Journey, customer, template, and Email Studio pieces can be adapted one at a time. |
| Preservation | High. Current hub tabs can remain until replaced. |
| Maintainability | Better than A, smaller first step than B. |
| Performance | Similar to today until jobs are added. |
| Development complexity | Medium, if scope stays incremental. |
| Migration risk | Lowest of the three, because each slice can keep the old screen. |
| Testing complexity | Medium, and it can follow each slice. |
| Extensibility | High if the first slice defines conversation, artifact, and permission contracts. |
| Adaptive workspace | High over time. First slice can host one editor beside one conversation. |
| Parallel tasks | Can start with Email Studio jobs, then add other task types. |

## Recommendation

Recommend **Option C**, with Option B as the destination architecture and Option A rejected as the foundation.

Evidence:

- Tenants already have a working engage hub and cannot use marketing Lucy.
- Engage Lucy messages are tenant-safe and too small to extend into the whole product.
- Email Studio already has the only strong project/version/job pattern.
- Customer, journey, template, and campaign panels are already embeddable or close to it.
- Conversation persistence, employee permission consistency, and push/`SEND_MODE` policy are unresolved. A full orchestrator would hide those gaps rather than close them.

The first later design slice, if the owner approves 00C and subsequent planning, should define tenant conversation identity, artifact links, and Lucy permissions on the engage boundary. It should not start by rewriting the hub or by mounting Dora.

This recommendation is not an approved technical decision. [TECHNICAL_DECISIONS.md](../TECHNICAL_DECISIONS.md) remains pending owner approval.
