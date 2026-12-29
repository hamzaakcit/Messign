# Tables that only grow (WP-46)

Measured on 2026-12-29 with the large invented shop of `performance-baseline-wp32.md` (99,790 customers, 1,000,000 events, 500,000 website events, about 100,000 of them pop-up events) on a MacBook (M2, 8 GB, on battery, other programs running), PostgreSQL 16 on the same machine. Times are median / 95th percentile of 20 runs in milliseconds, without HTTP. Read only large differences as real.

| | Before | After, an hour of events not counted yet | After, just counted |
|---|---|---|---|
| Pop-up results | 262 / 358 | 29 / 44 | 4 / 6 |
| Pop-up results over time | 445 / 519 | 17 / 70 | 2 / 3 |
| Pop-up summary | 259 / 298 | 23 / 127 | 3 / 3 |

The hour stands for a website with 500,000 events a day (21,000 events).

| | |
|---|---|
| First count of the whole history (102,519 pop-up events) | 1.1 to 2.2 s |
| Count of one more hour | 0.06 s |
| Hourly website numbers | 1.6 s before, 0.9 s after; it now reads only the days that got something new, not the history |
| Cleanup of 749,792 handled triggers | 5.4 s, in pieces of 10,000 |
| `trigger_outbox` | 147 MB before; 5 MB after the cleanup and a full compaction |
| New tables and indexes | viewers 4.5 MB, daily figures 0.1 MB, pop-up index 5.9 MB, time index 0.2 MB |

PostgreSQL uses the freed space again but does not give it back to the disk by itself. The table stops growing; it does not shrink.

**Correct?** On this data all three screens gave exactly the same answer as the old queries: before the first count, with an hour not counted, and after the next count. `engageTablesThatGrow` checks the same with random events against figures worked out without the database, including events that arrive weeks late, events without a visitor or version, and made-up ids. Broken on purpose (the mark, the lock, new viewers, the day's people, the order of time), these tests fail.

**Not measured:** Railway, a real year of history, and the drop of a full month while a website is busy. The drop waits at most two seconds for the table and otherwise tries again an hour later.
