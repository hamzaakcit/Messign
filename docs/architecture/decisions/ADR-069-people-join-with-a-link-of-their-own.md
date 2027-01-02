# ADR-069: People join with a link of their own

- **Status:** Accepted (2027-01-02, LW-10)
- **Extends:** ADR-017 (what a shop's account may reach), ADR-062 (the new look), ADR-068 (people and records)

## Context

Only Messign could add somebody to a shop, with a script, and hand over a temporary password. Removing somebody or changing what they may do needed Messign too. A shop has to be able to do this itself, on the day somebody starts or leaves. The user and sign-in tables belong to the older product, and the engage database role cannot read or write them, which has to stay so.

## Decision

1. **Nobody gets a password from somebody else.** An admin enters an address and a role and gets a link. Whoever opens it chooses a name and a password and is signed in.
2. **The link works once, for seven days.** The server keeps only a SHA-256 fingerprint of its secret. The secret is in one answer, and after that nobody can look it up; a lost link is replaced by a new one, and the one before stops working. It stands behind the `#` of the address, which a browser sends to no server, and the page sends it in the body of a request. Used, too old, replaced, taken back and made up all get the same answer.
3. **The shop, the address and the role come from the invitation,** never from the person who joins.
4. **The email with the link uses the staff mail of ADR-068.** While that is not set up, the page does not claim that an email was sent: the admin copies the link or opens a ready email in their own mail program.
5. **The rules that must always hold are in the database,** in the functions of migration 187, behind one lock for each shop: only an admin changes people, somebody is always an admin, nobody removes themselves, and nothing outside the shop of the session can be touched. Two admins who remove each other at the same moment leave one.
6. **Removing takes effect at once.** The user, the account and every session go in one transaction. The next request of that person gets 401, their browser cannot renew the session, and it goes to the sign-in page. Invitations they had sent are taken back. What they made stays.
7. **The log keeps ids, and names come from elsewhere.** An invitation's id becomes the id of the person, so the log reads the same before and after. The name of somebody who was removed is kept for two years, only for the log. An address of somebody who never joined is deleted 30 days after the link ran out.
8. **One address is one account.** An address that already signs in anywhere in Messign cannot be invited, and the page says so. Addresses of `messign.com` cannot be invited either.
9. **Not in Messign's own workspace.** An account there opens far more than a shop, so the page and the database both refuse to add, change or remove anybody there.
10. **An admin hears when something breaks and a member does not,** unless somebody says otherwise (ADR-068). When the role is changed, the tick beside it follows where it can be seen.

Limits: 50 open invitations and 30 invitations an hour for a shop, and 30 requests a minute from one address on the page behind the link.

## Consequences

- + A shop adds somebody in a minute and removes them in two clicks, without Messign.
- + No temporary password travels through a chat any more.
- − Whoever has the link can join, until it is used. The page says so. The admin sees in People who joined, and under which name.
- − An admin can find out whether an address has a Messign account. At most 30 an hour, and every successful invitation is in the log.
- − Somebody who works for two shops needs two addresses.
- − There is no "I forgot my password" yet. Until then an admin removes the person and invites them again, or Messign helps. It needs the staff mail and is in the backlog.
- − The role of an open invitation cannot be changed: take it back and invite again.
- − The security log of the older product keeps the account id and the network address of a sign-in after somebody was removed.
- − Somebody who joins sees the new look in that browser, because only the new look has People. This goes with LW-22.
