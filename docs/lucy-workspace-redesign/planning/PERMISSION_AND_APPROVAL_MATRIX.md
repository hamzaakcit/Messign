# Permission and approval matrix

**Sprint:** 00C
**Status:** Conceptual future matrix. Existing authorization policies were not modified.

## Current controls

| Control | Current state | Evidence |
|---|---|---|
| Organization membership | Tenant token must match user org; tenant allow-list is auth, engage, health | E3 |
| User roles | Engage admin vs employee; marketing manager/admin on tools | E1, E3 |
| Connected-account ownership | Tenant channel accounts and Instagram connection | E1 |
| Read | Engage user can read customers, templates, journeys | E3 |
| Draft creation | Lucy messages admin; Email Studio any engage user; marketing Lucy platform only | E1, E3 |
| Editing | Admin for templates, segments, journeys; Email Studio wider | E1, E3 |
| Approval | Journey approve, copy draft approve, content approve | E1 |
| Scheduling | Platform calendar | E1 |
| External execution | Engage gate; Instagram publish; push | E1 |
| Automation | Journey activation is admin | E1 |
| Audit | Engage audit log and send decisions | E1, E3 |

## Future Lucy action matrix

| Action | Membership | Role | Connected account | Approval before external effect | Lucy may do this before SECURITY-004 |
|---|---|---|---|---|---|
| Read customers, metrics, brand, artifacts | Required | Reader role | Not required | No | No, until tenant Lucy exists |
| Generate a draft | Required | Draft role | Not required | No | No |
| Edit a draft | Required | Edit role | Not required | No | No |
| Request approval | Required | Draft or edit role | Not required | Creates approval | No |
| Approve | Required | Approver role | Not required | Is the approval | No |
| Schedule | Required | Scheduler role | Required if publish needs it | Approved artifact | No |
| Send or publish | Required | Executor role | Required | Required | No |
| Start automation | Required | Admin | Required for messages | Approved journey | No |

## Security findings that block exposure

These must be decided or fixed before Lucy exposes the matching tenant capability. They are not reclassified as confirmed exploits.

| Finding | Blocks | Current limit |
|---|---|---|
| Lucy conversations are not persisted | Durable Lucy | Architectural gap |
| Multiple Lucy backends | One tenant Lucy | Architectural gap |
| Marketing Lucy limited to platform org | Tenant use of `/api/marketing` | Tenant tokens cannot reach it |
| Lucy Studio HTTP lacks manager/admin tool roles | Platform Studio HTTP | Tools have roles; HTTP routes do not |
| Instagram direct publish skips approved status | Lucy publish | Calendar path does check approval |
| Legacy marketing email send ignores SEND_MODE | Lucy use of that path | No provider call found; tenants cannot reach it |
| Web push ignores SEND_MODE | Lucy push | Consent is checked |
| Email Studio generate is not admin-only | Tenant draft rule | Employee generate reached validation, not 403 |
| Employee UI shows create buttons | Honest permissions | APIs returned 403 for tested admin writes |

## Rule

External execution stays blocked for Lucy wherever the required safeguard is missing. 00C did not change any policy.
