# ADR-034: Deleting a customer keeps the ledgers and a keyed hash of each address

- **Status:** Accepted for build (2026-12-24, WP-35). The points marked **[LC]** need a lawyer before a tenant relies on them.
- **Context:** A person may ask a shop what it stores about them, or ask it to delete that. Target-state §B says what erasure must leave: ledger rows without the person, and something that keeps the address blocked. The application role can neither delete nor rewrite most of these tables, on purpose.
- **Decision:**
  1. **One database function deletes, `engage.erase_profile` (migration 170).** It runs with the owner's rights, for one customer of the current tenant, in one transaction with its audit entry. The application role gets no new delete or update rights.
  2. **Deleted:** attributes, time zone, language, every address (old ones too), events, the data that started a journey, message contents, form answers, and the browser a form came from with its page views and push subscription. The customer ID is replaced by `erased:<profile id>`.
  3. **Kept, without the person:** consent decisions with channel, source and time; messages with status, cost and gate decisions; journeys; the fact that a form was sent. Of the evidence of a consent, only listed fields stay (method, reference, text version, times). An IP address, a note and unknown fields go, and so does a listed field that contains the person's address or ID. The names of the removed fields stay. **[LC]**
  4. **Blocked for good:** each address and the customer ID stay as an HMAC-SHA256 with a random key per tenant. The key is encrypted under the master key, like channel credentials (ADR-006), and re-wrapped with them. ADR-005 said "salted hash". A salt stored beside the hash would not protect a phone number: there are few enough of them to try them all.
  5. **The send gate asks the hash itself.** Every place that stores an address also adds a normal suppression (reason `erased`) when the hash matches, so the screens and journeys see it. The gate does not depend on that. When the key cannot be read, the gate denies.
  6. **The customer ID stays refused** in the API, in imports and on the Customers page. Otherwise the shop's next export would bring the person back.
  7. **An old address that another customer uses now is left alone.** It is that customer's.
  8. **Late writes are refused.** A trigger refuses new events, addresses, messages, journeys, form answers and consents for an erased profile, and makes a write that is under way wait. A late bounce report does not store the address again.
  9. **An opt-out not yet reported to İYS keeps its address** in `iys_outbox` until the report is done. The sync then clears it, as it always does.
  10. **Export is one JSON document** with everything above, read without the limits of the customer page (50,000 rows per part; a part cut short is named in `incomplete`).
  11. **Both are for tenant admins, on the customer's page.** Deleting takes typing the customer ID. Both write an audit entry with counts only, because the audit log is never rewritten.
- **Consequences:**
  - − A person who comes back and buys again gets no message from here, order messages included, and there is no way to lift that. This follows the acceptance rule ("never messaged again"). Owner decision if it should be softer. **[LC]**
  - − Past figures change: events leave with the person, so orders and conversions counted from them go down. Form counts, message counts and cost do not.
  - − A message being handed to the provider at that moment cannot be recalled.
  - − Losing the master key makes the kept hashes useless. The gate then denies every message of a tenant that has erased somebody, until the key is back.
  - − Copies elsewhere are not touched: the shop's own system, the email or WhatsApp provider, İYS, and database backups until they expire. After a restore, erasures made since the backup must be repeated (`docs/runbooks/release-and-rollback.md`).
  - − An import that is waiting in the queue still holds the person's row until it runs. The row is then refused and the file deleted.
- **Rejected:** deleting the profile row (the ledgers hang on it); keeping the plain address on the suppression list (it is the personal data that was to be deleted); an API-key route for shops (requests are rare, and a leaked key could then delete customers).
