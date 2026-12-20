# Panel consolidation matrix

**Sprint:** 00B
**Status:** Recommendations only. Nothing was hidden, merged, or deleted.

Classification: KEEP, IMPROVE, MERGE, HIDE, BUILD.

| Panel | Class | Evidence | Dependencies | Risk if mishandled | Rationale |
|---|---|---|---|---|---|
| Lucy offer hub `/marketing` | IMPROVE | Current home is an offer list, not a conversation workspace | Marketing content API | Hiding it without a replacement loses the content library | Keep the library; the home experience should change later |
| Lucy Studio `/marketing/offer/new` | IMPROVE | Brief flow works in code; chat is not persisted | Marketing Lucy API | Tenants cannot use this API | Preserve draft creation; conversation persistence is new work |
| Engage Lucy message studio | MERGE | Admin tab, drafts stay in the tab | `/api/engage/lucy-messages` | Losing it removes tenant copy drafting | Fold into Lucy later; keep the API |
| AI Email Studio | IMPROVE | Persisted projects, tenant-reachable | Redis, engage DB, storage | Breaking the route breaks Lucy email | Keep as the email workspace |
| Unlayer builder | KEEP | Still the visual email editor | Unlayer project id | Removing the route strands saved designs | Keep reachable even if hidden from primary nav |
| Calendar | IMPROVE | Scheduling UI for offers | Calendar API, publisher | Live publish risk if `SEND_MODE=live` | Keep scheduling; do not delete |
| Shop settings | KEEP | Brand and product truth | Brand APIs | Lucy quality depends on this data | Keep independently accessible |
| Customers | KEEP | Engage profiles | Profile API | Core MANAGE/UNDERSTAND data | Independent management remains valuable |
| Journeys | KEEP | Form builder and results | Journey API, templates | Activation is a privileged action | Keep management UI |
| Campaigns | KEEP | One-off send | Templates, segments, gate | Send must stay admin-gated | Keep management UI |
| Segments | KEEP | Rule segments | Segment API | Audience changes are privileged | Keep management UI |
| Templates | KEEP | Email and WhatsApp templates | Template API | Journeys and campaigns pin versions | Keep management UI |
| Website | IMPROVE | Install, consent, push, analytics | Website API and SDK | Push is outside `SEND_MODE` | Keep; review gate separately |
| Engage settings | KEEP | Credentials, readiness, send switch | Credential store | Credential exposure | Keep admin-only |
| Copy drafts | KEEP | Approval queue | Copy draft API | Approval is a control | Keep |
| Instagram publish | IMPROVE | Publish UI on content | Connection, `SEND_MODE` | Accidental live publish | Keep behind current gates |
| Reel panel | IMPROVE | Generate and preview | Fal, flag, storage | Cost | Keep; video editing is BUILD |
| Company-OS dashboard and modules | HIDE | Frozen for engage; still present for workspace surface | Company-OS APIs | Deleting them is out of scope | Do not delete in this project |
| Admin | KEEP | Platform administration | Admin APIs | Tenant admin UI vs tenant API mismatch | Keep; verify tenant admin behavior later |
| Login | IMPROVE | Paper-plane login is marketing-like | Auth API | Visual mismatch with workspace | Later visual work only |
| Unified inbox | BUILD | No route or API found | — | — | Missing |
| Direct messages and comments | BUILD | No customer inbox found | — | — | Missing |
| Image editor | BUILD | Regeneration only | Image pipeline | — | Missing |
| Video editor | BUILD | Reel generate/preview only | Reel jobs | — | Missing |
| SMS live sending | BUILD | Gate and mock only | Future provider adapter | Legal and provider blockers | Missing live adapter |
| Pop-ups as engage product | BUILD | Legacy marketing CRUD; no engage popup UI | Legacy popup API | Confusing redirect to builder | Missing as a current engage surface |
| Revenue attribution | BUILD | Journey analytics exist; revenue attribution not found as a product surface | Events, orders import | — | Missing or unverified |
| Billing | BUILD | No Paddle or billing UI found | — | — | Missing |
| E-commerce connectors | BUILD | Manual context only | — | — | Missing |

## Rules for later consolidation

- HIDE means remove from primary navigation and keep the route or an equivalent entry.
- MERGE means one user-facing experience, with the existing APIs retained until a later approved change.
- BUILD means the capability is missing or not a working product surface.
- No row in this table authorizes deletion.
