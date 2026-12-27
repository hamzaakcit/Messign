# ADR-053: Messign's notification file has its own place on a shop's site

- **Status:** accepted, 2026-12-27 (PX-14). Changes the scope chosen in 7b (`website-push-architecture.md`, 14a). Builds on ADR-048 (renewal).
- **Context:** a browser keeps one service worker for each scope of a site. Messign registered `/messign-push-sw.js` for the whole site ("/"), the place where a shop's own worker (an app, offline pages, another push tool) also goes. Tried with real browsers and the real push services:
  - Messign put the shop's worker out, and on the next page the shop's worker put Messign's out.
  - After that the push service still took our notification (201), and nobody saw it: the worker that woke up was not ours. Messign counted it as sent.
  - A subscription of another tool at "/" looked like ours.
- **Decision:**
  1. **Messign registers its file for `/messign-push/`.** No page lives there. A worker needs no page for `push` and `notificationclick`, so nothing is lost, and the shop's worker keeps "/". The file stays at `/messign-push-sw.js`; the shop changes nothing.
  2. **Earlier subscribers keep their place** while the file at "/" is still ours. Moving them would renew every subscription for nothing.
  3. **If another worker has taken "/",** the subscription there is moved to our place on the visitor's next page view: only when its address is the one Messign recorded, and only while marketing consent stands. Any other subscription belongs to somebody else and is never touched.
  4. **A click opens a new tab** unless the exact page is already open, or the worker controls an open tab (only the earlier subscribers at "/"). A worker may not steer a tab it does not control.
- **Consequences:**
  - No migration, no setting, no new file for the shop.
  - A visitor whose subscription was lost to the shop's worker and who does not come back stays unreachable. The server cannot see that.
  - A shop that still hosts an older notification file with the new SDK: a click with a tab of the shop open brings that tab to the front, and does not go to the page of the notification. There is no such shop today; messign.com gets both files together.
- **Rejected:** asking shops to import our file into their worker (a developer's work at each shop, and other tools do not allow it); registering at "/" only where it is free (the shop's worker can come later, which is the case that failed).
- **Checked by:** `npm run push:real` (real Chrome and Firefox, real push services), `npm run test:browsers`, `sdk/src/push.test.ts`, `sdk/src/push-worker.test.ts`.
