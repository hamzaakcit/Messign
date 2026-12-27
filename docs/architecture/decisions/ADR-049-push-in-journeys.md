# ADR-049: Journeys that start with a push subscription, and the welcome push

- **Status:** accepted, 2026-12-27 (PX-09). Extends ADR-012, ADR-018 and ADR-046. Hamza can change point 2.
- **Context:** a journey ran for a customer and could send email and WhatsApp. Whoever subscribes to notifications is a browser: we know no name, no address and no orders. The roadmap asks for a push step next to email and WhatsApp, and a welcome push that is ready to switch on.
- **Decision:**
  1. **An enrollment is for a customer or for a browser**, never both (`enrollments.profile_id` or `visitor_id`). A new trigger, `push_subscribed`, starts a journey for the browser that just subscribed. No customer record is made for it. When the browser is deleted (30 days after it withdrew or its token ended, or with a customer's erasure), its journeys and their figures go with it.
  2. **A push step works only in such a journey.** These journeys have three kinds of steps: wait, push and end. The other journeys cannot push yet, because the only link between a customer and a browser is an address that somebody typed in a pop-up form, and nobody checked it. Whoever types another person's address would get notifications about what that person does in the shop, for example that they left a cart. PX-10 starts from the browser's own events, so it does not need that link.
  3. **A push step does not send.** It queues a send on a row of `website_push_campaigns` that belongs to that step. So everything that holds for a campaign holds for a journey: the send switches, the website's state, consent right before the send, quiet hours, the weekly limit, retries, and the browser's reports. Those rows are not in the campaign list and cannot be paused or cancelled there.
  4. **The text is part of the version.** What an admin approved is what goes out.
  5. **Stopping stops.** What a journey had queued, for the morning for example, does not go out after it is stopped. A new version does not touch what the version before it queued.
  6. **The welcome push is an ordinary journey** with one step, made on the Push screen. Its button saves, approves and activates what the person just read, as a one-off campaign does (ADR-018). It can grow in Journeys; then the Push screen shows it and can stop it, and leaves the texts to Journeys.
  7. **Once per browser.** Someone who unsubscribes and subscribes again gets no second welcome. Subscribers from before it was switched on get none.
  8. **No holdout.** There are no orders to compare, so there is nothing to measure it with. The results show how far each push came.
- **Consequences:**
  - Migration 178, before the server is deployed. The server before it works unchanged on it: it only reads enrollments of customers.
  - Someone who subscribes during quiet hours is welcomed when those end. The welcome push counts for the weekly limit.
  - A fault in starting a journey never costs the subscription. It is logged, and that subscriber gets no welcome.
- **Rejected:** a customer record for each subscriber (it would fill the customer list with empty records, and the counts and segments with them); a sending path of its own for journeys (two places for every rule about consent and quiet hours); a message row per push (`messages` belongs to a customer).
