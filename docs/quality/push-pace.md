# Pace of push campaigns, before and after (ADR-047)

Measured on 2026-12-26 on one Mac (8 GB, PostgreSQL 16 on the same machine) with `npm run engage:push-bench`: a throwaway local database, invented shops and subscribers, and a stand-in for the push service. The stand-in encrypts and signs every notification as for the real one and then waits; nothing left the machine. Before = commit `654e151e` (PX-07), same script. The Mac was busy with other work, so read the speeds as rough.

"Realistic distances" means: the database answers 1 ms later, and the push service takes 80 ms. Both are assumptions, not measurements of Railway or Google.

## Results

| Scenario | Before | After |
|---|---|---|
| Most sends in one run (one a minute), per shop | 50 | what fits in 50 seconds |
| Hand-over at realistic distances, one shop | 9.3 a second, one at a time | 627 a second, up to 100 at a time |
| The same, no added delays | 505 a second | 4,529 a second |
| Three shops with 1,500 each, realistic distances | not measured (50 a minute each) | 631 a second, each shop all 1,500 |
| Another shop's single notification, queued meanwhile | up to a minute later | after 0.15 seconds |
| 5,000 subscribers after 20 earlier campaigns to all of them (100,000 old sends) | not measured | 630 a second |
| **100,000 subscribers, realistic distances** | about 33 hours by calculation, so about 28,000 `expired` | **all sent in 157 seconds of sending, 0 `expired`** |
| Sent twice | 0 | 0 |
| A small read by the rest of the server meanwhile, median | 5.5 ms | 5.6 ms |

One run is one minute, but the script starts the next one at once. In real time, 100,000 therefore need a little over 3 minutes (32,256 went out in the first run).

## What the tests cover

`server/src/__tests__/engage/engageWebsitePushPace.integration.test.ts`, on real PostgreSQL:

- **A big audience:** 3,000 subscribers with one minute left before they expire: all sent in one run, none expired, one event each. At the old pace that was an hour.
- **Fair share:** one notification beside a big campaign, three shops at once, a shop with three campaigns beside a shop with one, a shop that is off, a paused campaign.
- **In the middle of a campaign:** pause and resume, cancel (also for sends that were to be tried again), both switches, a server that shuts down.
- **Never twice:** three servers at once, what a crashed server left behind, the weekly limit with two servers and a push that fails.
- **A push service in trouble:** an outage, "too fast", and a key this server does not have.

Seven rules were broken on purpose, one at a time: fair share, the mark for a crashed server, pushes on their way in the weekly limit, stopping in an outage, slowing down after "too fast", cancelled campaigns, and `SEND_MODE` before each call. Each time a test failed. This also found a real mistake: after "too fast" the pace went straight up again.

**Corrected on 2026-12-27 (WP-31e):** "too fast" was heard only when the rest of its handful had answered, or after half a second. With one slow neighbour, about 500 more notifications left at full pace meanwhile. Now it counts the moment it arrives: only what is already on its way still leaves, at most 100. The test now reads the size of every handful instead of measuring time.

## Not covered

- The real server on Railway, real browsers, and how many notifications a second Google, Apple and Mozilla take from one sender.
- Making the campaign itself for 100,000 subscribers: one statement when it is sent, not measured here.
- The click and receipt reports that come back from so many browsers at once. Their limits per address are question 4 in `popup-push-security-review.md`.
