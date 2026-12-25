# Business-start dry run (WP-34)

**Run:** 2026-12-25, on a throwaway local PostgreSQL 17 database (`127.0.0.1`), server and web app started locally, commit `3800cf5a`. **Shop:** "Örnek Keten Evi", invented for this run, with synthetic customers only. **Nothing was sent to anyone:** the email provider was the mock, `SEND_MODE` was `off` or `sandbox`. No production system was used.

**Question:** is the kit in `docs/onboarding/` enough for an operator who has never seen the code?

**Answer: it was not; after this change it is, for email, with one exception.** The API key for a shop's events still needs a hand-made HTTP call (proposed as WP-41). Two faults in the product stopped the run completely and are fixed: the button "Turn sending on" could never be pressed, and the cart simulator failed every message.

This is a technical record. It makes no legal or compliance claim.

## 1. Times per step

The steps were driven by scripts through the real screens and commands. **A person needs longer** (reading, typing, waiting for a colleague); that was not measured. Paperwork, DNS and provider approvals are not in these times.

| Checklist step | Start | End | Result |
|---|---|---|---|
| Empty database, 61 migrations | 21:51:09 | 21:51:13 | Done |
| 2. Create the shop, first sign-in, new password | 21:52:13 | 21:52:59 | Done |
| 3. Sender name | 21:52:59 | 21:53:18 | Done |
| 4. Email account (mock) | 21:54:34 | 21:54:36 | Done on the second try. The first try lost a minute to the test script |
| 5. Email domain check | 21:54:49 | – | **Not possible locally**: a mock account has no From address |
| 6. Rate cards and budget cap | 21:55:21 | 21:55:25 | Done |
| 7. CSV import, dry run then real, twice | 21:55:38 | 21:56:16 | 1,032 rows gave 1,000 customers and 938 consents; 2,206 order rows gave 2,158 orders. The second run changed nothing |
| A. Readiness items | 21:56:50 | 21:56:53 | Recorded |
| 9a. `SEND_MODE=sandbox`, public addresses, restart | 21:57:05 | 21:57:10 | Done |
| 9c. Cart journey installed, approved, activated | 21:57:18 | 21:57:52 | Done by the shop's admin |
| 9a. Turn sending on | – | 21:58:47 | **Blocked until the fault was fixed** |
| Simulated carts (200) | 21:59:35 | 21:59:39 | 187 sent, 5 blocked, 22 held back as the comparison group; every customer matched the expected outcome. The first run failed (fault 2) |
| Shop events over the API | 22:00:07 | 22:00:08 | 3 accepted; the same 3 again: 3 duplicates |
| Kit part 9 followed as written | 22:22:51 | 22:23:20 | The first example was refused (a required field was missing) and is corrected; then: accepted, duplicate, and an order stopped the reminder |
| 9b, 10. Template, segment, campaign | 22:01:11 | 22:01:21 | Queued for 893 customers; only allow-listed ones were sent |
| 10. Unsubscribe | 22:02:36 | 22:02:41 | Consent revoked, address suppressed |
| 9d. Website: add, code, consent policy, pop-up, live | 22:03:33 | 22:05:36 | Done, except the domain proof (section 4) |
| 9d. A visitor fills in the form | – | 22:06:14 | Saved as a lead |
| 12. Kill switch | 22:09:41 | 22:14:46 | Section 2, gate 6 |
| Cart reminder after the real one-hour wait | 22:00:08 | 23:00:22 | The customer with consent got it. The one who had unsubscribed was blocked (`suppressed`), the one without consent and address too (`no_recipient`) |

## 2. Pilot gates 4 to 8

Test suites ran on a new local database, 432 tests in 19 files, all passed; the end-to-end scenario (`npm run engage:e2e`) passed 18 of 18.

