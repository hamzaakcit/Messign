# ADR-063: A customer list needs an email address, not a customer number, and never overrules the person

- **Status:** Accepted (2026-12-31, LW-03). Extends the CSV import of WP-09. Its API without `match` works as before, except for the two consent rules in decision 4.

## Problem

A shop could load its customers only through the API or an operator. The file had to have our column names, dates as `YYYY-MM-DD`, and a customer number (`external_id`) in every row. What a shop owner has is an export from the store or from Excel: `E-posta`, `Ad Soyad`, `14.03.2026`, often without a number. There is no store connection yet, so this file is the first way in for every shop.

## Decision

1. **People of such a list are found by their email address** (`match=email`, profiles only). Somebody who is already here keeps their record and their customer number. A new person gets a number of ours, `list_<uuid>`, which screens do not show: they show the name and the address. A row without a complete address is left out. Adding one person by hand follows the same rule: an email address or a phone number is enough. Deleting the data of somebody without a number is confirmed by typing the email address.
2. **The person checks first, with the real numbers.** The check does the whole work in one transaction and undoes it, so its numbers are what adding does: how many are new, how many are known, how many get emails, who stops getting them, which rows are left out and why. The button stays closed until the check of the current choices has ended.
3. **The screen reads the file, not the server.** Separators, Turkish letters in the old Windows encoding, headers in Turkish and English, `14.03.2026`, and files without a header are read in the browser. Only the chosen columns are sent; notes, phone numbers and the rest never leave the computer. The API stays strict. For a date like `03/04/2026` the day comes first unless a row proves otherwise, and the screen says how it read the first one.
4. **What the person did stands above what a file says**, for every import:
   - A yes in a file never undoes a no that the person gave (unsubscribe link, form, STOP, İYS), whatever its date. A no that only the shop sent gives way to a newer yes.
   - A no in a file takes effect whatever the clocks say. Only a no with an older date than the yes gives way to it.
   - An empty box at checkout is not a refusal. It is `not_given`: it takes back a yes that came from the shop, never one the person gave on a form. An unknown word is no answer at all, and the screen shows it. Somebody with only a `not_given` never said no: they are shown as "has not said yes" and can still say yes on a sign-up form (LW-04; before, the form refused them as unsubscribed).
   - An admin can stop emails to one person (LW-04). It is recorded as that person's own no, with who did it and when, and the address is blocked. Nobody can undo it: not a file, not a form, not the admin. It blocks every email from here, also about an order.
5. **A yes needs its date and its place.** Both can be said once for the whole list, and the record says that it was said for everybody. Without a date the person is added and gets no email.
6. **Every yes leads back to its file:** place, file name and import id are in the evidence.
7. **One list per shop at a time**, and a chunk that meets a sign-up of the same person is written again. Checks and lists of other shops do not wait.

No migration: how people are matched travels with the job.

## Consequences

- + A shop can bring its customers on the first day, without us.
- + The same file twice adds nobody twice, and a list that stopped half way is finished by adding it again.
- − A person can now exist without the shop's number. **For the store connections (SC-01):** when the store sends a customer whose address belongs to a `list_…` or `popup_lead_…` person, the store's number must take over that person. Today the store's customer would be created without the address (`identifier_conflict`).
- − Somebody with two addresses in the file is two people.
- − The shop's word for "everybody said yes on this day" is recorded, not proven. We make no claim that it is enough for a regulator.

## Not now

Excel files (`.xlsx`) are not read; the screen says how to save one as CSV. A list has up to 100,000 rows; a longer one is split. Phone numbers and permission for SMS or WhatsApp follow when these channels can send. Orders stay with the API.
