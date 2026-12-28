# ADR-050: A pop-up answer can give email permission, start a journey, and earn a code of one's own

- **Status:** accepted, 2026-12-27 (PX-11, with WP-43). Extends ADR-012 and ADR-049. Points 1 and 2 wait for a legal check **[LC]** before a real shop uses them (D-19).
- **Context:** a pop-up form collected addresses that the shop could not email, and the screen did not say why. A pop-up showed one code to everybody, so it spread. The roadmap asks for: subscribe on a pop-up, get the code by email, get a reminder before it ends.
- **Decision:**
  1. **Permission has a box of its own**, `email_permission`. It is never ticked for the visitor and cannot be made a required field. The old consent checkbox stays what it was: an answer kept with the form, no permission to send. Ready-made designs and "Write with AI" use the new box, with our words, wherever they ask for an address.
  2. **A ticked box is recorded as evidence**: the exact words, the pop-up and its version, the answer, and the time. No IP address is stored.
  3. **A form never overrides.** Nothing is recorded when the address unsubscribed, cannot be reached or was deleted, or when the customer was found by phone number and the typed address is not theirs. Anybody can type any address. Each sign-up says what became of it.
  4. **A new trigger, `popup_answered`**, starts a journey for the customer that the answer belongs to. What was typed is not passed on: otherwise anybody could put words into an email to somebody else. No holdout, because whoever signed up for a code waits for it.
  5. **The shop makes the codes** in its own shop system and puts them in a list here. Only the shop system can check a code, its value and its end. We give each customer one code per list, also when several journeys ask. A given code never changes hands. It is deleted with the customer's data, because the shop's orders would tell whose it was. Codes are counted on screen and never shown.
  6. **An empty list makes people wait**, up to seven days, and they get a code as soon as the shop adds some. After that the journey ends with that reason.
  7. **The reminder counts back from the end of that person's code** (`wait_code_end`). When the moment is already over, no reminder is sent: it would arrive together with the code. An order ends the journey.
  8. **One button prepares it** on the pop-up's results: two Turkish emails and the journey, as drafts. An admin approves and activates them like any other. Whoever may not be emailed gets no code.
- **Consequences:**
  - Migration 179, before the server is deployed. It only adds; the server before it works unchanged on it.
  - Published pop-ups keep their old box until the shop changes and publishes them, so they give no permission until then.
  - Messign reports opt-outs to İYS, not new permissions. The shop has to register those itself.
  - The box is a single opt-in: whoever types somebody else's address and ticks it gives a permission that person did not give. The unsubscribe link in every email is what stops it.
- **Rejected:** treating the old checkbox as permission (it could be required, and its words were about something else); making codes ourselves (the shop system would not know them); showing the code in the pop-up (it would be given without an address that works); a confirmation email first (double opt-in; it is the open half of D-19 and can be added as a step later).
