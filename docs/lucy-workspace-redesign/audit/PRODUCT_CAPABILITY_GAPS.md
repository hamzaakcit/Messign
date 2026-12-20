# Product capability gap register

**Sprint:** 00B.1
**Sources:** [FEATURE_MATRIX.md](./FEATURE_MATRIX.md), tenant runtime in [TENANT_EXPERIENCE_AUDIT.md](./TENANT_EXPERIENCE_AUDIT.md), backend comparison, persistence feasibility.
**Rule:** A missing capability is not automatically in scope for the frontend redesign.

## A. Existing verified capabilities

| Capability | Who | Evidence |
|---|---|---|
| Tenant login and `/marketing` landing | Engage admin and employee | E3 |
| Customer list, search, and consent/message trail | Engage tenant | E3 |
| Journey list and detail for the fixture journey | Engage admin | E3 |
| Template list | Engage tenant | E3 |
| Empty campaign and segment states | Engage tenant | E3 |
| Admin Lucy message composer, empty | Engage admin | E3 |
| Email Studio empty page and project list | Engage admin and employee | E3 |
| Tenant settings readiness and send-mode warning | Engage admin | E3 |
| Website tab empty installations | Engage admin | E3 |
| Tenant API refusal of marketing and Dora routes | Engage tenant token | E3 |
| Employee API refusal of journey, campaign, segment, template, and Lucy message writes | Engage employee | E3 |
| Public site, platform login, platform dashboard, empty platform Lucy hub | 00B runtime | E3, unchanged package |

## B. Existing capabilities that need frontend integration

| Capability | Why |
|---|---|
| Engage journeys, campaigns, templates, customers | Real for tenants, but only as hub tabs |
| Email Studio | Tenant route works; not connected to a Lucy conversation |
| Engage Lucy message drafts | Admin tab only; not persistent |
| Journey and template version approval | Exists in panels; not a Lucy approval flow |
| Customer trail | Strong audit UI; not reachable from a Lucy task |
| Platform Lucy Studio | Exists for the platform org; tenants never see it |

## C. Existing capabilities that need architectural consolidation

| Capability | Why |
|---|---|
| Lucy conversation | Three backends, none tenant-persistent |
| Email generation | Lucy Studio, Email Studio, and engage templates are separate handoffs |
| Copy drafting | Engage Lucy messages, copy-draft queue, and marketing captions |
| Permissions | Admin checks differ across Lucy messages, Email Studio, and hub buttons |
| Reel assets | Studio panel on this checkout; saved library only on `main` |

## D. Partially implemented capabilities

| Capability | Gap |
|---|---|
| SMS | Gate and mock path; no live adapter |
| Web push | Delivery path exists; outside `SEND_MODE`; no tenant installation in the fixture |
| Pop-ups | Legacy marketing API; not on the tenant hub |
| Social management | Platform connection/publish; absent for tenants |
| Calendar | Platform page; tenant URL shows the hub |
| Content library | Platform offers; absent for tenants |
| Campaign analytics | Journey results exist; fixture journey said not enough data |
| Permission-controlled autonomy | Admin and gate exist; Lucy does not execute; Email Studio is wider than admin |
| Persistent email artifacts | Email Studio versions exist; no tenant project in the fixture |
| Proactive recommendations | Company-OS Dora briefing; not engage Lucy |

## E. Genuinely missing capabilities

| Capability | Notes |
|---|---|
| Unified inbox | No customer inbox |
| Direct messages and comment management | Not found |
| Image editing | Regeneration only |
| Video editing | Preview and generate only |
| Live SMS provider | No adapter |
| Billing product surface | Not found as an engage tenant page |
| Revenue attribution | Not found |
| Brand intelligence store for Lucy | Brand context fields exist on Email Studio; no durable Lucy brand memory |
| Persistent Lucy conversations | Missing |
| Project organization across conversations and artifacts | Missing |
| Parallel Lucy task management | Missing as a user-visible system |
| Tenant content library, calendar, and social suite | Missing from the tenant UI |

## F. Cannot currently be verified

| Capability | Why |
|---|---|
| Paid Lucy or Email Studio generation | Not invoked |
| Live email, WhatsApp, Instagram, or push delivery | Not invoked; browse mode off |
| Saved reel library UI | Present on `main`, not on this checkout, and branch was not switched |
| Platform org with product `all` | Not re-audited in 00B.1 |
| Website installation and push campaign UI with real site data | Fixture had none |
| Cross-tenant isolation under attack | Not attempted, by rule |
| Dora history write result on this schema | Insert not executed |

## Attention list

| Topic | Class | Prerequisite, parallel, or later |
|---|---|---|
| Persistent conversations | E missing | Prerequisite for the workspace |
| Project organization | E missing | Prerequisite for hybrid organization |
| Parallel task management | E missing as a product; queues exist | Prerequisite for parallel workspace tasks |
| Permission-controlled autonomy | D partial | Prerequisite before Lucy can act |
| Unified inbox | E missing | Later expansion |
| Image editing | E missing | Later expansion |
| Video editing | E missing | Later expansion |
| Live SMS | D partial | Later expansion, after an adapter |
| Billing | E missing / unverified as a tenant page | Later expansion |
| Revenue attribution | E missing | Later expansion |
| Brand intelligence | D partial | Parallel after conversation persistence |
| Proactive recommendations | D partial | Later, after tenant-safe data access |

## Sequencing note

The redesign cannot honestly present a persistent Lucy workspace until conversation, artifact, and permission gaps in C and the prerequisites above are decided. Inbox, editors, SMS, billing, and attribution can stay out of the first workspace slice without blocking a tenant-safe Lucy shell.
