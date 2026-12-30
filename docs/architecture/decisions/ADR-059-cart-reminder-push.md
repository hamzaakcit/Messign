# ADR-059: The cart reminder by push starts from the browser's own reports

- **Status:** accepted, 2026-12-29 (PX-10, first part). Extends ADR-049. Hamza can change points 3 and 5.
- **Context:** a cart reminder by email exists for customers that the shop sends us (WP-18). A push subscriber is a browser without a name, and ADR-049 forbids linking it to a customer by an address somebody typed. But the browser itself can report its cart.
- **Decision:**
  1. **A new trigger, `cart_left {website, after_minutes}`**, for a browser that is subscribed to push. The steps are those of ADR-049: wait, push, end. Everything after the step (switches, consent, quiet hours, weekly limit) is the push dispatcher's, as for any push.
  2. **Three names.** `cart_add` starts it, `order_completed` and `cart_cleared` end it. The shop reports them with `Messign('track', …)`. They are analytics events, so a visitor who refused analytics is not reminded.
  3. **"Left" means the visitor is gone.** The time counts from the last `cart_add`, `checkout_started` or `page_view`, not from the first product. It can be 15 minutes to a day. Once the first step has begun, visits change nothing.
  4. **An order always ends it, at once.** This is not a setting. It also takes back a reminder that waits for the morning. What is already on its way to the push service cannot be called back.
  5. **No start without orders.** Activation is refused until the website has reported a cart and an order in the last 30 days, because otherwise every buyer would be reminded. While it runs, the screen warns when no order came for a week.
  6. **Our clock.** Waits count from when the server got the report. A visitor's computer can be wrong by days. Within one request the order of the page counts.
  7. **A cart filled before subscribing counts** when it is less than 24 hours old and still open.
  8. **The cart reminder is a ready-made journey** with one switch on the Push screen, next to the welcome push, and shares its code (`readyPush.ts`). It starts again with the next cart.
- **Consequences:**
  - Migration 184, before the server is deployed. The server before it works unchanged on it.
  - An order in another browser, by phone or in the shop does not cancel it: we do not know that it is the same person.
  - The reminder cannot name the products. The page it opens can.
  - Whether the consent bar's words cover this use is D-19 (g).
- **Rejected:** a general "any website event" trigger (it would need its own rules for ending and for the clock, and nobody asked for one); counting from the first product as the email does (people would be reminded while shopping); a customer record for each subscriber (ADR-049).
- **Not done:** back in stock and price drop need the shop's product data. Whether a reminder led to an order is PX-12.
