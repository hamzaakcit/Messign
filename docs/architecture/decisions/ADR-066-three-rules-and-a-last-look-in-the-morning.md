# ADR-066: Three rules in plain words, quiet nights for new shops, and a last look at an email that waited

- **Status:** Accepted (2027-01-01, LW-07)
- **Extends:** ADR-004 (send gate), ADR-008 (budget), ADR-065 (one sentence about the state)

## Context

The monthly limit, the quiet hours and the frequency cap were applied by the gate, but set on old technical cards: an IANA time zone, "HH:MM", a cap and a window in hours, a currency code. Nobody could see how much of the month was used. Quiet hours started empty, so a new shop's reminders went out at 3 in the morning.

Starting with quiet nights showed a second problem. An automation ends when its customer orders, and a push that waits is then taken back (ADR-059), but an **email** that was already queued was not. Without quiet hours that gap is seconds. With them, somebody who leaves a basket at 21:30 and orders at 23:00 would get "your basket is waiting" at 09:00.

## Decision

1. **New shops are quiet from 21:00 to 09:00** in their time zone. The two functions that create a shop's settings write it. It is not the default of the column: that would need a migration, and nothing may change for a shop that exists. An admin can change it or turn it off.
2. **The gate looks once more at a message of an automation.** It is refused when an event that ends the automation (`exit_when`, for example an order) has happened since the person entered (`no_longer_needed`), or when the shop has stopped the automation (`journey_stopped`). The engine and the gate use the same function for the first (`journeys/exitEvents.ts`). This holds for every wait, not only the night: an admin who had stopped sending, a missing record (ADR-065), WhatsApp's daily limit. A message that was made on its own is not affected. A newer version of the same automation does not take back what the older one had queued.
3. **These two refusals are wanted,** so however many there are, they raise no alert to the operator.
4. **`GET /api/engage/settings/state` also has the rules:** the limit with what is used, whether the next campaign email still fits, when it starts again, the price, the quiet hours and whether it is quiet now, and how often. Month and price come from the same functions as in the gate. Everybody in the shop may read it.
5. **One row for each rule in Settings,** one open at a time. The limit is an amount of money, with the number of emails it pays for (rounded down). Amounts can be typed the Turkish or the English way. It is always saved in the currency of the price, and a limit in another currency, which stopped every email without a word, is now among the things that are missing. An amount below what is already used is not accepted: for stopping at once there is "Stop all emails".
6. **How often** offers one, two, three or five emails a week. A rule that was set by hand before stays a choice.
7. **What is refused by the limit or by "how often" is not sent later,** as before, and the page says so. From four fifths of the limit on, and when it is reached, the sentence on top says it.
8. **That it is night is not a problem,** so Campaigns has one quiet line about it, and no warning.

## Consequences

- + Nobody is reminded of a basket they have already paid for, whatever the email waited for.
- + The screen cannot promise something other than what the gate does.
- − One more read for a message of an automation that can end early. Campaigns have no such events and are not slower.
- − Existing shops keep what they have, also when that is no quiet hours at all.
- − What waited through the night leaves from 09:00 on, all at once, as fast as the sending pace allows.
- − When the hours are changed during the night, what already waits keeps its time. The row says so.
- − The message at four fifths is only on the screen. An email to the admin comes with LW-09.
- − Limits for SMS and WhatsApp, and the prices, are still on the old page behind Settings.
