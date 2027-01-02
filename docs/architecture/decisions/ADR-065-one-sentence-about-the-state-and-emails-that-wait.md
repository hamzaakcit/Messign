# ADR-065: One sentence says whether emails go out, and live emails wait while the address records are gone

- **Status:** Accepted (2026-12-31, LW-06)
- **Extends:** ADR-004 (send gate), ADR-020 (email domain check), ADR-024 (operator alerts)

## Context

Settings had eleven technical cards. A shop owner could not tell whether emails go out, who had stopped them, or what to do. The two ways in which emails stop also behaved differently. When an admin turned sending off, messages waited, and what was older than a day was not sent any more. When a DNS record of the sending address disappeared, every live email was refused for good, although such a record often comes back within hours: a mistake at the domain provider cost a shop its cart reminders and half a campaign.

## Decision

1. **One answer from the server.** `GET /api/engage/settings/state` says whether emails go out, who stopped them and when, what is missing, how many messages wait, and how the website, the store, the sending address and İYS are doing. It has no rule of its own: it asks the same functions as the gate and the campaigns. Everybody in the shop may read it, so it holds states, dates, the shop's own domains and counts, and no key and no person.
2. **Live emails wait while the records of the address are gone** or their check is too old. The gate answers `hold` (`email_domain_missing`) and writes no decision, as it does when an admin has stopped sending. This is only so when the record is the one thing in the way. Anything else that is missing was never there, so the message is refused with its reason, as before.
3. **What waits longer than its lifetime (24 hours) is not sent any more.** Nobody gets yesterday's reminder.
4. **Nothing new can start on hold.** A campaign is still refused with the reason, as when sending is off.
5. **Stopping is one button with four facts:** what waits, what goes on, what is not sent any more, and what cannot be taken back. It uses the switch that was there (`send_enabled`); who used it comes from the audit log, which the database itself writes.
6. **The most serious thing is the sentence.** Stopped, then on hold, then something missing, then pop-ups that are not shown, then İYS, then the other warnings. A new shop is not an error: nothing connected is said calmly.
7. **A store is connected when it sends something itself.** Orders that came with a customer file do not count. Baskets without any order are worth a look, because nothing would then stop a reminder to somebody who already bought.
8. **The operator gets one alert, not two.** While live emails wait for a record, they do not count as late messages (`messages_stuck`); `email_domain_lost` says it.

## Consequences

- + A record that is gone for an hour costs a delay of an hour, not the emails.
- + "Do my emails go out?" has the same answer in Settings, on the first page and on Campaigns.
- − A shop that does not look for a day still loses what waited. An email tells the admin (ADR-068), once Messign's own address is set up.
- − The server cannot see whether a store had no orders or stopped sending them. After 14 quiet days the page says when the last one came, and that this may be a fault.
- − The last visit of a website is the last one whose visitor agreed to be counted.
