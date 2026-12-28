# ADR-048: Opt-in steps, a pause before asking again, and subscriptions that renew themselves

- **Status:** accepted, 2026-12-26 (PX-08). Extends ADR-035 and ADR-040. Hamza can change the 14 days in point 2.
- **Context:** a shop saw how many subscribers it had, and not where the others stopped. Two pop-ups could each ask the same visitor. On an iPhone nothing was offered at all. And when a browser replaced its subscription, that subscriber was lost without anybody noticing.
- **Decision:**
  1. **The steps come from events, one final step per browser.** Shown is an impression of a pop-up with a "Turn on notifications" button, pressed is its click, and the end is one new event, `push_opt_in`, with `step`: `subscribed`, `refused`, `unanswered`, `home_screen`, `no_file` or `failed`. Each browser counts once, with the furthest step it reached, so the groups add up. They stay in the `analytics` category and count only browsers that accepted it. The screen says so, and counts subscribers separately, from the subscriptions.
  2. **One pause for the whole website.** Whoever closes an offer, or the browser's question, is not offered notifications by any pop-up for 14 days. It is a setting per website (1 to 365). The browser keeps when the offer was closed, not when the pause ends, so a change counts for everybody. A pop-up's own limits still count. A browser that said no is never asked again. After a technical fault no pause starts.
  3. **iPhone and iPad: steps, and only where they lead somewhere.** Notifications work there only from the Home Screen, from iOS 16.4. Up to iOS 18 the site must say that it is an app (a manifest with `display` `standalone` or `fullscreen`, or Apple's meta tag). From iOS 26 every site opens as an app. Where the steps would not help, the pop-up does not show.
  4. **Renewal with a signed token.** The answer to `subscribe` and `status` has a token that names the subscription. It allows one thing: a new address for that subscription (`POST /push/renew`, with the site key and the shop's origin). The token is kept in Cache Storage, which the page and the worker share. The same row gets the new address, so waiting campaigns still arrive.
  5. **Two ways to renew, because browsers differ.** The worker answers `pushsubscriptionchange`. Safari does not send that event, and Chrome does only since version 138. So the page also checks: at once when the address is gone or changed, and once a week with the server. It never shows a question.
  6. **Nobody is brought back.** Unsubscribing and withdrawing remove the token from the browser, and the server refuses a subscription that was ended by the visitor, or without marketing consent.
- **Consequences:**
  - Migration 177, before the server is deployed. The server before it works unchanged on it.
  - A shop's older worker file keeps working. It does not answer `pushsubscriptionchange`; the page's check covers that at the next visit.
  - A visitor who follows the iPhone steps starts anew in the app: it has its own storage, so consent is asked again and it counts as another browser.
  - Renewals have a rate limit of their own and do not use the daily room for new subscribers.
  - A token signed with a master key that was removed is refused. The weekly check gives a new one.
- **Not included:** a report of who saw the shop's own button; steps for browsers that did not accept analytics.
- **Rejected:** IndexedDB for the token (more code for one small record); identifying the subscription by its old address (anybody who learns the address could move it); a pause per pop-up (that is what each pop-up already has, and two pop-ups then ask twice).
