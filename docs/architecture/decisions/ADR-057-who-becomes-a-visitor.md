# ADR-057: Whoever accepts analytics becomes a visitor

Date: 2026-12-29 · Status: accepted (owner's decision, 2026-12-29) · Changes the rule of Phase 5 and 6b that only a page's own `Messign('visitor')` creates one

## Problem

A visitor id was created only by `Messign('visitor')`, which no setup code contained, or by turning on notifications (ADR-035). Everyone else had none. Unique impressions were 0, and "has been here before", "returning visitors" and rules about viewed pages reached push subscribers only, although every shop could choose them. The setup code did not report page views either.

## Decision

1. **The script asks for a visitor with the first event that analytics allows.** Only with a saved yes to Essential and Analytics under the current policy. The server checks the consent receipt again, as before. After a withdrawal or a refusal by the server it does not ask again.
2. **The first events wait up to three seconds for the id**, so that they carry it. A page that closes does not wait. When no id comes, the events are sent without one, and the next page asks again.
3. **The setup code also calls `Messign('page')`.**
4. **"Has been here before" is an earlier day.** The server serves such a pop-up only to a visitor older than 24 hours, the same rule as "returning visitors". The browser alone cannot tell, now that the id comes on the first visit.
5. **Other answers from the same browser are saved.** The table allows one lead for each visitor and campaign, so the next different one is saved without the visitor. Before, the second person at one computer was thanked and their answers were lost.
6. **More room for new visitors:** 300 a minute and 50,000 a day for each website (60 and 5,000 before). WP-47 gives each shop its own numbers.

## Rejected

Counting people by the consent id that each browser already has. It would create no new id, but only correct one figure. The rules above would still match almost nobody.

## Consequences

- More is known about people who accept analytics: when they later fill in a form, their earlier visits can be linked to them as a customer. Whether the consent bar's words cover that is a question for counsel (D-19 f). Messign makes no claim about it.
- Whoever withdraws only Analytics later keeps the id, because a push subscription may need it. No events are recorded any more. Withdrawing Essential deletes it.
- An id ends after 180 days, and the browser then gets no new one (the retention rule from Phase 5). For a visitor who stays that long, unique figures and rules about the past stop working.
- Views from before this change stay without a visitor.
