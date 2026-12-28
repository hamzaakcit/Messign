# The journey tick, before and after (WP-45)

Measured on 2026-12-27. Question: does one shop's campaign to a whole large audience still hold up another shop's cart reminder, and how long does the tick need for it? Design: ADR-052.

**Answer.** No, and minutes instead of an hour. While the tick works on a campaign to 82,669 customers, another shop's reminder and a new cart are picked up after 0.2 to 0.6 seconds, at most 1.2 seconds. With the database about 1.7 ms away the campaign is through the tick in **13 minutes** (before: about 66, calculated).

## How it was measured

`npm run engage:load-bench -- --only beside`, on the data of `performance-baseline-wp32.md` (a shop with 99,790 customers and two small ones), a new copy for each run.

- The large shop starts a campaign to everybody with consent. The tick and the dispatcher start every full minute, as in production.
- Meanwhile, every two seconds, one reminder of a small shop becomes due and another of its customers fills a cart. Measured is how long each waits until the tick has done it. The small shop also keeps calling the server.
- **Before** = the engine of `main` (`c8dbee52`), the database without migration 181. **After** = this branch with migration 181. Same script, same machine: MacBook, Apple M2, 8 GB, PostgreSQL 16 on it, on mains power, no other tests running.
- "Network" = every database round trip takes about 1.7 ms longer, to stand in for a database on another machine.
- All data is invented, everything ran on 127.0.0.1 with the mock provider, and nothing was sent to anyone.

## Results

| | Before | After | Before, network | After, network |
|---|---|---|---|---|
| Campaign customers a second, while the tick works | 219 | **585** | 27.6 | **139** |
| Campaign to 82,669 customers through the tick | 8 minutes (calculated) | **3.1 minutes** | 66 minutes (calculated) | **13.2 minutes** |
| Small shop: a reminder is due, asked while a tick worked | 0.4 / 1.9 / 2.3 s | 0.6 / 1.1 / 1.2 s | 3.7 / 6.7 / 17 s | **0.2 / 0.8 / 1.1 s** |
| Small shop: a new cart enters its journey, asked while a tick worked | 40 / 58 / 58 s | **0.5 / 1.0 / 1.1 s** | 38 / 56 / 58 s | **0.35 / 1.0 / 1.1 s** |
| Small shop's calls meanwhile: customer list; one event; pop-up fetch | 4.5 / 16; 3.3 / 11; 3.1 / 7.7 ms | 6.4 / 16; 4.7 / 11; 4.5 / 7.8 ms | 19 / 24; 23 / 29; 28 / 33 ms | 16 / 23; 21 / 29; 25 / 31 ms |
| Got the campaign twice; without consent; errors | 0; 0; 0 | 0; 0; 0 | 0; 0; 0 | 0; 0; 0 |

Waits are median / 95th percentile / longest, calls are median / 95th percentile. In the runs before, about half of the carts (21 of 40, 21 of 43) were still waiting when the run ended after 90 and 120 seconds, so their real waits are longer than shown.

- **A cart waits for a tick if none is at work.** The tick stops after 45 seconds of each minute. Whoever comes in the pause waits up to 15 seconds, as before. On the server a new event also asks for a tick at once, which this measurement leaves out.
- **WP-32 was wrong in one point:** a reminder already waiting did not have to wait for the whole campaign. Its list was fair since migration 173. It waited until the list the tick was working on, up to 200 customers, was done. New carts were what waited long.
- **The rest of the audience gets no message:** 74,450 messages for 82,669 customers is the control group of 10 %.

## How many at once

With the network delay, runs of one minute each: 1 at a time (the old engine) 27.6 a second, 4 at once 127, 8 at once 255. The small shop waited equally long with 4 and with 8, 0.5 to 0.65 seconds in the middle. **4 was chosen:** the tick is then already faster than messages can go out (at most 50 a second here, 14 with a usual SES account), and web requests keep their database connections. The number is `TICK_CONCURRENCY` in `journeys/tickLanes.ts`; with a higher one the pool in `db.ts` must grow too.

So **sending is now what decides when a campaign is finished**: about 1 hour 45 minutes for 74,450 messages at 14 a second, 50 seconds of each minute (calculated).

## Tests

`engageJourneyTick.integration.test.ts`, 20 tests on a real Postgres: a small shop beside a campaign, the order inside a shop, work that comes in while a tick runs, two ticks at once, one failure among many, shutdown and end of time in the middle, a journey stopped in the middle, an order that arrives while the reminder is due, events of one customer in order.

14 rules were broken on purpose, one at a time. Two were not noticed at first (the limit on pieces at once, and the order of one customer's events); their tests were rewritten and now fail as they should. One is still not noticed by these tests: when all lanes count as one, the small shop is still served, because each lane has a limited number of workers. The sharing itself has its own tests (WP-42).

The full server suite passed on new databases: 3,520 tests. One file reported an error after its tests, because removing its throwaway databases took over a minute on the busy disk; alone it passes, all 19.

Old and new beside migration 181, tried in both directions: the old engine passes its journey, segment and date tests with it (106); the new one passes 19 of its 20 tick tests without it. The one that fails is the fair order of new events, which is what the migration brings.

## What a laptop cannot show

- The real distance between the hosted server and its database, and its limit on connections. The engage pool is now 16 for each server, so up to 32 while a deploy runs both.
- Two servers under load. Two ticks at once are tested for correctness, not measured.
- Many shops with campaigns at the same moment. Then they share the 4 places, and each is slower.
- A large shop's flood of events beside a small shop's cart. It is tested, not measured.
- Real providers and real delivery reports.
