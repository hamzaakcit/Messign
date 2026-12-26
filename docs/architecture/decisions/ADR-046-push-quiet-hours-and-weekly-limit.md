# ADR-046: Quiet hours and a weekly limit are decided right before each push, per website

- **Status:** accepted, 2026-12-26 (PX-07). Extends ADR-004 and ADR-045. The values come from the proposal in `popup-push-journey-roadmap.md`, section 5, and Hamza can change them.
- **Context:** a push campaign went out at any hour, and nothing stopped a shop from sending ten in a week. People then switch notifications off in the browser, and a website cannot ask them again.
- **Decision:**
  1. **On for every website, also for those that exist:** quiet from 22:00 to 09:00, and at most three campaigns in seven days for one subscriber. Each can be changed or switched off per website, on the Push screen.
  2. **Decided right before the send,** next to consent, and not when a campaign is made. So no campaign can pass a limit, and a change counts at once for what is waiting.
  3. **Quiet hours wait, the weekly limit leaves out.** In quiet hours a notification stays queued until they end. Over the limit it is closed as `weekly_limit` and not sent later: next week's room is for next week's news.
  4. **On the visitor's clock.** The browser says its time zone when it subscribes. Where it is not known (everyone who subscribed before this), the time zone of the shop's settings counts.
  5. **One at a time per visitor.** Two servers that send two campaigns to the same person take turns with a lock, or both would count the same week.
  6. **"At this hour on each visitor's own clock"** is a choice for a scheduled campaign. Someone whose clock is already past that hour gets it at once.
  7. **The screen says it before and after:** how many are left out and how many get it later, before "Yes, send it", and both on the campaign.
- **Consequences:**
  - Migration 174, before the server is deployed. The server before it works unchanged on it.
  - The time zone is a new fact about a visitor. It is kept with the subscription, only after consent to website marketing, and goes with it.
  - The website code sends the time zone only when the server says that it takes one (`timeZone` in the answer of `push/config`): the server before this refuses a request with a field it does not know, and the two are not deployed at the same moment.
  - A notification that the browser's push service took before 22:00 can still show later, when a device comes back online. We cannot take it back.
- **Not included:** one limit over push, email and WhatsApp together; a visitor with two devices counts as two, because we do not know that they are one person.
- **Rejected:** using the shop's quiet hours for messages (ADR-004) for push too. They are for one organization and one time zone, while push is set per website.