| Gate | Evidence from this run |
|---|---|
| **4. Consent and suppression** | Suites `engageGate`, `engageUnsubscribe`, `engageWhatsapp*`, `engageIysSync` passed. In the shop: 1,120 messages were blocked, each with a recorded reason (948 not on the allow-list, 87 without an address, 65 over the frequency cap, 19 without consent, 1 unsubscribed). Opening the unsubscribe page changed nothing; confirming it revoked the consent and suppressed the address. `engage:consent-audit`: 0 mismatches |
| **5. Idempotency** | Suites `engageMessages`, `engageIngest`, `engageCartAbandonment` (1,000 carts) passed. In the shop: repeated events counted as duplicates; one signed delivery report sent four times was applied once; a late "sent" after "delivered" was ignored; a wrong signature got 401. After both switches and two restarts no message had more than one "sent" record |
| **6. Kill switch, timed** | Drill script on a separate local drill tenant: 5 of 5 passed (next message held 0 to 0.01 ms after the global switch, 1.40 to 1.53 ms after the shop's switch). **On the running server:** the shop's switch pressed in the middle of a campaign showed "off" after 57 ms, and 0 of the 693 waiting messages left in the next two minutes. The global switch, as a restart with `SEND_MODE=off`, answered again after 3 s, and 0 left in the next minute-tick. Back on, the messages continued, once each. **Railway is still not timed** |
| **7. Audit trail** | All 876 messages handed to the provider have an "allow" decision; all 1,120 blocked ones a "deny". One cart reminder (23:00:22) followed to the end: decision `allowed` in sandbox; journey `cart-abandonment` version 1, approved by the shop's admin at 21:57:50; consent `granted`, imported with the evidence "newsletter-signup v2 export 2026-11-20" and the date 2025-10-02. `engage:audit-verify`: the chain of 449 entries is intact |
| **8. Tenant isolation** | Suites `engageIsolation`, `engageTenancy`, `engageTenantGuard` passed |

These are local results. They show the mechanism, not the speed of the real server.

## 3. What was wrong

### Fixed in this change

| # | Fault | Fix |
|---|---|---|
| 1 | **"Turn sending on" could never be pressed.** The screen counted "sending is off" as something still missing. No shop could start, or start again after its own kill switch | `SettingsView.tsx`; the test now uses the server's real answer |
| 2 | `engage:simulate-carts -- --dispatch` failed every message (`no_adapter`) | The script loads the providers; new test |
| 3 | The import said `consents_skipped: 0` while consents were skipped | Counted; the old test had the wrong number written in |
| 4 | The import command showed 20 problems and no way to see the rest | `--all-problems` |
| 5 | The kit did not cover: shop events, the website, templates, segments and journeys | New parts 9 and 10; checklist steps 9a to 9d |
| 6 | Checklist order: a rehearsal needs `SEND_MODE`, the public addresses and "Turn sending on", which it named only at the last step | Reordered; step 13 now says to switch off before going live |
| 7 | Not said: which folder and variables the commands need, where to sign in, which "Settings" is meant | Added |
| 8 | Not said: Turkish Excel dates (`25.12.2025`) make the import skip the consent; orders fail a dry run before the customers exist; the lowest rate is 0.01 | Added |
| 9 | Not said: a campaign leaves at 200 messages a minute; a rehearsal triggers the warning `gate_denials_spike` | Added |
| 10 | Not said: a pop-up sign-up gives no permission to send email | Added |

### Proposed work packages

| WP | What | Why |
|---|---|---|
| WP-41 | API keys: a screen or an operator script to create, list and revoke them | The only step of the kit that needs hand-made HTTP with a platform token |
| WP-42 | Sending pace: more than 200 messages a minute, and a fair share for each shop | 100,000 messages need over 8 hours, one large campaign delays every other shop's cart reminders, and messages expire after 24 hours. Measure together with WP-32 |
| WP-43 | From pop-up sign-up to email permission | A newsletter pop-up collects addresses the shop cannot mail. Needs a legal answer first **[LC]**; belongs with PX-11 |

English pop-up templates are already planned as PX-05.

### Small things, not fixed

- `npm run create-admin` fails on a new database (`tenant_id` is empty). It is an older command and not in the kit.
- The hidden prompts show what is typed before the question appears. Wait for each question.
- `identifiers_skipped` can differ between dry run and real run (0 and 3 here).
- Rates below 0.01 cannot be entered, so the counted cost of email is too high.

## 4. What a local run cannot show

| Not shown | Why | Who, when |
|---|---|---|
| Domain proof of a website | Messign refuses local addresses on purpose. For this run it was set in the local database. So this run did not notice that the proof by **file** could not work on Node 20 or newer; that was found and fixed the same day in PX-03 | Operator, with the first real site. It worked on messign.com on 2026-12-25 |
| Email domain check, real delivery, bounces | No domain and no email account | Shop and operator |
| WhatsApp | No account for this shop | When used |
| SMS | Not built (WP-28 waits for documents) | – |
| İYS with a real account | Mock only | When used |
| Kill switch on Railway with a stopwatch | Not a local thing | Operator: `pilot-runbook.md`, section 6b |
| Master key change, restore from Railway's backups | Not part of this run | Operator, before the pilot |

**Notifications (the manual check in `website-push-architecture.md`).** Done here in a real Chromium: the prompt appears only after marketing consent, the permission is given, the worker file is installed and the browser makes a real subscription. The server then refused it, correctly: this test build of Chrome uses Google's staging address, which is not on the list of allowed push services. A real push already arrived in Chrome on messign.com on 2026-12-25. **Still to do by a person:** click counting, pause and resume, unsubscribing, withdrawing consent, and Safari, Firefox, Android and iPhone (`website-push-pilot-checklist.md`; also PX-14).

## 5. What is left before a real shop

1. The agreement, the Messign legal entity and the hosting position (gates 1 and 2) **[LC]**.
2. A real sending domain and email account for the shop, with the domain check passed.
3. The kill switch timed on Railway, and the alert addresses proven.
4. The request limits set from the shop's real traffic.
5. A decision on WP-41 and WP-42. WP-41 is needed for cart reminders to be set up without an engineer; WP-42 before a list of more than about 20,000 people.

## 6. Test runs for this change

Run one after the other on 2026-12-25, after merging `main` (`424a5bbb`), the server suite on a new local database.

| Suite | Passed | Failed | Skipped |
|---|---|---|---|
| Server | 3,314 | 0 | 9 (skipped by design, not part of this change) |
| Client | 1,913 | 0 | 0 |
| Website SDK | 344 | 0 | 0 |

One server file, the 100,000-row import, did not start in the full run: another test run on the same PostgreSQL changed the shared `messign_engage` role at the same moment (`tuple concurrently updated`). It passed when run again alone, and is counted as passed. Type-checks of server, client and SDK are clean.
