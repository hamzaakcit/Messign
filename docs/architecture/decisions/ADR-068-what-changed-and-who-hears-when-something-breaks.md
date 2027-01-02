# ADR-068: What changed and who did it, and who hears when something breaks

- **Status:** Accepted (2027-01-02, LW-09)
- **Extends:** ADR-024 (ops monitoring), ADR-065 (one sentence about the state), ADR-066 (rules as rows)

## Context

The audit log has recorded most changes since WP-24, but no screen showed it, and pop-ups, websites, customer lists and notifications were missing from it. And when something broke, the shop only found out by opening Settings. ADR-065 and ADR-066 left that open: a shop that does not look for a day loses the emails that waited, and nobody hears that most of the monthly limit is used.

## Decision

1. **Settings has two new parts.** People: who works in the shop, and who gets an email when something breaks. Records: what changed and who did it, and the day of the agreement about the customers' data. Everybody sees People; only an admin sees Records.
2. **The list is the audit log itself, in plain words.** Each code the server can write has its own sentence, and a test reads the codes out of the migrations, so a new one without words fails the build. Changes and signing in are two lists, because sign-ins would bury the rest. An actor is "You", a name, "Your store's system", "Messign", or "Somebody who left". If the chain of the log does not add up, the page says so in red.
3. **The people of a shop are told by email** when something starts, when it gets worse, and once more after three days if it can be repaired and nobody did; when it is over, only if that is worth knowing. Everything there is to say at one moment is one email. What comes and goes within six hours is written about once. It follows the alerts the ops check keeps anyway, every five minutes.
4. **Only what a shop can understand and act on.** Alerts that only an operator can repair are never sent to the shop. New is the monthly limit: at four fifths and when it is reached.
5. **By default an admin hears and a member does not.** An admin chooses for everybody, and everybody may choose for themselves, so nobody gets emails they cannot stop.
6. **These emails are not messages of the shop to its customers,** so they do not go through the send gate and do not use a shop's credentials. They leave from Messign's own address with Messign's own key (`ENGAGE_STAFF_MAIL_*`). What keeps them safe instead: an own switch that is off until every value is set, recipients that can only come from the team of that shop, no customer data in the text, and a log line with counts only.
7. **The page promises only what is true.** "I tell you here and by email" appears only to somebody who gets these emails on a server that can send them. Otherwise an admin reads that they are not switched on yet.

## Consequences

- + A lost record, a limit that is nearly used or a website that is about to close reaches somebody who did not open Messign that day.
- + "Who did this?" has an answer in two clicks.
- − This is the one place where the server sends email outside the send gate. Nothing else may use `ops/staffMail.ts`; a shop's customer can never be a recipient, because the address is looked up in the team and not passed in.
- − Nothing is sent until the owner has set up Messign's own address at Amazon SES (docs/runbooks/ops-monitoring.md). That has to wait for the new look to be the default (LW-22): the old look has no People, where these emails are turned off.
- − An email to a person in the shop that bounces is not noticed by Messign.
- − What happened before migration 186 to pop-ups, websites and customer lists is not in the log, and an older change of the limit does not say what it was before.
- − The log keeps the name of a person of the shop, a pop-up or a campaign as it is today, not as it was then. Something that was deleted is called "gone now".
- − Adding and removing people comes with LW-10.
