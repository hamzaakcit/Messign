# ADR-064: A group is one sentence, its numbers are the people list, and a name or a removal is a version

- **Status:** Accepted (2026-12-31, LW-05)
- **Extends:** ADR-013 (segments are immutable and pinned by the journeys that use them)

## Context

A shop owner thinks "people who have not bought for a while", not "segment, field, operator, value". The old screen asked for a key, for rules or JSON, and for a new version for every change. It showed one number, which was not the number of people an email reaches. A group could not be renamed or removed: the app may only add rows to `engage.segments` and `engage.segment_versions` (migration 124).

## Decision

1. **A group is written as one sentence** of three choices: how often they bought, when, and how much they spent in total. The sentence becomes a rule of ADR-013; the server knows nothing about sentences. The screen reads a stored rule back by comparing it with every sentence there is, so it never shows a sentence that means something else. A rule that says more, for example about a city, stays as it is, and only its name can change there.
2. **Every shop has four groups:** everyone, bought in the last six months, have not bought for six months, never bought anything. The last three hold each person exactly once. They live in the code, and are stored under `ready-…` only when somebody writes to one. Nobody can change or remove them. Six months are 180 days (`orders.count_180d`, new).
3. **"Get your emails" means one thing.** The cards, the sentence while it is being written and the people list use the same rule (`STATUS` in `people.ts`), so a card's number is the number of people the list then shows.
4. **Until an order is known there is only "Everyone".** "Never bought anything" would claim something we do not know.
5. **A new name and a removal are new versions**, not a change of a row: the version holds the name, or `removed`. So nothing that was sent to a group loses what the group was, who changed it and when stays on record, and no migration or new permission is needed. A removed group is found nowhere, and no journey can start with it.
6. **A group that an active journey goes to cannot be removed.** The message names the journey. A new rule does not change that journey: it keeps the version it was approved with (ADR-011), and the screen says so.
7. **The people of a group are found once and as a whole**, then looked at page by page. In a new shop the database has no statistics yet, and a page that joined the orders to the list did not end within minutes for 100,000 people.

## Consequences

- + A group takes seconds to make, and its number is one a shop can rely on.
- + The old screen and the API keep working. A `key` is no longer needed to create a segment.
- − A sentence knows only orders. City, birthday, or what somebody bought need more words later.
- − The number in the old campaign panel can still be higher than the card: it counts a yes, also when the address stopped working. The send gate leaves these people out. The last check (LW-12) shows one number.
- − At 100,000 people the cards take one to two seconds, because all orders are added up each time. A summary per customer is the next step if a shop outgrows this (ADR-013).
