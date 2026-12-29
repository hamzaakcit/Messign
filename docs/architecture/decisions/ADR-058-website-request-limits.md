# ADR-058: Website request limits, one count for all server processes, shop by shop (WP-47)

Date: 2026-12-29 · Status: proposed (merge is the owner's yes)

## Problem

WP-32 found that the website limits stop a large shop long before the server is busy, that they are one number for every shop, and that each server process counted for itself, so a second process doubled them. Two more faults were found while doing this work:

- The per-address website limits were one count for all shops. A busy shop behind a mobile network's shared address used up the room of another shop's visitors on the same network.
- The general limit of the engage API (600 a minute per address, `engage/rateLimit.ts`) also counted every public website request, again for all shops together. It was reached long before the website limits.

## Decision

1. **Counted in Redis** (`website/limitStore.ts`), in windows of a minute. One Lua script per request, so two processes cannot both pass the last free place. The daily caps were already counted in Postgres and stay there.
2. **Per website**: every website has its own count for everything. "Shop" here means one website (installation); a shop with two websites has two allowances.
3. **Per address and website**: an address has its own count on each website, told apart by the `Origin` header. Over all websites together one address may ask five times as much, so a caller who makes up a new origin for every request is still stopped. Refused requests use up nothing of that ceiling. Failed site keys stay counted per address alone.
4. The **general engage limit no longer counts `/api/engage/website/v1`**. All 15 public routes there have their own limit.
5. **A large shop gets its own numbers** from `ENGAGE_WEBSITE_SITE_PAGE_VIEWS` (`<installation id>=<page views a minute>`, comma separated). All of that website's per-minute and per-day caps are multiplied by `page views / 600`. Admin actions (test push, preview link, reading a website's look) are not.
6. **A refusal says how long**: status 429, `code: rate_limited`, and `Retry-After` in seconds, which shops' pages may read. A used-up day says `code: quota_exceeded`.
7. **The script stays quiet.** It does not try again within the same call when asked to wait more than 5 seconds; refused events are kept and sent when the window opens (up to 100, as before); after `quota_exceeded` the page sends no more events.

## When Redis does not answer

**Each process counts for itself, with the same limits**, which is what happened before this change. N processes then allow up to N times a limit.

- Not "refuse": every shop would lose its consent bar and pop-ups because of our Redis.
- Not "allow everything": the database would be open to any caller.

A request waits at most 250 ms for Redis. After a failure Redis is left alone for 5 seconds, so a hung Redis does not slow every request. One log line says when it starts and one when it ends. The server still needs Redis to start.

## The numbers

Per website and minute. One page view makes up to one site check, two cookie policy reads, one pop-up fetch and, after a yes, one or two event calls. The defaults carry **600 page views a minute** (10 a second).

| | Before | Now | Why |
|---|---|---|---|
| Site check a day | 20,000 | 200,000 | About one per page view; 20,000 is a quiet shop's good day |
| Consent saved a minute | 60 | 300 | Every new visitor saves once; 60 refused a campaign's first rush |
| Event calls a minute | 600 | 1,200 | A page view and what the visitor then does |
| Per address: events | 60 | 300 | As much room as pop-ups: many phones share one address |
| Per address: consent saved | 30 | 60 | The same |
| Per address: visitor created; checked | 30; 60 | 60; 300 | The same (WP-32) |

Unchanged: site check 600, cookie policy 1,200, pop-up fetch 600, events a day 200,000, and the form, push and visitor numbers per website. Per address, a form stays at 10 a minute: it is the brake against scripts.

For a large shop, `…=2400` gives at least what WP-32 proposed for one, except events a day (800,000, proposed 1,000,000; set `ENGAGE_WEBSITE_EVENTS_PER_INSTALL_DAY` if needed). One server process served about 5,500 page views a minute with the database 1 ms away (WP-32), so 2,400 leaves room.

## Not done

- **The server-wide flood guard** (`middleware/apiRateLimit.ts`, 2,000 a minute per address, counted per process) still counts website requests with everything else. It takes about 400 page views a minute from one address to reach it.
- **The numbers are not in the database**, and there is no screen for them. The owner sets the variable; Railway restarts the server when it changes. A setting per shop with a screen can follow when there are more than a few large shops.
- **The other limits** (ingestion per API key, signed-in users) still count per process.
- Nothing was measured on Railway. Each limited request now asks Redis once or twice.

## Consequences

- No migration. No new service: the server already needs Redis.
- Before a large shop goes live, set `ENGAGE_WEBSITE_SITE_PAGE_VIEWS`. The installation id is in the `installationId` field of the site check's answer.
- Variables already set on the server keep their meaning: they are the numbers for a 600-page-view website.
