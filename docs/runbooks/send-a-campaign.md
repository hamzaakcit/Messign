# Send one email or WhatsApp message to a segment now (campaigns, ADR-018, ADR-025)

On the Marketing page (`/marketing`): **Campaigns** tab, or the **Send an email now** button in the CMO column. An admin of the organization sends; any user of the organization reads.

## Send

1. Have a template (**Templates**) and a segment (**Segments**). An email template needs an unsubscribe link (the starter has one). A WhatsApp template is registered from one Meta approved (see `whatsapp.md`); the campaign sends on the template's channel.
2. **Send an email now**: name it, choose the template and the segment, optionally hold back a share of customers (0 to 50%).
3. **Check who would receive it**. You see the template and its subject, how many customers are in the segment, and how many of them have consent for the channel (email consent; for WhatsApp, WhatsApp consent and a phone number). Only those receive it. You also see whether sending is ready, and if not, why.
4. Tick the confirmation and press **Send now to N customers**. The campaign opens with its progress and, as messages go through the send gate, its results: delivered, blocked and why.

**Send now** answers at once, however many customers there are. They are then added in the background: the campaign shows **Finding the customers…**, then **Adding customers… N of M**. You can close the page. After a break (a deploy, a crash) it goes on by itself, within about a minute. There is no limit on the number of customers.

Pressing Send twice, or retrying after an error, is the same campaign: it sends nothing twice.

## When it says sending is not ready

A campaign is refused before anything is written, with every reason. Each reason has one fix; most are on the Settings screen (WP-22), the rest are an operator's:

| Reason | Fix |
|---|---|
| Sending is switched off on this server | Set `SEND_MODE=sandbox` (or `live`) on the server and restart. Off is the default. |
| Sending is not enabled for this organization | Settings > Sending > **Turn sending on** (it refuses while anything else on this list is missing) |
| No email sending account is set up | `npm run engage:add-account` (see `ses-sandbox-setup.md`, step 2) |
| More than one email sending account is active | Disable all but one (an enrollment with two accounts fails rather than guess). |
| The email account is in test mode, but sending runs live (or the reverse) | Sandbox needs a `test` account, live needs a `live` account. |
| No email rate card, or no monthly budget cap | Settings > Budget caps and rates: the gate blocks every message without them. |
| Unsubscribe links cannot be built | Set `ENGAGE_PUBLIC_APP_URL` (where the web app is served) and `ENGAGE_PUBLIC_API_URL` (where this API is reachable) to https URLs on the server. Without them no marketing message can be created. |
| The company details under every email are not set (live only) | Settings > At the bottom of every email: trade name and MERSIS number, or a sole trader's name and tax or identity number. The server writes them into every email from then on (ADR-067). |
| Where answers go is not set (live only) | Settings > Where answers go: an address somebody reads. It also stands at the bottom of every email. |
| Readiness items not recorded yet (live only) | Record `dpa_signed` for the organization in Settings. `email_domain_authenticated` cannot be typed in: name the DKIM selectors in Settings > Email domain and run the check (it needs SPF, DKIM and DMARC in DNS, and a pass older than 30 days no longer counts). Messign also re-checks about once a day and renews the item, or removes it when a record is really gone; if the item disappears, open Settings > Email domain to see which record is missing). |

In **sandbox** mode only addresses on the sandbox allow-list receive the email; the others show as blocked (`not_allowlisted`). That is the safe way to try a campaign.

## What the results mean

- **Customers with consent** is how many were added to the campaign. Customers without consent for the channel (and, for WhatsApp, without a number) are left out and are not listed as blocked.
- **Waiting** (WhatsApp): a WhatsApp account may start conversations with a limited number of new customers a day (250 at first). Beyond it, messages wait for the window and are sent then (`account_pacing`). A message that would expire first is blocked with `account_limit_reached`.
- Messages are **delivered**, or **blocked** by the send gate (suppressed address, not on the allow-list, quiet hours deferral, frequency cap, budget). The customer's page shows each decision and the consent in force at that moment.
- **At night** a campaign waits. A shop created since 2027-01-01 starts quiet from 21:00 to 09:00 (ADR-066); Settings, "Quiet at night" changes it. Older shops keep what they had.
- A message of an automation that waited is refused with `no_longer_needed` when the customer has ordered meanwhile, and with `journey_stopped` when the automation was stopped. Both are as intended.
- A live campaign email that was made before the two above were set is refused with `company_missing`. Set both and send the campaign again.
- A campaign that ended early says why (the journey was stopped, the segment version could not be found, or nobody in the segment had consent when it looked).

## For operators

- A campaign is a one-step journey (key `campaign-<hash>`), approved and activated by the admin who pressed Send. It does not appear in the Journeys list.
- The journey tick adds the customers (ADR-055). A campaign that stays at `sending` for minutes has an error in the server log: `campaign enrollment failed`, with its id; the tick tries again every minute.
- **Finish sending** appears only for a campaign that an older server left unfinished (`POST /api/engage/campaigns/:id/resume`).
- A server without the job queue (`ENABLE_PG_BOSS=false`) does not add a campaign's customers or turn them into messages by itself: the scheduled tick does. Use a server with the queue.
