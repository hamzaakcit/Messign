# ADR-035: Visitors turn on notifications from a pop-up button

- **Status:** Accepted (2026-12-25)
- **Context:** Push worked only on a site whose own developer called `Messign('pushSubscribe')` from a button they built, after also calling `Messign('visitor')`. No screen said so, and the "Push opt-in prompt" template had no button that did anything. No shop could collect subscribers without programming.
- **Decision:**
  1. **A pop-up button can have the action `enable_push`.** It runs the same `pushSubscribe` as before, inside the visitor's click, so the browser's permission prompt still never opens by itself.
  2. **Such a pop-up shows only where the button can work:** the browser supports push and has not refused it, is not subscribed yet, and the visitor has accepted Essential and Website marketing under the published policy. The click is not consent to marketing; that is asked in the consent bar only. After a choice in the bar, pop-ups are looked up again.
  3. **Being subscribed is the conversion.** The button is replaced by a confirmation, `popup_convert` is reported and "hide after conversion" counts. A refusal keeps the button and says what to do.
  4. **`pushSubscribe` creates the visitor when there is none,** once the visitor has accepted Essential, and before the permission prompt (since ADR-054: after it). The server still needs `WEBSITE_VISITOR_ISSUANCE=on`.
  5. **The worker file stays on the shop's own site** at `/messign-push-sw.js`. Browsers do not accept it from another address. Website → Setup offers it as a download.
- **Consequences:** + a shop needs one file, no programming; + no prompt is spent on a visitor who cannot be subscribed. − A visitor who rejected marketing never sees the offer. − On an iPhone the offer appears only when the site was added to the Home Screen. − A pop-up with other content besides the button is hidden as a whole when the button cannot work.
