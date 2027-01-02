# ADR-070: One list of everything a shop makes

- **Status:** Accepted (2027-01-02, LW-11)
- **Extends:** ADR-062 (the new look), ADR-027 (pop-ups: saving is not publishing), ADR-055 (campaigns send by themselves), ADR-065 (one sentence about the state)

## Context

What a shop makes was spread over four screens: emails, automatic messages, pop-ups and notifications, and designs. Each had its own table, its own words for where something stands, and its own idea of "active". Nobody could see in one place what still needs them, what is running, and how it went. Something could say "active" while it reached nobody, because all emails were stopped or the website was not confirmed.

## Decision

1. **One page, three parts:** what waits for somebody, what is running, what is finished. Everything is in exactly one of them. What Lucy is still making is running, because it waits for nobody.
2. **The server decides what is true, the page only says it.** `GET /api/engage/work` reads the records each kind already has and gives each thing one of twelve states. It stores nothing of its own, so there is no second truth to keep in step, and no migration.
3. **What takes counting is a second question.** The list is quick however large the shop is. Pictures and numbers are asked for one by one, when a row is about to be seen.
4. **A thing that reaches nobody does not say "on".** The line says what holds it, and its panel leads to where that is changed.
5. **One number for each row, and it is honest about what it cannot say.** An email that left people out on purpose is compared: "It helped", "It did not help" or "Too close to say", both groups out of the same round number. In the first three days it says "Too early to say". An email that went to everybody shows how many got it and claims nothing.
6. **Doing goes through the routes each kind already has,** with their own checks. Two were missing: turning an automatic message on again exactly as it was, and deleting a design nobody has got.
7. **Only what nobody has got or seen can be deleted.** Everything else is finished and stays. Stopping something, or something that cannot be taken back, is asked about first, and the question says what happens to the people.
8. **The picture is the thing itself, small:** the email in a frame that may run nothing, the pop-up as the website draws it. An invented customer stands in for a real one. No customer is in any of the answers.
9. **A member sees everything and changes nothing.**
10. **The old screens stay, behind links at the bottom,** until each has its new design (LW-22).

Limits: the 100 newest of each kind and 40 designs. If there is more, the page says so and the older ones are on the screens behind it.

## Consequences

- + What needs somebody is on top of one page, with one button that goes on with it.
- + After sending, the person is back on the list, with what was just sent open beside it.
- − A pop-up that was put live by hand does not say since when; the moment is not stored. It comes with the next migration (LW-14).
- − A finished pop-up is dated by its last change, which is the day it was ended unless something touched it later.
- − An email that was stopped is finished at once, also while some of its emails were already on their way out.
- − Changing something still opens the older screen of its kind.
- − A date within half a year is written without its year, everywhere in the new look.
