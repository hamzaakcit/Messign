# Sending pace, before and after (WP-42)

Measured on 2026-12-26 on one Mac (8 GB, PostgreSQL 16 on the same machine) with `npm run engage:dispatch-bench`: a throwaway local database, invented shops, the mock provider. Nothing was sent to anyone. Before = commit `27a2f9f6`; both versions ran right after each other with the same script. The Mac was busy with other work, so read the speeds as rough: the same run differed by about a quarter. Design: ADR-043.

## Results

| Scenario | Before | After |
|---|---|---|
| Most messages in one scheduled run (one a minute), all shops together | 200 | what fits in 50 seconds |
| One shop, 2,000 messages, provider answers at once | 173 and 209 a second | 286 and 352 a second |
| Three shops, 1,000 messages each | 179 a second | 535 a second, 1,000 for each shop |
| One shop, 400 messages; database 1 ms away, provider takes 80 ms (closer to a real server) | 6.7 a second | 27 a second |
| Three shops, the same distances, 400 each | 6.4 a second, and in the first run only one shop was served | 41 a second, all three served |
| 100,000 messages already sent this month, 1,000 more | 30 a second | 234 a second |
| One shop's cart reminder, queued behind 2,000 campaign messages of another shop | in the 11th run, so about 10 minutes later | after 0.03 seconds |
| The same, behind its own shop's campaign | in the 11th run | after 0.03 seconds |
| Another shop has sending off and 250 waiting messages | **nothing was sent for anybody** | no effect |
| Account limited to 14 a second | not possible | 14.0 a second |
| Sent twice | 0 | 0 |

A small read by the rest of the server, during sending: median 0.3 ms before and after, on the same machine.

## What 100,000 messages need

| | Time |
|---|---|
| Before | over 8 hours, with no other shop sending |
| After, SES account at 14 a second | about 2 hours 25 minutes |
| After, no limit reached, 27 a second as measured above | about 1 hour 15 minutes |
| After, SES account without `max_per_second` (1 a second) | about 33 hours: too long, a message expires after 24 |

These are calculated from 50 seconds of sending per minute; no run with 100,000 messages was made. The messages must also be created: the journey tick made 29 a second with the database 1 ms away (45 seconds per minute, so about 1 hour 20 minutes for 100,000), at the same time as sending.

## Where the time went, before

| Part of one message | Database on the same machine | With 100,000 sent this month |
|---|---|---|
| Opening and closing transactions (15 statements) | 26 to 38 % | 8 % |
| The gate's rules | 28 to 32 % | 7 % |
| Budget: adding up the month | 8 to 10 % | **78 %** (25 ms for each message) |
| Recording the result | 9 to 11 % | 2 % |
| Claiming | 6 to 7 % | 1 % |
| **Waiting for the gate's lock** | 1 to 2 % | under 1 % |

So the lock was not the problem. The fixed 200, the one-by-one hand-over to the provider, and the budget sum were. The budget now takes 1.4 ms with the same 100,000.

## What the tests cover

`server/src/__tests__/engage/engageDispatcher.integration.test.ts`, on real PostgreSQL:

- **Fair share:** another shop's reminder beside a large campaign, three campaigns at once, a shop whose sending is off, the order inside a shop, and the same for journey steps.
- **Both kill switches in the middle of a run:** only messages already being handed over leave, at most 6; the rest wait and go out once afterwards.
- **No double sends:** three dispatchers at once, and a result that could not be written down.
- **The speed limit,** shared by two dispatchers, and the rest after "too fast".
- **The budget** holds exactly with many messages at once, and gives the same sum as counting the messages.

Five rules were broken on purpose, one at a time (fair permits, the second look at `SEND_MODE`, no resend after a failed write, the pace, the budget trigger): each time a test failed.

Migration 173 was run on a database with 20,000 messages: priorities and budget sums were right. The old server's 646 messaging, gate, journey, campaign and segment tests pass on the new database, so the migration can go in before the deploy.

Full server suite on a fresh local database, `--maxWorkers=4`: 3,338 passed, 9 skipped (live-service and gatekeeper tests this package does not touch), 0 failed.

## Not covered

- The real server on Railway, real SES or WhatsApp limits, and a shop of 100,000 customers from start to end (WP-32).
- When a provider's answer is lost, the retry can be a second copy. That was so before, and neither provider offers a way to ask.
