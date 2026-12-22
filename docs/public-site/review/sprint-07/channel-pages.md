# Sprint 07: WhatsApp Business, SMS Marketing and Web Push pages

Branch `feat/sprint-07-channel-pages`, started from `origin/feat/growth-canvas-gallery` at `2de660e7`. The owner approved
the Email Marketing page as the model on 2026-12-22. Pages: `/products/whatsapp`, `/products/sms`, `/products/web-push`
(with `/en/` and `/tr/`). All are noindex and not linked from the live homepage. Nothing was merged to `main` or deployed.

## Decide before release

1. **Messign cannot send SMS today.** Engage has no SMS provider adapter, campaigns and journeys send email and WhatsApp
   only, and segments cannot filter by SMS consent. The SMS page therefore claims drafting, permission records and customer
   records, says "Not today" in its questions, and labels the count and phone steps as illustrations. Decide whether the
   page ships like this, waits for SMS sending, or leaves the Products menu until then.
2. **No assisted support on WhatsApp.** The spec asks for a conversation leading to an order or assisted support. Messign
   has no chat inbox and reads replies only for stop requests, so the example ends in an order or an opt-out.
3. **The header's Products menu now lists all three pages** on preview pages. The live site's navigation is unchanged.

## What each page shows

| Page | Hero | Example, three steps |
| --- | --- | --- |
| WhatsApp Business | Cart event, template, order | Template with its values, the conversation as the customer taps it, example results |
| SMS Marketing | Brief, text, checks | Write (prepared drafts), length and segments, phone preview with sender, opt-out and permission |
| Web Push | Subscribe, notification, click | A drawn permission prompt, the notification with audience and timing, example results |

The examples run on local state. They make no `/api` request, and the Web Push page never touches the browser's
notification or service worker APIs. Results figures are invented and add up.

## Shared parts

`product/DemoParts.tsx` and `product/demo.css` hold what every example shares (steps, owner label, hero path, checks,
results). `product/sharedCopy.ts` holds the common words and related-product cards. The Email example was moved onto
them; its `gc-mail-*` rules are now only about the email itself. The one visible change to Email is that the "Next"
button's keyboard focus ring is the lighter blue of the other demo controls.

## Claims

None of these channels has been checked against a provider; the capability register marks them **code present**.

### WhatsApp Business

| Shown | Evidence in the repository |
| --- | --- |
| Templates from the tenant's own account, with Meta's status | `server/src/engage/whatsapp/`, `client/src/engage/WhatsappTemplateForm.tsx` |
| Customer, event or sender values with fallback text; text header and link button | `client/src/engage/WhatsappTemplateForm.tsx` |
| Draft the wording with Lucy | `client/src/engage/LucyMessagesView.tsx` |
| One template to a segment; hold-back group | `server/src/engage/campaigns/campaigns.ts` |
| Journeys started by an event, waiting for an order, approved before they start | `server/src/engage/journeys/definition.ts` |
| Consent and number, quiet hours, frequency limit, monthly budget, daily account limit (250 to start) | `server/src/engage/messaging/gate.ts` |
| Stop requests become opt-outs | `server/src/engage/whatsapp/inbound.ts`, `whatsapp/format.ts` |
| Sent or delivered, blocked with reason, failed | `client/src/engage/CampaignsView.tsx` |

Not on the page: read receipts (a read is recorded as delivered), media headers, a chat inbox, campaign scheduling.

### SMS Marketing

| Shown | Evidence in the repository |
| --- | --- |
| Draft and revise in Turkish or English, up to 320 characters, copy | `client/src/engage/LucyMessagesView.tsx`, `server/src/engage/lucyMessageRoutes.ts` |
| SMS consent with its date and source; suppressed numbers | `client/src/engage/CustomerDetailPage.tsx` |
| Customers and consent from a CSV file or the API | `server/src/engage/import/`, `server/src/engage/v1Routes.ts` |
| A journey branch can read SMS consent | `server/src/engage/journeys/definition.ts` |
| Email and WhatsApp drafts from the same brief; campaigns send those two | `LucyMessagesView.tsx`, `campaigns/campaigns.ts` |

- CSV import has an endpoint and a script but **no screen** in the client. The page says "from a CSV file" without naming one.
- The count follows GSM 03.38: 160 characters a part, or 153 when split; 70 and 67 with a character outside it. The
  question about it says some routes use a Turkish alphabet and count differently.
- Putting a customer's name into a text is not a product feature, which is why that step is labelled an illustration.
- Not on the page: sending, scheduling, delivery statuses, any provider.

### Web Push

| Shown | Evidence in the repository |
| --- | --- |
| Subscribe only from the site's own button; unsubscribe | `sdk/src/runtime.ts` |
| Title, message, icon, image, two buttons, own-origin destination, test to own browser | `server/src/engage/website/pushCampaigns.ts`, `client/src/engage/WebsitePush.tsx` |
| Audience rules; send now or schedule; pause, resume, cancel | `server/src/engage/website/pushCampaigns.ts`, `pushAudience.ts` |
| Website marketing consent rechecked at dispatch | `server/src/engage/website/pushDispatch.ts` |
| Queued, accepted, failed, clicks by button | `server/src/engage/website/pushCampaigns.ts`, `pushClick.ts` |
| Verified domain and service worker file; iPhone needs the Home Screen | `server/src/engage/website/dnsVerify.ts`, `sdk/` |

Not on the page: audience estimates (pull request 173 is still open), Lucy drafting push, quiet hours or frequency limits
(push has none), delivery or view figures.

## Verification

- Type check and build passed. Client tests: 162 files, 1314 tests passed, including 46 new ones in
  `client/src/__tests__/site/channelPages.test.tsx`. No server files changed, so server tests were not run.
- The Email page was compared pixel by pixel before and after the shared parts moved (1280 and 390, both languages, four
  steps): 12 of 16 identical, four differ only by font smoothing inside one code label.
- Built site, Chromium, Firefox and WebKit, the three new pages and Email, both languages at 320, 390, 768, 1280 and 1440,
  every step with long inputs, blocked states and all questions open: 600 states with no horizontal overflow, clipped box,
  target under 24 px or page error.
- axe (WCAG 2.0 to 2.2, A and AA rules), Chromium at 390 and 1440 on the three new pages: 64 runs, no violations.
- Keyboard: 34 focus stops in the three examples, each with a visible ring. WCAG 1.4.12 text spacing at 320 px: the page
  content does not overflow.
- Each example step fits a 1280 x 720 window.
- 162 link visits from the three pages in both languages: every page and anchor existed.
- No `/api` or socket request and no permission request. The only outside requests were the Google Fonts that
  `index.html` already loads.

## Open items

- Turkish copy needs native editorial review.
- Screen-reader, real-device and Safari checks, and field performance, are still open.
- The local review gallery (`growth-canvas/main.tsx`) lists the pages but was not opened in a browser.
- Outside this task: web push dispatch (`server/src/engage/website/pushDispatch.ts`) does not go through the send gate or
  check `SEND_MODE`, although `CLAUDE.md` requires both for every send.
