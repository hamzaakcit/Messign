# ADR-056: What is kept, for how long, and what a results screen reads (WP-46)

Date: 2026-12-29 · Status: proposed (merge is the owner's yes)

## Problem

WP-32 found tables that only grow. `trigger_outbox` kept a row for every event a shop ever sent, although the journeys only look at waiting ones. Pop-up results were counted from every website event since the start, so each screen became slower with the history. How long website events are kept was planned (13 months, `target-state.md`) but never built.

## Decision

1. **Handled journey triggers** go after 7 days, failed ones after 90. A waiting one never goes.
2. **Keys that recognise a repeated event** go after 410 days. An event older than 399 days (shop) or 400 (website) is refused anyway, so such a key can never be needed.
3. **Website events are kept 13 months**, then dropped a month at a time. A month goes only when all of it is older than 401 days and its pop-up events are counted.
4. **Pop-up results come from daily figures** (`website_popup_daily_stats`) plus the events since the last count. Each website has a mark; the figures and the mark change in one transaction. The screens therefore stay exact to the second and do not depend on the job being on time.
5. **Who saw which pop-up** is kept once per person (`website_popup_viewers`), for 13 months. It tells a new viewer from a returning one, and which pop-up somebody saw before answering another. When a customer is erased, their rows go too; the counts stay.
6. The ages are written in database functions, not in the server. The server's database role still cannot delete a trigger, a key or an event itself.

## Not done, and why

- **Daily totals of orders** (named in the backlog): measured and left out. Customers seldom order twice on one day, so 207,451 orders become 206,553 daily rows. An index on orders made one kind of segment faster (143 to 104 ms) and segments by money not at all. The real cost was counting again for every 500 customers of a campaign, which WP-44 removes.
- **Customer events** (`engage.events`) are not removed. Segments use the whole order history ("never ordered", "spent in total"), so removing old orders would change who is in them. This is a decision for the owner.
- **A shorter time for website events.** Audience rules may look back 365 days ("has not visited for 200 days"). Shorter than that, such a rule would silently be wrong, so its limit would have to change first. A shop with a million events a day needs about 15 GB a month: look at this with the first large shop's own numbers.

## Consequences

- Migration 183 **before** the new server: the results screens read the new tables. The old server runs unchanged with it.
- A person who was shown two versions of one pop-up counts once for each in "different people". The pop-up's own screen always did this; the summary now does too, so both agree.
- After 13 months, "saw another pop-up first" no longer finds such an old view. The numbers of views, people, clicks and conversions stay for good.
- Results no longer fail when a browser reports an event with a made-up pop-up id.
