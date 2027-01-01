# Onboarding checklist (WP-33)

One checklist per tenant, mapped **1:1 to what the send gate enforces**. The two machine-checked tables below are compared with the code by a test
(`engageOnboardingChecklist.test.ts`): a readiness item added to or removed from `REQUIRED_READINESS` (`server/src/engage/messaging/gate.ts`) without
this file changing fails CI, and so does a setup problem the Settings screen can report that this file does not mention.

This is a technical checklist. It does not say that a tenant meets any law or regulation. Everything marked **[LC]** needs legal confirmation by the
tenant's and Messign's advisers before the first real customer message. Messign records what a tenant states (a readiness item is a statement with an
optional evidence link); the one exception, `email_domain_authenticated`, comes from a DNS check.

How to read "Who": the **tenant** is the sender and the data controller; **Messign** is the software and processor (`docs/compliance/tr-messaging-obligations.md`).

## A. Readiness items (`engage.tenant_readiness`)

Needed only in `SEND_MODE=live`; sandbox does not ask for them. Recorded in Settings > Readiness (admin) or `PUT /api/engage/settings/readiness/:channel/:item`
with a value (who confirmed it and when, up to 200 characters) and an optional https evidence link. A channel's items are needed only for that channel.

<!-- readiness-items:start -->
| Channel | Item | Who provides it | What to record (value and evidence) | Where it comes from |
|---|---|---|---|---|
| `email` | `dpa_signed` | Tenant and Messign | "Signed 2026-xx-xx by <name>, version <x>"; evidence link to the stored copy | The processor agreement, kit part 1 **[LC]**. Needs a Messign legal entity (D-03) |
| `email` | `email_domain_authenticated` | Tenant (DNS) | Not typed in: set by the email domain check in Settings > Email domain | SPF, DKIM and DMARC records, `dns-and-email.md`. A pass older than 30 days no longer counts; Messign re-checks about daily |
| `sms` | `dpa_signed` | Tenant and Messign | As above | Same agreement |
| `sms` | `btk_sender_id` | Tenant, through the operator or provider | "Sender name <başlık> approved on <date> for <unvan>"; evidence link | The başlık application and its approval, `sms-baslik-iys.md`. SMS is not built yet (WP-28) |
| `sms` | `iys_brand_code` | Tenant | "İYS number <n>, brand number <m>"; evidence link | The tenant's İYS registration, `sms-baslik-iys.md` **[LC]** |
| `whatsapp` | `dpa_signed` | Tenant and Messign | As above | Same agreement |
| `whatsapp` | `waba_verified` | Tenant | "Business verified on <date>, WABA <id>"; evidence link (a screenshot of the Meta Business verification page) | Meta business verification, `whatsapp-waba.md` |
<!-- readiness-items:end -->

## B. Setup the gate and the Settings screen also check

