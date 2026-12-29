# Performance baseline for a large shop (WP-32)

Measured on 2026-12-26. Question: does Messign Engage stay fast and correct for a shop with about 100,000 customers, and what breaks first?

**Answer.** Correct: yes, in everything that was run. Nobody was written to twice, and nobody without consent was. Fast: the screens and the shop's own calls, yes, after the fixes below. **What breaks first is the journey tick:** it handles customers one by one, for all shops together. A campaign to a whole large shop keeps it busy for about an hour, and every other shop's cart reminders wait behind it. Second are the website request limits, which today stop a large shop long before the server is busy.

> **Since 2026-12-27 (WP-45)** the journey tick works on several customers at once and shops take turns: see `journey-tick-wp45.md`. What this report says about the tick is the state before that. One statement here was wrong and is corrected below: waiting customers were already shared out fairly between the shops, since migration 173.

## How it was measured

| | |
|---|---|
| Machine | MacBook, Apple M2, 8 cores, 8 GB, with other programs open; PostgreSQL 16.12 on the same machine with its default 128 MB of cache; Node 24 |
| Large shop | 99,790 customers (82,568 with email consent), 1,000,000 events (207,451 of them orders), 50,000 customers inside the cart journey, 115,456 old messages, 500,000 website events |
| Two small shops beside it | 999 and 1,995 customers, 10,000 and 20,000 events |
| Code | the real router over HTTP, the real jobs, the real CSV import; mock provider that answers in 100 ms; website limits lifted for the test |
| Before | commit `ed41827e`. After: this branch, on a new copy of the same data |
| "Network" columns | every database round trip is made about 1.7 ms longer, to stand in for a database on another machine. The hosted database's real distance was not measured |

