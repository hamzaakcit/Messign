# Lucy tool capability registry

**Sprint:** 00C
**Status:** Conceptual planning registry. Not an API or tool-schema implementation.
**Rule:** Lucy may request work. External execution stays behind existing authorization, approval, and send-mode controls.

Execution classes: READ, GENERATE, MODIFY_DRAFT, REQUEST_APPROVAL, SCHEDULE, EXECUTE_EXTERNAL_ACTION.

Until `SECURITY-004` exists, Lucy must not receive EXECUTE_EXTERNAL_ACTION tools.

## Tools

| Tool | Purpose | Inputs | Output | Existing service | Permission | Tenant context | Class | Persistence | Approval | Side effects | Recovery | Workspace mode | Depends on |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Generate image | Create a still | Brief, brand context, no personal customer data | Image artifact | Fal pipeline, `CREATE-001` | Draft permission | Required | GENERATE | Artifact and version | None for draft | Paid provider | Retry without duplicating the artifact id | Creative Canvas | BRAND-001, FOUNDATION-006 |
| Edit image | Change an existing still | Artifact id, edit instruction | New image version | Missing, `CREATE-002` | Edit permission | Required | MODIFY_DRAFT | New version | None for draft | Paid if regenerated | Keep prior version | Creative Canvas | CREATE-002 |
| Generate video | Create a reel MP4 | Reel package, profile, content id | Reel job and MP4 | Reel jobs, `CREATE-003` | Admin generate today | Required | GENERATE | Job row | None for draft | Paid provider | Reopen job; one in-flight reel per org today | Video Workspace | CREATE-009 |
| Edit video | Change a reel timeline | Artifact id, edit instruction | New video version | Missing, `CREATE-004` | Edit permission | Required | MODIFY_DRAFT | New version | None for draft | Paid if re-rendered | Keep prior version | Video Workspace | CREATE-004 |
| Generate email | Create email HTML | Brief, brand context, language | Email project and generation | Email Studio, `CREATE-005` | Engage user today; owner must decide admin rule | Required | GENERATE | Project and version | None for draft | Paid model and assets | Reload project by id | Content Editor | FOUNDATION-009 |
| Edit email | Revise email HTML or design | Project or design id, instruction | New email version | Email Studio revise; Unlayer save | Edit permission | Required | MODIFY_DRAFT | New version or saved design | None for draft | Model call if AI revise | Restore last saved version | Content Editor | CREATE-005, CREATE-006 |
| Generate social content | Draft post, story, or reel package | Brief, channel, brand context | Content draft | Platform Lucy Studio, `CREATE-007` | Platform marketing today | Platform org today | GENERATE | Content row after draft commit | Content approval before publish | Image generation possible | Idempotent draft request id | Content Editor | LUCY-002, MANAGE-002 |
| Prepare SMS | Draft SMS copy | Brief, language | SMS draft | Engage Lucy messages, `LUCY-003` | Engage admin today | Required | GENERATE | None today | None for draft | Model call | Recreate; nothing stored | Conversation | LUCY-005 |
| Prepare WhatsApp message | Draft WhatsApp copy | Brief, language | WhatsApp draft | Engage Lucy messages | Engage admin today | Required | GENERATE | None today | Template approval is separate | Model call | Recreate; nothing stored | Conversation | LUCY-005, MANAGE-009 |
| Prepare push notification | Draft push title and body | Brief, installation context | Push draft | No Lucy draft path; website push campaigns exist | Admin | Required | GENERATE | Campaign row if created later | Admin before send | None until send | Do not send from draft | Campaign Workspace | ENGAGE-004 |
| Prepare pop-up | Draft a pop-up | Brief, site context | Pop-up draft | Legacy popup API only | Marketing user today | Platform today | GENERATE | Legacy popup row | Future approval | None until published | Keep draft | Content Editor | ENGAGE-005 |
| Create campaign | Prepare a campaign | Template, segment, name | Campaign draft, not a send | Campaign wizard starts a send today | Admin to send | Required | MODIFY_DRAFT for prepare; EXECUTE_EXTERNAL_ACTION for send | Campaign row today means started | Admin and gate | Customer messages if sent | Idempotency key on start | Campaign Workspace | ENGAGE-001, FOUNDATION-004 |
| Create customer segment | Prepare a segment | Rules | Segment version | Segment API | Admin write | Required | MODIFY_DRAFT | Segment versions | Admin write | Audience definition | Save new version | Operational Management | AUTOMATE-002 |
| Create journey | Prepare a journey draft | Steps, templates | Journey draft version | `JourneyEditor` | Admin write | Required | MODIFY_DRAFT | Journey version | Separate approve and activate | None until activation and gate | Save draft; do not activate | Automation Builder | AUTOMATE-001, AUTOMATE-007 |
| Retrieve customer information | Read a customer trail | Customer id | Read-only trail | Customer detail API | Engage user | Required | READ | None | None | None | Retry read | Operational Management | MANAGE-001, SECURITY-005 |
| Retrieve analytics | Read journey, campaign, or site metrics | Object id, window | Metrics | Journey results, website analytics | Engage user or admin | Required | READ | None | None | None | Retry read | Intelligence Workspace | UNDERSTAND-002, UNDERSTAND-008 |
| Analyze campaign performance | Summarize results | Campaign or journey id | Analysis artifact | Partial metrics only | Engage user | Required | READ | Optional saved note later | None | Model call if summarized | Recompute from stored metrics | Intelligence Workspace | UNDERSTAND-002 |
| Prepare publishing schedule | Propose a schedule | Artifact id, time | Schedule draft | Platform calendar | Marketing user today | Platform today | SCHEDULE | Calendar row if saved | Approval before publish | None until publish | Keep draft schedule | Operational Management | MANAGE-003, SECURITY-002 |
| Review inbox | Read customer conversations | Inbox filters | Thread list | Missing, `MANAGE-006` | Future | Required | READ | Future inbox store | None | None | Retry read | Operational Management | MANAGE-006 |
| Prepare customer reply | Draft a reply | Thread id, instruction | Reply draft | Missing | Future | Required | GENERATE | Future draft | Approval before send | None until send | Keep draft | Conversation | MANAGE-006, AUTOMATE-004 |
| Retrieve brand context | Read approved brand facts | Org id | Brand context | Shop profiles, Email Studio brand fields | User who can read brand | Required | READ | Brand records | None | None | Retry read | Any mode | BRAND-001 |
| Retrieve existing artifacts | Reopen a saved artifact | Artifact id | Artifact and versions | Content, email projects, templates, reels | Owner tenant | Required | READ | Existing rows | None | None | Reload by id | Library or editor | PROJECT-003, MANAGE-002 |

## Rules for later tool design

- GENERATE and MODIFY_DRAFT must persist the result before the workspace claims success.
- REQUEST_APPROVAL creates an approval record. It does not publish.
- SCHEDULE does not publish.
- EXECUTE_EXTERNAL_ACTION stays blocked for Lucy until approval, permission, and send-mode prerequisites in [PERMISSION_AND_APPROVAL_MATRIX.md](./PERMISSION_AND_APPROVAL_MATRIX.md) are met.
- Customer reads used for display must not be copied into model prompts unless a later approved privacy design allows a minimized form. Current Lucy paths already screen personal data.
- Tools must carry tenant context from the session. They must not accept a caller-supplied organization id as authority.

## Count

22 conceptual tools. None of these rows authorizes implementation.