Not readiness items, but each one makes the Settings screen say "Sending cannot be turned on yet" or makes the gate hold or deny every message. The first
column is the exact problem code (`readinessOn` in `server/src/engage/campaigns/campaigns.ts`, and the gate's own codes).

<!-- setup-codes:start -->
| Code | What it means | Fix | Who |
|---|---|---|---|
| `send_mode_off` | The server's `SEND_MODE` is off (the default) | Operator sets `sandbox` for a rehearsal, `live` for the pilot environment only, after gates 1 to 3 are green | Messign operator |
| `tenant_send_disabled` | The tenant's own switch is off (the kill switch; it starts off) | Settings > Sending > Turn sending on, after everything else on this page is clear. The request is refused while anything is missing | Tenant admin |
| `no_email_account` | No active email account | Operator stores it with `npm run engage:add-account` (secrets typed at hidden prompts), see `dns-and-email.md` | Messign operator, with the tenant's ESP keys |
| `email_account_ambiguous` | More than one active email account | Disable all but one | Messign operator |
| `account_mode_mismatch` | The account is `test` but the server runs live, or the reverse | Sandbox needs a `test` account, live needs a `live` account | Messign operator |
| `no_rate_card` | No marketing rate card (the cost of one message) | Settings > Budget caps and rates | Tenant admin |
| `no_budget_cap` | No monthly budget cap for the channel | Settings > Budget caps and rates | Tenant admin |
| `public_links_missing` | `ENGAGE_PUBLIC_APP_URL` or `ENGAGE_PUBLIC_API_URL` is not an https URL on the server, so unsubscribe links cannot be built | Operator sets both variables in Railway | Messign operator |
| `no_company` | Live mode only: the company details that stand at the bottom of every email are not set | Settings > At the bottom of every email: trade name and MERSIS number, or for a sole trader name and tax or T.C. identity number **[LC]** | Tenant admin |
| `no_reply_address` | Live mode only: nobody said where answers to an email go | Settings > Where answers go: an address somebody reads | Tenant admin |
| `company_missing` | Live mode only: a campaign email does not carry the two above, for example because it was made before they were set. It is denied. Not shown by the readiness check: it appears as a gate denial | Set both, then make the email again | Tenant admin |
| `readiness_missing` | Live mode only: one of the items in section A is not recorded for the channel | Record it (section A) | Tenant admin |
| `sender_identity_mismatch` | The email account's From name differs from the sender name in Settings. Every message is denied. Not shown by the readiness check: it appears as a gate denial and as an attention item | Make them the same text. The sender name: Settings > Sender name. The From name: the account's `from_name` setting, changed by rotating the account (`POST /api/engage/channel-accounts/:id/rotate` with `config.from_name`, or a new `engage:add-account --config from_name=...`). No sender name set, or no From name on the account, is not a mismatch | Tenant admin and operator |
<!-- setup-codes:end -->

## C. The sequence

**For the operator's commands:** run them in a terminal in the `server/` folder of the repository, after `npm install`. Each one needs the address of the
database it works on:

| Command | Variables it reads |
|---|---|
| `engage:provision` | `DATABASE_ADMIN_URL` |
| `engage:add-account`, `engage:kill-switch-drill`, `engage:simulate-carts -- --dispatch` | `ENGAGE_DATABASE_URL`, and the server's own `ENGAGE_MASTER_KEY` and `ENGAGE_MASTER_KEY_ID`. The first two commands can ask for the key at a hidden prompt (`--ask-master-key`): wait for each question before you type or paste. The last two also need `ENGAGE_PUBLIC_APP_URL` and `ENGAGE_PUBLIC_API_URL` |
| `engage:import`, `engage:allowlist`, `engage:api-key`, `engage:simulate-carts -- --install` | `ENGAGE_DATABASE_URL` |

A remote database is refused unless the operator allows it for that one command: `docs/runbooks/release-and-rollback.md`, "Credential isolation". Coding
agents never do this.

Use this order; each step names the screen or command and what "done" looks like. Items that wait for the tenant's paperwork are the ones that set the
date; the rest is the same day.

| # | Step | Done when |
|---|---|---|
| 1 | Processor agreement signed (kit part 1) **[LC]**; hosting and transfer position confirmed **[LC]** (pilot gates 1 and 2) | Signed copy stored; `dpa_signed` recorded for each channel to be used |
| 2 | Create the tenant: `npm run engage:provision` (operator terminal). The admin changes the one-time password at first login | The admin signs in at `https://<app host>/login`, opens **Marketing** and sees the **Settings** tab |
| 3 | Settings > Sender name: the name customers know the shop by | Saved; the card no longer says "Not set" |
| 3a | Settings > Where answers go, and At the bottom of every email: an address somebody reads, and the company details | Both rows show what was entered; a preview of a template ends with these lines |
| 4 | Email: DNS records on the sending subdomain, ESP account, `engage:add-account` with `from_name` **equal to the sender name** | Settings > Channel accounts shows one active email account in the right mode |
| 5 | Settings > Email domain: name the DKIM selectors, run the check | The item `email_domain_authenticated` shows "Checked" |
| 6 | Settings > Budget caps and rates: a marketing and a transactional rate card and a monthly cap for each channel | The Sending card no longer lists them. The amount is the cost of **one** message in the currency you choose, at least 0.01. An email can cost less than that: enter 0.01, and set the cap knowing that the counted cost is then too high |
| 7 | CSV exports: customers, consents with evidence, orders (`csv-templates/`); import with the dry run first | Order of files: customers, consents, orders. A dry run of the orders is only meaningful after the customers are really imported (before that, every order is rejected as an unknown customer). Dry run says 0 rejected rows you care about, and `consents_skipped` is 0 or explained; the real import ends with the same counts (`identifiers_skipped` can differ by a few) |
| 8 | İYS (if the tenant uses it): connect, check, first sandbox verification (`docs/runbooks/iys-sync.md`) | Settings > İYS says ok |
| 9 | WhatsApp (if used): `whatsapp-waba.md` | Settings > WhatsApp checklist green; `waba_verified` recorded |
| 9a | Operator sets `SEND_MODE=sandbox`, `ENGAGE_PUBLIC_APP_URL` and `ENGAGE_PUBLIC_API_URL` on the server. The tenant presses **Turn sending on**: a rehearsal needs the switch on as well, and in sandbox only allow-listed addresses receive anything | The Sending card says "Server mode: sandbox" and "Sending is on" |
| 9b | Content (tenant admin): **Templates** (name, key, subject, text; the unsubscribe link must stay in, and the starter text is English), **Segments** (for example "has email consent"). A key is typed by hand: lower-case letters, digits and hyphens | One template and one segment saved; the segment's count looks right |
| 9c | Cart reminder, if used: the operator runs `npm run engage:simulate-carts -- --org <uuid> --install`, which adds two templates and a **draft** journey; the tenant reads and edits the texts, then presses **Approve** and **Activate** on the **Journeys** tab. The operator creates the key for the shop's server: `npm run engage:api-key -- create --org <uuid> --name "Shop backend"`. The shop's events: `shop-events.md` | The journey is active and names its approver; `engage:api-key -- list` shows the key as used; a test event starts the journey |
| 9d | Website, if used: `website-setup.md` | The consent bar and one pop-up show on the shop's site |
| 10 | Rehearsal in `SEND_MODE=sandbox` to the staff allow-list (Phase A of the pilot design): one campaign, one unsubscribe, one STOP. The operator puts the staff addresses on the sandbox allow-list: `npm run engage:allowlist -- add --org <uuid> --channel email --value <address> --label staff` (a terminal script; there is no Settings screen for it) | Messages arrive only to allow-listed inboxes; the unsubscribe blocks the next send. Customers who are not on the list show as blocked (`not_allowlisted`), and the ops check warns `gate_denials_spike` for the same reason: both are expected in a rehearsal |
| 11 | Pilot success criteria and holdout agreed (B7, D-08, D-11) | Written down and signed off by both sides |
| 12 | Kill-switch drill on the pilot environment with a timer (`docs/runbooks/pilot-runbook.md`) | Both switches timed; result recorded |
| 13 | The tenant presses **Turn sending off** (it was on for the rehearsal). Operator stores the `live` account, disables the `test` one and sets `SEND_MODE=live` in the pilot environment; the readiness items of section A are recorded; the tenant presses **Turn sending on** | The Sending card says on; the first message is a staff member's |

Gate 3 of the pilot gate list ("`send_enabled` set through readiness checks; `SEND_MODE=live` only in the pilot environment") is step 13. Gates 4 to 8
are evidenced on synthetic tenants (`docs/quality/e2e-report-wp30.md`, `docs/quality/business-start-dry-run-wp34.md`) and are re-run, not re-argued, per tenant.

**How long a campaign takes.** The account's own limit decides. The server sends for about 50 seconds of every minute, so at 14 messages a second 5,000 customers take
about 7 minutes and 100,000 about 2 hours 25 minutes. An SES account without `max_per_second` sends only 1 a second: 5,000 customers take over 1.5 hours and 100,000 do not fit
in the 24 hours a message waits. Enter the real figure before the first large campaign (`docs/onboarding/dns-and-email.md`). Other tenants' campaigns do not hold this one up in a queue; they share the server's speed.
