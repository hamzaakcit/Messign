# ADR-067: Where answers go, and who an email is from, under every email

- **Status:** Accepted (2027-01-01, LW-08)
- **Extends:** ADR-004 (send gate), ADR-019 (one sender identity), ADR-066 (rules as rows)

## Context

An answer to an email went to the address it was sent from, which for many shops is a mailbox nobody reads, or none at all. And nothing made sure that an email says which company it is from: that was left to whoever wrote the template.

The Turkish regulation on commercial electronic messages (RG 29417, amended by RG 30998) says what an email has to carry. Article 8(2): a merchant's trade name and MERSIS number, or a sole trader's name and surname with the T.C. identity or tax number. Article 8(5): at least one way to reach the sender. Article 9: a way to refuse, which every email already has (ADR-004). A postal address is not asked for. The approved prototype had only name and address, so the number was added. This is our reading of the text, not legal advice, and Messign does not say that a shop complies.

## Decision

1. **Two settings of the shop,** in migration 185: the address answers go to, and the company (kind, name, number, optional address). An admin sets them, everybody in the shop can read them, and the database refuses the same values the server refuses.
2. **The server writes them into every email when it is made** (`messaging/senderDetails.ts`), whoever made it: a campaign, an automation, the Studio, an imported template. They are not placeholders in a template, so nobody can forget them, and a correction reaches every template at once. The preview of a template uses the same function.
3. **The lines stand before the last `</body>`** and at the end of the text part, in a color that can be read on the background of that email. An email whose own footer already has the number and the address does not get them twice.
4. **A live campaign email without them is refused** (`company_missing`). A message a customer waits for is not: article 8 is about commercial messages, and an order confirmation must not fail because of a setting. Sending cannot be turned on in live mode until both are set (`no_company`, `no_reply_address`), and the sentence on top of Settings leads to the row.
5. **An address is refused only when DNS clearly says that its domain gets no email.** When DNS does not answer, it is accepted. Nothing is sent to check it.
6. **The number is checked for its length, and doubted when its check digits do not fit.** The doubt is only shown. The formulas are well known but not in an official document we could find, and a wrong refusal would stop a shop.
7. **The audit log says that they changed and who did it, not to what.** For a sole trader they are a person's name and identity number, and the log cannot be erased.

## Consequences

- + No email can leave a live shop without saying who sent it, however it was made.
- + The request hash is taken before the lines are added, so a retry after a correction is still the same request.
- − An email that was already made keeps the details it was made with.
- − A live shop from before this change has to enter both before its next campaign. There is none yet.
- − A sole trader's number is visible to every recipient. The form says so and suggests the tax number.
- − The address at the bottom can be one on another domain, such as Gmail. The form says it, and allows it.
- − The number is not looked up in the trade registry. What is entered is what is written.
- − SMS is not covered: article 8(3) asks for the MERSIS number there. It has to be settled before SMS goes live.
