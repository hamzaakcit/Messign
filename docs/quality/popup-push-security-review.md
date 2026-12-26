# Security review: website pop-ups and push (WP 8L)

**Date:** 2026-12-24. **Reviewer:** Claude (a coding agent, not an independent tester). **Scope:** the public endpoints under `/api/engage/website/v1` for pop-ups and push, the shop script that draws pop-ups, the push service worker, image uploads and tenant isolation. **Method:** reading the code against the risk list in `phase8-popups-plan.md` §5, plus tests for every fix. This is not a penetration test and not a statement about any law.

## Found and fixed
| # | Weight | Finding | Fix |
|---|---|---|---|
| 1 | High | A page-address or referrer rule with several `*` was turned into a regular expression. With four `*` and a 2,000-character address, which anybody can send, one request held the server for more than 40 seconds, for every shop. | `globMatches` looks for the pieces left to right; the same rule now takes milliseconds. The shop script has the same fix. |
| 2 | High | One visitor who had sent a form stopped the nightly deletion of every old visitor of that organization, also of those who withdrew consent: the answer's link to the visitor blocked the delete. | Migration 169: the visitor is deleted, the answers stay without the link. |
| 3 | Medium | The visitor token, the page address and the referrer were in the query string of the pop-up request, and the server's slow-request log wrote whole addresses, also the "Preview on site" token. | The request is a POST with those in the body. The log holds the path only. The old GET still answers cached copies of the script. |
| 4 | Medium | A notification address could point at any `googleapis.com` host, on any port. | Only the push services themselves (`fcm.googleapis.com`, Mozilla, Apple, Windows), on the normal port. |
| 5 | Medium | A push service that accepts a connection and never answers held up the notifications of every other shop. | 10-second time limit, then the normal retry. |
| 6 | Low | The form endpoint accepted bodies of 1 MB from anybody. | 32 KB. |
| 7 | Low | A click on a notification after consent was withdrawn still added an event to the visitor's history. | The click is counted for the campaign; nothing is added to the visitor. |

## Checked, nothing to fix
- **Code injection:** content is drawn with `createElement` and `textContent` only. Links and images take `http(s)` only, checked on the server and again in the browser. Styles come from a fixed list. Layer names never reach a visitor.
- **Page isolation:** each pop-up is in its own Shadow DOM, below the consent bar, so it cannot cover it.
- **Tenants:** all eight pop-up and push tables have row-level security, also for their owner, and each public query names the organization and the website. Click and preview tokens are signed for one row and one tenant, and compared in constant time; previews expire after 15 minutes.
- **Forms:** only the fields of the published form are accepted, with length and format checks. An existing customer is never overwritten. No channel consent (email, SMS, call, WhatsApp) is ever created from a pop-up.
- **Uploads:** PNG, JPEG and WebP only, decoded before they are stored, no SVG, under the tenant's own path.
- **Push:** subscription keys are encrypted. Consent is read again right before every send. `SEND_MODE` closes the one network call.

## Open: decisions for the owner
1. **A form without a consent checkbox still creates a customer record.** The plan (§3.7) wanted a record only with explicit `website_marketing` consent. The record carries no permission to send. All ready-made email templates have the checkbox, but it can be removed in the editor. This needs a legal answer.
2. **What the browser keeps before consent:** how often a pop-up was shown, the test-variant number, and the names of the events of this visit (for the cart trigger). None of it is sent. Whether that counts as "essential" is a legal question.
3. **Page addresses are stored whole** in `page_view` events, after analytics consent. A shop that puts an email address or a reset link in its page addresses would store those too. Removing the part after `?` would break rules that look at it.
4. **Limits before a large shop goes live.** The defaults allow 600 pop-up requests and 60 form answers a minute per website, and 300 and 10 per IP address. The consent policy (1,200 reads a minute per website, about 600 page views) and `resolve` (600 a minute and 20,000 a day per website) have limits too, and without the policy there is no consent bar (ADR-038). A shop the size of Kitapyurdu passes that, and mobile networks share addresses. Set `ENGAGE_WEBSITE_POPUP_FETCH_PER_INSTALL_MIN`, `..._PER_IP`, `ENGAGE_WEBSITE_POPUP_LEAD_PER_INSTALL_MIN` and `..._PER_IP`, `ENGAGE_WEBSITE_CONSENT_READ_PER_INSTALL_MIN`, `ENGAGE_WEBSITE_RESOLVE_PER_INSTALL_MIN` and `..._PER_INSTALL_DAY` from measured traffic. The counters are per server process. **Proposed numbers (2026-12-26):** `performance-baseline-wp32.md`.

## Accepted
- The site key is public by design, so figures can be inflated and forms can be filled in by a script. The limits bound it; there is no bot check.
- Erasing one person's answers on request belongs to WP-35 (built since: ADR-034).
