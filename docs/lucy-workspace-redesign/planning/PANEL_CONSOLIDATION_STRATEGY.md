# Panel consolidation strategy

**Sprint:** 00C
**Status:** Recommendation only. No route removed. Provisional navigation is not approved IA.

Actions: KEEP, IMPROVE, MERGE, HIDE, BUILD.

Access: Lucy, independent, both, contextual, admin.

## Provisional navigation check

The provisional primary set is Lucy, Projects, Library, Engagement, Social, Insights. Secondary is Brand Hub, Connections, Settings.

This grouping matches user objectives better than the current tenant tab strip, with three cautions:

- Projects does not exist yet. It should not replace Library or Engagement until `PROJECT-001` exists.
- Social is thin today. Instagram publish and connections exist; inbox, DMs, comments, and Facebook do not.
- Insights has journey and website analytics, not a tenant performance home.

Library, Engagement, Brand Hub, Connections, and Settings should stay independently accessible.

## Panels

| Panel | Current entry | Recommendation | Future access | Provisional place | Note |
|---|---|---|---|---|---|
| Login | `/login` | KEEP | Independent | Outside app nav | Dev hint is a separate fix |
| Platform dashboard | `/dashboard` | KEEP | Independent | Not Lucy home | Frozen Company-OS |
| Platform Lucy hub | `/marketing` platform | IMPROVE | Both | Lucy | Not the tenant home |
| Platform Lucy Studio | `/marketing/offer/new` | MERGE | Both, platform until replaced | Lucy | Persist and role-check later |
| Tenant Lucy Studio tab | Engage `lucy-messages` | MERGE | Both, admin today | Lucy | Composer, not Studio page |
| Email Studio | `/marketing/email-studio` | IMPROVE | Both | Lucy or Library | Keep independent route |
| Unlayer builder | `/marketing/builder` | IMPROVE | Both, platform today | Library or editor | Tenant cannot open it |
| Customers | Engage tab | KEEP | Both | Engagement | Verified |
| Templates | Engage tab | KEEP | Both, admin writes | Engagement | Verified |
| Segments | Engage tab | IMPROVE | Both, admin writes | Engagement | Empty in fixture |
| Journeys | Engage tab | KEEP | Both, admin writes | Engagement | Verified open |
| Campaigns | Engage tab | IMPROVE | Both, admin send | Engagement | No saved draft |
| Website | Engage tab | KEEP | Admin | Engagement or Connections | Empty installations |
| Engage settings | Engage tab | KEEP | Admin | Settings | Verified |
| Workspace settings | `/settings` | IMPROVE | Independent | Settings | Placeholder |
| Shop and brand | `/marketing/shop` | IMPROVE | Both, platform today | Brand Hub | Tenant cannot open it |
| Content library | Platform hub | IMPROVE | Both | Library | Missing for tenants |
| Calendar | `/marketing/calendar` | KEEP | Both, platform today | Library or Engagement | Approval on publish |
| Reel library | `/marketing/reels` on `main` | KEEP | Both after baseline | Library | Not on this checkout |
| Admin | `/admin` | KEEP | Admin | Restricted | Tenant redirected |
| Connections | Settings and shop cards | IMPROVE | Admin | Connections | Secrets stay write-only |
| Copy drafts | Templates tab | KEEP | Admin | Engagement | Approval queue |
| Dora rail | Unmounted | HIDE | None for tenants | None | Do not expose |
| Inbox | None | BUILD | Later | Social | P3 |
| Projects | None | BUILD | Both | Projects | P1 after persistence |
| Insights home | None for tenants | BUILD | Both | Insights | P2 |
| Public website | `/` | KEEP | Public | Outside app | Out of scope |

## Rules

- HIDE means do not surface Dora to tenants. It does not mean delete the code.
- MERGE means one Lucy entry later. Existing routes stay until a later approved sprint removes nothing without a decision.
- No route was removed in 00C.
