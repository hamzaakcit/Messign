# Feature matrix

**Sprint:** 00B, updated in 00B.1
**Evidence levels:** E0 unknown, E1 source, E2 automated test, E3 local runtime, E4 external integration.
**Rule:** A visible screen is not treated as a fully operational capability.

00B runtime notes: local loopback stack, platform organization product `workspace`, `SEND_MODE=off`, no provider credentials. Generation, send, and publish were not exercised.

00B.1 runtime notes: isolated engage tenant fixture, admin and employee, browse-time `SEND_MODE=off`. Capability classes A–F are in [PRODUCT_CAPABILITY_GAPS.md](./PRODUCT_CAPABILITY_GAPS.md). Rows below keep the 00B wording and add the tenant result where it changed.

## CREATE

| Capability | Status | Evidence | Notes |
|---|---|---|---|
| Image generation | Implemented but not runtime-verified | E1 | Fal and fallback image pipeline. Not invoked. |
| Image editing | Missing | E1 | Regeneration exists. No editor. |
| Video generation | Implemented but not runtime-verified | E1 | Reel jobs behind `ENGAGE_REELS_ENABLED`. Not invoked. |
| Video editing | Missing | E1 | Preview and generate only. |
| Email design | Partially implemented | E3 for empty screens | Unlayer builder and Email Studio pages load. Email Studio project API returned 403 for the workspace organization. |
| Instagram posts | Implemented but not runtime-verified | E1, E3 empty hub | Studio and content panel exist. No draft was created. |
| Instagram Stories | Implemented but not runtime-verified | E1 | Studio starter includes Story. |
| Instagram Reels | Partially implemented | E1 | Storyboard, cover, optional MP4. No timeline editor. |
| Marketing copy | Implemented but not runtime-verified | E1 | Caption and engage message drafts. |
| Multichannel creative production | Partially implemented | E1 | Offer can have Instagram and email children. Not one Lucy workspace. |

## ENGAGE

| Capability | Status | Evidence | Notes |
|---|---|---|---|
| Email campaigns | Partially verified | E1, E3 tenant empty state | Engage campaigns, SES adapter, send gate. Tenant campaigns tab loaded empty. Send was not clicked. |
| SMS campaigns | Partially implemented | E1 | Gate, readiness, mock adapter. No live SMS provider. |
| WhatsApp campaigns | Implemented but not runtime-verified | E1 | Cloud API adapter and templates. Live provider not called. |
| Web push | Implemented but not runtime-verified | E1, E3 empty website tab | Outside `SEND_MODE`. Tenant fixture had no installation. Test push was not sent. |
| Website pop-ups | Partially implemented | E1, E3 tenant | Legacy marketing popup API. Tenant `/marketing/builder` shows the customers hub. |
| Transactional communication | Partially implemented | E1 | Journey message steps and gate distinguish marketing consent. Not runtime-verified here. |
| Multichannel engagement | Partially implemented | E1 | Email and WhatsApp adapters. SMS incomplete. |

## MANAGE

| Capability | Status | Evidence | Notes |
|---|---|---|---|
| Social media management | Partially implemented | E1, E3 shop settings | Connection and publish UI exist. No management suite. |
| Content scheduling | Implemented for platform; absent for tenants | E3 | Platform calendar loaded in 00B. Tenant `/marketing/calendar` shows the customers hub. |
| Publishing | Implemented but not runtime-verified | E1 | Instagram publish gated by role and `SEND_MODE`. |
| Unified inbox | Missing | E1 | No customer inbox found. |
| Direct messages | Missing | E1 | Workspace chat is internal Company-OS chat. |
| Comment management | Missing | E1 | No comment inbox found. |
| Content library | Implemented for platform; absent for tenants | E3 | Platform offer list loaded empty in 00B. Tenant shop/offer routes show the customers hub. |
| Projects and campaigns | Partially implemented | E1 | Engage campaigns and journeys exist. No hybrid Lucy project model. |

## AUTOMATE

| Capability | Status | Evidence | Notes |
|---|---|---|---|
| Customer journeys | Verified operational for the fixture journey | E3 | Tenant admin opened the active cart-abandonment journey. Approve/activate were not clicked. |
| Customer segmentation | Partially verified | E3 empty state | Tenant segments tab loaded empty. No segment was created. |
| Behavioral triggers | Implemented but not runtime-verified | E1 | Event and date triggers in engage. |
| Automated replies | Missing | E1 | No customer auto-reply product found. |
| Campaign automation | Partially implemented | E1 | Journeys and one-off campaigns. Legacy marketing automations are Company-OS. |
| Permission-controlled autonomous execution | Partially implemented | E1 | Admin gates and send gate exist. Lucy does not execute sends. |

## UNDERSTAND

| Capability | Status | Evidence | Notes |
|---|---|---|---|
| Customer intelligence | Verified operational for fixture profiles | E3 | Tenant customer list and consent/message trail opened. |
| Campaign analytics | Partially implemented | E1 | Journey results and message events. |
| Revenue attribution | Missing | E1 | No revenue attribution surface found. |
| Social media analytics | Partially implemented | E1 | Legacy performance routes. Not verified. |
| Business performance | Partially implemented | E3 | Company-OS dashboard loads with empty widgets. This is not engage performance. |
| Growth opportunities | Missing | E1 | No current product surface found. |
| Proactive recommendations | Partially implemented | E3 | Dashboard shows a Dora briefing. Not Lucy proactive engagement intelligence. |

## Platform surfaces verified at runtime

| Surface | Status | Evidence |
|---|---|---|
| Public homepage | Verified operational | E3 screenshot |
| Login | Verified operational | E3 screenshot and API login 200 |
| Company-OS dashboard | Verified operational | E3 screenshot |
| Lucy hub empty state | Verified operational | E3 screenshot and content API 200 |
| Lucy Studio empty composer | Verified operational | E3 screenshot |
| Calendar, builder, shop settings | Verified operational as screens | E3 screenshots |
| Email Studio page | Partially implemented in this runtime | E3 page load; projects API 403 |
| Engage hub | Unknown in the 00B workspace runtime; verified in 00B.1 | E3 | 00B workspace org returned 403. 00B.1 tenant admin and employee hubs were captured. |
| Tenant Email Studio | Verified as an empty screen | E3 | Projects API 200 with an empty list. Generate was not run. |
| Tenant Lucy Studio | Verified as an empty admin composer | E3 | Employee cannot open it. Draft generation was not run. |
| Client unit tests | Verified | E2, 157 files, 1222 tests passed |
| Server unit and integration tests | Verified | E2, 283 files passed, 1 skipped; 2878 tests passed, 7 skipped |
