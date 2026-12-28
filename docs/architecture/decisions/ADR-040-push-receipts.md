# ADR-040: Push says what the browser confirmed, and asks about the rest

- **Status:** accepted, 2026-12-25 (PX-02)
- **Context:** A push from messign.com showed "Accepted 100%", and its receiver saw nothing. Google had taken it, Chrome had received it and had been told to show it; the Mac most likely hid it. "Accepted" read as "seen", and the screen gave no help.
- **Decision:**
  1. **The worker reports two more things** with the click token it already has: `received`, after the browser took the notification, and `closed`. They use the click endpoint, with a request limit of their own.
  2. **They are never called "seen".** No browser tells a website that the computer or phone kept a notification off the screen. The screen says "Sent", "Reached the browser", "Clicked" and "Closed without a click", and that a device can still hide it.
  3. **After a test the screen asks "Did you see it?"** A "No" shows the steps for Mac, Windows, Android and iPhone. When the browser did not confirm either, it first names what can stop it: a closed browser, the wrong browser, an older notification file.
  4. **Reports have their own table** (`website_push_receipts`, migration 171). They arrive while the dispatcher still holds the send's row in its open batch. An update there would make each one wait, with one of ten database connections.
  5. **The worker reports only when the payload has `receipts: true`.** A server from before this would count a report as a click.
  6. **A test has a row of its own** (`website_push_tests`), saved before the push leaves, deleted after a week, and never part of a campaign's figures.
- **Consequences:**
  - A shop that hosts the notification file must replace it to get these figures. The older file keeps showing notifications and counting clicks. messign.com gets the new file with the deploy.
  - Received counts can be too low (offline while reporting, blocked by the site's security policy), never a proof of a problem by themselves.
  - No visitor event is written for `received` or `closed`: they are figures of a campaign, not steps of a visitor.
- **Rejected:** columns on the send row (they block, see 4); a separate public address for reports (another route without a key to protect, for the same token).