All data is invented, everything ran on 127.0.0.1, and nothing was sent to anyone. The Mac was in use and partly on battery, so the same run can differ a lot; the journey tick differed by up to three times. Read only large differences as real. Another program ran its tests during some of the "after, network" measurements (the shop's calls, the website, the campaign with its tick and sending), so those are more likely too slow than too fast. Job runs that overlapped with it were repeated on a quiet machine.

Times are **median / 95th percentile** in milliseconds, unless a unit is given.

## Results

### The shop's calls and the import

| | Before | After | Before, network | After, network |
|---|---|---|---|---|
| One event | 4.9 / 8.4 | 5.4 / 9.7 | 30 / 36 | 19 / 23 |
| 500 events in one request | 254 / 535 | **74 / 432** | 6,259 / 6,412 | **82 / 251** |
| Change a customer | 4.8 / 6.3 | 5.3 / 9.0 | 43 / 53 | 48 / 233 |
| New customer | 3.8 / 5.0 | 3.6 / 4.9 | 49 / 52 | 51 / 192 |
| CSV import, customers | 4,564 rows a second (103,046 rows in 23 s) | not changed | | |
| CSV import, orders | 8,982 rows a second (211,869 rows in 24 s) | not changed | | |

### The screens

| | Before | After |
|---|---|---|
| Customers, first page | 275 / 364 | **5 / 8** |
| Customers, second page | 244 / 452 | **3 / 34** |
| Customers, search by email | not measured | 42 / 62 |
| Customers, search by number | 18 / 19 | 17 / 24 |
| One customer; their history | 1 / 2; 4 / 5 | 1 / 3; 4 / 7 |
| Segment count, everyone with consent | 371 / 373 | **156 / 237** |
| Segment count, by orders | 1,191 / 1,222 | 780 / 903 (same query; the difference is the machine) |
| Campaign preview, everyone | 988 / 991 | **411 / 436** |
| Journey results | 403 / 481 | 294 / 442 |
| Delivery health | 114 / 128 | 29 / 33 |
| Pop-up results; over time; summary | 175 / 206; 273 / 333; 172 / 225 | 123 / 141; 206 / 288; 131 / 145 |
| Lists of segments, campaigns, journeys, pop-ups, visitors; "needs attention" | all under 6 | all under 7 |

When the data is not in memory yet, the first look is slower: before the fixes the customer list took 4 seconds the first time.

### The website

| | Before | After | Before, network | After, network |
|---|---|---|---|---|
| Site check | 1.2 / 1.8 | 1.4 / 4.3 | 30 / 32 | 19 / 22 |
| Cookie policy | 0.9 / 1.6 | 1.0 / 1.5 | 27 / 29 | 17 / 18 |
| Pop-up fetch | 1.4 / 2.7 | 1.4 / 1.7 | 32 / 35 | 20 / 37 |
| One website event | 2.7 / 3.4 | 2.4 / 2.9 | 49 / 52 | 35 / 57 |
| Form answer | 6.8 / 16 | 5.3 / 6.8 | 44 / 58 | 67 / 108 (not comparable: 36 statements here, 24 before) |
| A whole page view, 20 at a time | 34 / 84 | 21 / 47 | 408 / 596 | 212 / 257 |
| Page views a minute, 20 at a time | 28,472 | **46,723** | 2,679 | **5,488** |

### Campaigns, journeys and sending

| | Before | After |
|---|---|---|
| Start a campaign to everyone (82,900 customers) | 78 s, 250,375 statements | **8 s**, 2,032 statements |
| The same with the network delay | not run; about 7 minutes calculated from the statements | **12 s** |
| Tick, events no journey looks at (products viewed), 3,000 of them | 108 a second | **1,403 to 9,079 a second** |
| The same with the network delay | 52 a second | **1,634 to 7,595 a second** |
| Tick, customers whose turn it is (code not changed) | 256 a second; in short runs side by side: 116 | side by side: 129 and 162 |
| The same with the network delay, side by side | 60 a second | 49 a second (same code: chance) |
| Tick, customers of a campaign, with the network delay | not run | 28 a second |
| Dispatcher, provider answers in 100 ms | 50.3 a second | 50.0 a second; 25.4 with the network delay |
| Check of all shops every five minutes; hourly website numbers | 0.3 s; 1.5 s | 0.2 s; 2.5 s |

**Correct?** In the part of the campaign that was run (20 seconds of the tick), each customer reached had exactly one message: 5,736 for 5,736 before, 4,477 for 4,477 after, none without consent. No job reported an error.

### Do the small shops feel the large one?

No. The small shop's customer list, event call and pop-up fetch took 2 to 4 ms alone (95th percentile up to 5). Beside the large shop's event batches, its journeys and sending, or four people counting segments, they took 2 to 3 ms (up to 7). Beside 20 page views at a time on the large shop's website they took 9 to 11 ms (up to 28), because all shops share one server process.

The journey tick is the exception (WP-45). *Corrected on 2026-12-27:* measured beside a campaign, a small shop's reminder waited about 4 seconds and its new carts about half a minute, not until the campaign was through. New events of all shops were taken oldest first.

## What was slow, and what was fixed here

| Cause | Fix | Test |
|---|---|---|
| Each event of a batch was written with seven statements of its own | One statement for the whole batch: 11 statements for 1 event and for 500 (before 3,509) | `engageIngest`: the count of statements, and three equal batches at once in opposite order |
| Starting a campaign or a segment run asked and wrote customer by customer | Three statements for each 500 customers, same rules (`enrollMany`) | `engageJourneyEngine`: re-entry, two runs at once, holdout |
| Every segment added up all orders of the shop, also when it did not ask about orders | Only when a condition reads orders | `engageSegmentsUnit` |
| The customer list read and sorted all customers for each page | Index, migration 176 | `engageSchemaIndexes` |
| The check for stuck events read the shop's whole event history | Index, migration 176 | `engageSchemaIndexes` |
| All visitors of one website waited for each other when an event was stored | A shared lock; a consent change or a new policy still keeps events out | `engageWebsiteEvents` |
| Every public website request opened three transactions to check the key | Two, and the "last used" time once a minute | `engageWebsiteEvents` |
| **Any event woke every journey its customer was in**, also journeys that never look at such an event. After a campaign to everyone, each product viewed cost a full journey step | Events no journey looks at are closed together, in one statement | `engageJourneyEngine` |
| Many events could use the tick's whole time, so waits that were over were not handled | Events get half of the time first; what is left goes back to them | `engageJourneyEngine` |

Tried against the old code, the tests for event batches, order totals, the website lock, the closing of events and the half of the tick fail, as they should. The tests for bulk enrollment, the key's "last used" time and the time given back to events pin down rules, and the index test needs the migration; these were not tried against the old code.

## What breaks first

1. **The journey tick.** One customer after another, for all shops together, 45 seconds of each minute. With the network delay it made 28 campaign customers a second, about 1,260 a minute, so 82,900 customers need about **66 minutes** (calculated). WP-42 measured 29 a second. ~~It takes the oldest work first: a cart reminder that becomes due after such a campaign has started waits until the campaign is through.~~ (Wrong, see the note at the top. Fixed by WP-45 in any case.) An event that a journey does listen for also still costs one step for itself.
2. **The website limits**, see below.
3. **Sending.** 50 a second here; a real SES account at 14 a second needs about 2.5 hours for 100,000 messages (`sending-pace-wp42.md`).
4. **A campaign to more than 100,000 customers is cut off** at `MAX_SEGMENT_RUN`. The screen says so, but there is no way to reach the rest. *Since 2026-12-29 (WP-44, ADR-055) there is no limit, and a segment by orders (point 5) is added up once per campaign.*
5. **Segments by orders** take about a second for each count, and a campaign to such a segment does it again for every 500 customers.
6. **Tables that only grow.** `trigger_outbox` and `event_keys` keep a row for every event ever received: 327 MB for a million events.

## Proposed work packages

| | What | Why |
|---|---|---|
| WP-44 | Start a campaign in the background, read its audience once, and lift the 100,000 cap | The button's request must not depend on the size of the shop; a break in the middle must finish by itself; order-based audiences |
| WP-45 | The journey tick works on several customers at once, and shares its time between the shops like the dispatcher does (ADR-044) | The first limit for a large shop, and one shop's campaign delays another shop's cart reminders |
| WP-46 | Remove handled rows of `trigger_outbox`; keep daily summaries for pop-up results and order totals | Tables that only grow; results screens that slow down with the history |
| WP-47 | Website limits per shop instead of one number for all, counted across server processes | A large shop's numbers are too generous for a small one, and today every extra server process doubles them |

WP-45 matters most and should come before the first large shop.

## Website request limits: recommendation

> **Since 2026-12-29 (WP-47, ADR-058)** the limits are counted for all server processes together, each website has its own, several defaults are higher, and a large shop's numbers are set with one variable, `ENGAGE_WEBSITE_SITE_PAGE_VIEWS`, instead of the list below. What follows is the state before that.

One page view makes one site check (kept for 30 seconds in the browser tab), up to two reads of the cookie policy, one pop-up fetch and one event call. For a visitor who accepted cookies it also checks the visitor. With today's numbers a website is limited to **600 page views a minute, 120 from known visitors, and 20,000 site checks a day**. The server can carry far more: with the network delay one process served **5,488 page views a minute** with nothing else to do (2,679 before the fixes), and 46,723 with the database beside it. Half of the first number, about 2,700, leaves room for everything else.

**How much a large shop needs is not known; ask the shop for its analytics.** The proposal is for 2,400 page views a minute. That is, for example, a shop with 300,000 page views a day, a tenth of them in the busiest hour, and moments five times as busy as that hour's average.

Set on the server **before a large shop goes live**, per website and minute unless it says otherwise:

| Variable (`ENGAGE_WEBSITE_…`) | Today | Proposed |
|---|---|---|
| `RESOLVE_PER_INSTALL_MIN` | 600 | 2,400 |
| `RESOLVE_PER_INSTALL_DAY` | 20,000 | 500,000 |
| `CONSENT_READ_PER_INSTALL_MIN` | 1,200 | 4,800 |
| `CONSENT_WRITE_PER_INSTALL_MIN` | 60 | 600 |
| `POPUP_FETCH_PER_INSTALL_MIN` | 600 | 2,400 |
| `POPUP_LEAD_PER_INSTALL_MIN`; `_DAY` | 60; 5,000 | 120; 20,000 |
| `EVENTS_PER_INSTALL_MIN`; `_DAY` | 600; 200,000 | 2,400; 1,000,000 |
| `VISITOR_CREATE_PER_INSTALL_MIN`; `VISITOR_PER_INSTALL_DAY` | 60; 5,000 | 600; 100,000 |
| `VISITOR_VALIDATE_PER_INSTALL_MIN` | 120 | 2,400 |
| `PUSH_CONFIG_PER_INSTALL_MIN`; `PUSH_STATUS_PER_INSTALL_MIN` | 120; 120 | 600; 600 |
| **Per address:** `EVENTS_PER_IP` | 60 | 300 |
| **Per address:** `VISITOR_VALIDATE_PER_IP` | 60 | 300 |
| **Per address:** `CONSENT_WRITE_PER_IP`; `VISITOR_CREATE_PER_IP` | 30; 30 | 60; 60 |

- **Per address:** many phones share one address of their mobile network, so events must have the same room as pop-ups (300). `POPUP_LEAD_PER_IP` stays at 10: it is the brake against scripts that fill in forms.
- **The numbers hold for every shop on the server**, small ones too (WP-47), and are counted per server process.
- **Look again after the first week** with the shop's real traffic. More than about 2,700 page views a minute need more than one server process or fewer statements per request.
- **Space:** 500,000 website events take 244 MB. A million a day would be about 15 GB in a month: agree on how long they are kept before setting the daily number that high.

## Beside the push work of the same day

Pull requests 221 to 223 (the visitor deadlock, push limits, push pace) changed the same website lock. They were merged after these measurements, so push sending to a large audience is not part of the numbers here; `push-pace.md` has them. Storing an event keeps its shared lock (`FOR SHARE`); the steps that must run alone keep `FOR NO KEY UPDATE`. Migration 176 does not depend on 174 and 175.

## What a laptop cannot show

- The real distance between the hosted server and its database, its processor and memory, or its limit on connections. The network columns are a stand-in.
- Real providers: SES and WhatsApp limits, slow answers, delivery reports in large numbers.
- Real visitors: many addresses, slow phones, a rush at the start of a sale.
- Days of running: memory over time, tables cleaned up under load, backups beside the work.
- More than one server process.

## Run it again

```bash
createdb -h 127.0.0.1 messign_load
```
```bash
MESSIGN_MIGRATE_LOCAL_DATABASE=messign_load DATABASE_MIGRATE_URL="postgresql://$(whoami)@127.0.0.1:5432/messign_load" npm run db:migrate:local
```
```bash
LOAD_ADMIN_URL="postgresql://$(whoami)@127.0.0.1:5432/messign_load" npm run engage:load-fill
```
```bash
LOAD_ADMIN_URL="postgresql://$(whoami)@127.0.0.1:5432/messign_load" npm run engage:load-bench
```
```bash
dropdb -h 127.0.0.1 messign_load
```

From the `server` folder. Filling takes about 7 minutes and 1.8 GB of disk; all parts take about 6 minutes. `--only api,screens` runs some of them, `--db-ms 1` adds the network delay, `--slow 5` prints the slowest statements, `--tick-s 12` shortens the journey ticks. Close other programs and plug the computer in. The parts change the data, so copy the database before measuring (`createdb -T messign_load messign_load_2`). After a campaign to everyone nearly every customer is in a journey, which changes the tick's numbers. `--only beside` measures a small shop beside the large shop's campaign (WP-45). Both scripts refuse every database that is not on 127.0.0.1 or whose name does not contain `load` or `bench`.
