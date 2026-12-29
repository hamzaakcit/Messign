# Part 10: the website (consent bar, pop-ups, notifications)

Optional. A tenant that only sends email does not need this part. Everything is in the app under **Marketing > Website**; the technical reference is
`docs/engagement-platform/SDK.md`. Nothing here says that a consent text is sufficient: the tenant and its advisers write and approve the texts **[LC]**.

## Before you start (Messign operator, server variables)

| Variable | Without it |
|---|---|
| `ENGAGE_WEBSITE_ENVIRONMENT=production` | No website can be added |
| `WEBSITE_VISITOR_ISSUANCE=on` | Nobody can subscribe to notifications, and no visitor is recognised: unique impressions stay 0, and rules about earlier visits match nobody |
| `ENGAGE_VAPID_SUBJECT` (an https address or `mailto:`) | No notification is sent |
| `ENGAGE_WEBSITE_PUBLIC_API_ORIGIN` (this API's public address) | Notifications arrive, but clicks are not counted |

Every website may carry 600 page views a minute. Before a large shop goes live, ask for its busiest hour and set `ENGAGE_WEBSITE_SITE_PAGE_VIEWS=<installation id>=<page views a minute>` (several shops: separate them with commas). For a shop with 300,000 page views a day, 2400 is a good start. The installation id is the `installationId` in the answer to the site check (`/api/engage/website/v1/resolve`), seen in the browser's developer tools on the shop's page. See ADR-058.

## The steps (tenant admin, with whoever can edit the site)

| # | Step | Done when |
|---|---|---|
| 1 | **Add website**: the address exactly as visitors see it (`https://www.shop.com` and `https://shop.com` are different) | The site is listed |
| 2 | **Prove you own the domain**: a DNS record or a small file on the site | "Verified" with a date. Messign renews it by itself while the record or file stays: do not remove it |
| 3 | **Consent**: write the text visitors see. Switch on one text per language if the site has Turkish and English pages, then publish | Both texts show as published |
| 4 | **Add Messign to the site**: choose the consent bar language, create the code, paste it before `</head>` on every page. A site with two languages needs the code twice, once with `tr` and once with `en`, each on its own pages | The bar shows in the right language on each |
| 5 | **Turn the website on**. It starts in **test mode**: only browsers opened with a test browser link see pop-ups | A test browser sees the pop-up, an ordinary one does not |
| 5a | **Your look** (in Setup): let Messign read the home page, check the colours, font and logo it proposes, and save | New pop-ups start in the shop's colours |
| 6 | **Pop-ups**: take a template, change the text, publish it, make it active. **The ready-made texts are English: translate every one of them for a Turkish shop**, the button, the checkbox and the thank-you message too | The pop-up shows in the test browser |
| 7 | **Go live** | An ordinary browser sees it; the first answer shows under the pop-up's **Results** |

## Good to know

- **A pop-up sign-up is not permission to send email.** The checkbox "I want to receive marketing emails" is stored with the answer and as a customer, but it records no email consent, so campaigns leave that person out. To mail them, the shop imports the consent with its date and evidence (`csv-import-format.md`), after the tenant has decided that the text and the process are sufficient **[LC]**.
- Views and clicks are counted only for visitors who accept analytics. Saved forms are always counted. A visitor who answers before choosing in the bar gives 1 lead and 0 views.
- The bar and a pop-up can be on screen together on the first visit. A delay on the pop-up avoids it.
- The domain proof needs a public address, so this part cannot be rehearsed fully on a local computer.

## Notifications

Three more things: the worker file at `https://<shop>/messign-push-sw.js` (Setup offers it for download), a policy that includes **Essential** and
**Website marketing**, and the pop-up "Push opt-in prompt". That pop-up shows only to visitors who accepted marketing, in a browser that has not refused
notifications. Notifications are sent only with `SEND_MODE=live`; in sandbox only the test send works. Go through
`docs/engagement-platform/website-push-pilot-checklist.md` in real browsers before the first campaign.

**Cart reminder.** Website → Push → Cart reminder sends one notification to a subscriber who left something in the cart. The website first has to
report carts and orders (`docs/engagement-platform/SDK.md`, "Carts and orders"); the screen shows the two lines of code and whether they arrived. Try it
once yourself: accept the consent bar, put something in the cart and complete a test order, then press **Check again**. It has to be reported on every
way to pay, or buyers who pay the other way are reminded. An order that the same person makes in another browser does not cancel the reminder.
