# Lucy workspace: moving the new design into the product

Approved by the owner on 2026-12-31. The design is a clickable prototype on the owner's computer, who gets pictures of every finished piece. Frame and rules: ADR-062.

**Order:** frame → Customers → Settings → Campaigns → Brand → Results → Lucy → remove the old look.

- Customers first: without a list no email can leave.
- Settings before Campaigns: the limit and the button that stops all emails must exist before real sending.
- Brand before Lucy: everything Lucy makes starts with the brand.
- Lucy last: the first page sums up the other pages.

## Rules

1. Same page and same address (`/marketing`), same records. A section that has not moved opens its old screen inside the frame.
2. Nothing is shown that does not work.
3. The new look is off for everybody until LW-22 (`/marketing?look=new` turns it on in one browser).
4. Sending stays off. Every email goes through the existing send gate; no second way to send.
5. A piece is done when it was compared with the design on a computer and a phone, all tests pass, and the old look still works.
6. **DB** marks a piece with a migration. The owner runs it on the hosted database.

## Pieces

| WP | Piece | Today | Size |
|---|---|---|---|
| LW-01 | Only an admin creates and publishes emails in the AI Email Studio | any member could | S |
| LW-02 | The frame: six places, phone bar, light look, letters, shared buttons, the switch | tabs in tabs | M |
| LW-03 | Upload a list: pick the file, match the columns, check first, then load | server only | M |
| LW-04 | People and one person: what they got and why not, in plain words; stop emails for one person | technical | M |
| LW-05 | Groups: make one in a sentence and see how many people it has | rules editor | M |
| LW-06 | State and connections in one sentence; stop all emails | 11 technical cards | M |
| LW-07 | Rules: monthly limit, quiet at night, how often. New accounts start quiet from 21:00 to 09:00 | quiet hours start off | S |
| LW-08 | Reply address and the company line under every email **DB** | none | M |
| LW-09 | What changed and who did it; an email when something breaks or the limit is at 80% | recorded, no screen | M |
| LW-10 | Team: invite, role, remove **DB** | Messign adds people | L |
| LW-11 | One list of everything made: pop-ups, automatic messages, notifications, emails | separate screens | L |
| LW-12 | Last check: who, what is missing, total cost, a comparison group on request | count only | M |
| LW-13 | Send a copy to yourself | none | M |
| LW-14 | Ten seconds to stop, and planned sending **DB** (updates ADR-018) | none | L |
| LW-15 | One brand everywhere, emails too **DB** | per website, pop-ups only | L |
| LW-16 | Tone, language, words never to use, photos **DB** | language per draft | M |
| LW-17 | Totals of a period on the server | per piece | M |
| LW-18 | Results page | none | M |
| LW-19 | First page: what waits, what runs, problems, suggestions by simple rules | what you can make | M |
| LW-20 | Making page: tell Lucy, edit text and look, go to the last check | two separate tools | L |
| LW-21 | First ten minutes: value first, connections when they are needed | setup steps | M |
| LW-22 | New look for everybody; remove the old tabs, tiles and their tests | — | M |

## Where the design is ahead of the product

1. **A store cannot be connected today.** Carts and orders arrive only when the shop's developer sends them. This is its own track (`store-connections-plan.md`). Until then the screen says so and gives the page for the developer, and a cart reminder is not suggested as a first step.
2. **A list needs more than an email address.** Settled in LW-03 (ADR-063): no customer number is needed, and the date and the place of the permission can be said once for the whole list. Without a date a person is added and gets no email. Excel files (`.xlsx`) are not read yet; the screen says how to save one as CSV.
3. **Emails wait while a record of the sending address is missing.** Settled in LW-06 (ADR-065): as with the stop button they wait, and what is older than 24 hours is not sent any more. Anything else that is missing is still refused with its reason.

## Stops for the owner

1. After LW-02: the frame in your own account.
2. After LW-14: load a list and send yourself an email. The most important one.
3. After LW-21: the whole product. LW-22 needs your yes.
