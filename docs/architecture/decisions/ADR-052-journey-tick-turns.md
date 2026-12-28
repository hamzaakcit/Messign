# ADR-052: The journey tick works on several customers at once, and shops take turns

- **Status:** Proposed (2026-12-27, WP-45); accepted when it is merged. Extends ADR-012; the same idea as ADR-044 (messages) and ADR-047 (push).
- **Context:** WP-32 found that the journey tick breaks first for a large shop: one customer after another, 28 a second with a simulated network, so a campaign to 82,900 customers needed about an hour. Looking closer, the *list* of waiting customers was already fair since migration 173. Unfair were:
  1. A list of 200 was worked to its end before anybody new was looked at.
  2. New events were taken oldest first for all shops together, so one shop's flood was in front of everybody's cart.
  3. Events that came in during a tick waited for the next one.
  4. Scheduled segments and date runs went one after another for all shops, and did not look at the time limit.
- **Decision:**
  1. **Lanes and turns** (`journeys/tickLanes.ts`). A shop has up to three lanes: its new events, its waiting customers, its scheduled audiences. At most 4 pieces of work are done at once. A free turn goes to the lane that holds the fewest, so a shop with one customer waits for one piece of work to end, and events and customers of one shop cannot starve each other.
  2. **Order inside a shop:** single customers (cart reminder, welcome) before campaigns, then by the time they are due. The tick takes 25 customers at a time and then looks again, so a new reminder is behind one handful at most.
  3. **It keeps looking.** While it works, it looks every second for shops with something new. It ends when nothing is due, or after 45 seconds as before.
  4. **Events of one customer stay in order.** Those of different customers go side by side. Which cart starts a journey must not depend on which was faster.
  5. **A scheduled audience stops between two chunks** of 500 when the time is up or the server shuts down, and gives its claim back. The next tick goes on at once instead of ten minutes later.
  6. **Shutdown:** the tick asks the same switch as the dispatcher (`stopDispatching`). What has begun is finished, nothing new is taken.
  7. **Connections:** the engage pool goes from 10 to 16: dispatcher 6, push 2, tick 4 and one for looking. At least 3 always stay free for the website and the screens, also when all three jobs work.
- **What does not change:** each customer's step is one transaction under the row lock of the enrollment (ADR-012), with its message in it. So a second server, a crash or a lost connection still cannot repeat a step. Re-entry, holdout, exits, waits, stopping a journey, consent and the send gate are not touched. A customer whose step fails is tried again five minutes later, as before.
- **Measured** (`docs/quality/journey-tick-wp45.md`): a campaign to 82,669 customers is through in 13 minutes with the database about 1.7 ms away, and another shop's new cart waits half a second instead of over half a minute.
- **Not chosen:**
  - More than 4 at once. 8 were twice as fast, but 4 already make more messages than can be sent, and need fewer connections.
  - One database call for many customers of a campaign. Faster still, but it would be a second way to run a step beside the first, and sending is slower than the tick anyway.
  - One queue job per customer: a second truth beside the database (ADR-012, point 1).
  - Stopping a shop after some failures in a row: a few broken customers in front would hold up the good ones behind them.
- **Consequences:**
  - \+ One shop's campaign or flood of events no longer delays another shop.
  - − A shop with events, customers and a scheduled audience at the same moment has three lanes, so up to three shares.
  - − During a deploy both servers read the same customers. The second one skips what the first has in hand; that costs a little work, nothing else.
  - − Two servers now use up to 32 connections of the engage role instead of 20. The limit of the hosted database must have room for it.
  - Migration 181 changes one function and adds one index. The server before it works unchanged on it. The new server also works without it: then only the choice between shops' new events is less fair.
