# ADR-047: Push campaigns go out for most of each minute, in small handfuls, shared fairly between shops

- **Status:** Proposed (2026-12-26); accepted when it is merged. Applies ADR-044 to website push. ADR-046 stays as it is.
- **Context:** once a minute the job took at most 50 sends of each shop and made them one after the other. 1,240 subscribers took 25 minutes. A send more than 24 hours late is closed as `expired`, so of an audience above about 72,000 the rest was never sent to. Quiet hours make it sharper: everything held overnight is due at 09:00. The 50 also shared one database transaction, open during all 50 calls: when a server stopped in the middle, the database forgot what had been sent, and it went out again. Numbers: `docs/quality/push-pace.md`.
- **Decision:**
  1. **Time, not a number,** as in ADR-044: the job works until nothing is due or 50 seconds are over.
  2. **Handfuls.** Up to 25 sends of one campaign are judged and taken in one short transaction, handed to the push service side by side with no transaction open, and recorded in another one. At most 4 handfuls at once, and at most 2 database connections, as many as before.
  3. **Fair share.** A free handful goes to the shop that has the fewest (`FairPermits` of ADR-044). Shops whose sending is off and paused campaigns are not listed.
  4. **Every rule is asked in the transaction right before the hand-over:** the send gate's switches, the website, paused or cancelled, 24 hours, the subscription, consent, quiet hours, and the weekly limit under the visitor's lock. The lock now ends before the push service answers, so a push on its way to the same visitor counts too: if the limit depends on it, the next campaign waits for the answer.
  5. **Start with one, then double.** A campaign begins with one send and doubles with every handful the push service takes. A wrong key or a switch turned off at the start meets one visitor. "Too fast" (429) starts again at one, and after 10 failures in a row the campaign waits for the next minute, so an outage does not use up everybody's five attempts.
- **Not sent twice:** "handed over" is committed before the call (`website_push_sends.handed_over_at`), so a second server never takes it. If a server crashes, what it had in its hands, at most 100, is closed as `result_unknown` after two minutes and not sent again: it may have arrived. A normal deploy does not do this; the server finishes and records what is on its way.
- **Not chosen:** a larger number per minute (the open transaction and the one-by-one calls stay); one transaction per send (about ten times the database work); sending again after a crash (a second copy annoys more than one missing notification, and ADR-044 decides the same for messages).
- **Consequences:**
  - \+ The push service's answer time decides the pace, and other shops are not delayed.
  - − Pausing, cancelling, or turning off the shop's sending or the website lets what is already being handed over leave: at most 100, before at most 50 for a pause and 1 for a switch. `SEND_MODE` is still read before every call.
  - − After a crash up to 100 people may get nothing. The campaign counts them under "Not sent".
  - − Two campaigns of one shop go out side by side, not the older one first.
  - − A shop's visitors come back to its website faster after a campaign. That is what the shop wants, but its server must bear it.
  - Migration 175 (a column, two indexes, one function) goes in before the server is deployed. The server before it works unchanged on it. `website_push_dispatch_work` is only used by that older server and can go later.
