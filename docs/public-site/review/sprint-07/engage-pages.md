# Sprint 07: On-site Marketing, Customer Journeys and Customer Intelligence pages

Branch `feat/sprint-07-remaining-pages`, started from `origin/feat/growth-canvas-gallery` at `791d09e2`. Pages:
`/products/on-site-marketing`, `/products/customer-journeys`, `/products/customer-intelligence` (with `/en/` and `/tr/`),
on the Email page model approved on 2026-12-22. All are noindex and not linked from the live homepage. Nothing was merged
to `main` or deployed.

## What each page shows

| Page | Example, three steps | Marked as an illustration |
| --- | --- | --- |
| On-site Marketing | Answer the consent bar, shop while the event list fills, lay out a pop-up draft | The whole example is labelled simulated |
| Customer Journeys | Set up and approve a journey, move seven days and place an order, compare with the held-back group | The seven-day clock: Messign has no preview or fast-forward |
| Customer Intelligence | One customer's record, a segment with a live count, whether a message goes out | Invented customers |

A change carries on: the consent answer decides which events are kept, and an order or an unsubscribe changes the segment
and the message decision. All of it is local state; no `/api` request is made.

## Links and shared parts

- The header's Products menu on preview pages gains **On-site Marketing**. Customer Journeys, Segmentation and Customer
  Profiles now open the new pages; the last two share Customer Intelligence, which covers both.
- The homepage cards "Explore journeys" and "Explore customer profiles" lead to the new pages. "Try a pop-up" is unchanged.
- `sharedCopy.ts` gains four related-product cards. Switched-off choice buttons in every example now look switched off
  (`demo.css`); this also touches the four earlier pages.

## Decisions and limits

1. **Pop-ups are shown as drafts only.** Since pull request 180 reached `main` on 2026-12-24 the app can also edit wording,
   images and colors and preview the result, and the page says so. It still has no publish button, and nothing chooses
   who sees a pop-up. *Superseded on 2026-12-24:* pull request 179 added publishing, and pull request 188 made test mode
   count. The page now says that pop-ups can be published and that visitors see them once the website is live.
2. **Not today, and said so:** spin to win, product recommendations, AI search, social proof. Personalization is named
   only as a consent category.
3. **The spec's "open" action is not in the journey example,** because Messign does not record email opens. The visitor
   orders or does nothing.
4. **No prompt-to-journey.** The page says Lucy does not build journeys today.
5. **The consent bar's own buttons and category names are English only** (`sdk/src/banner.ts`). The page says this in both
   languages, and says that the Turkish example is translated. *Superseded on 2026-12-24:* pull request 184 added Turkish
   labels (`sdk/src/bannerCopy.ts`), and the page now says English or Turkish.

## Claims

Checked in `origin/main` at `3622bd84` on 2026-12-24. None was checked against a live tenant.

### On-site Marketing

| Shown | Evidence in the repository |
| --- | --- |
| Consent bar: position, light or dark, accent; answer can be changed | `sdk/src/banner.ts` |
| Four consent categories; a new policy version asks again | `client/src/engage/ConsentPolicyView.tsx` |
| Page views and reported events, kept only with consent | `sdk/src/runtime.ts`, `server/src/engage/website/events.ts` |
| Daily chart against the previous period | `client/src/engage/WebsiteAnalytics.tsx` |
| Visitors under a random identifier, not joined to customers | `server/src/engage/website/`, `pushAudience.ts` |
| Nine formats, parts, editing, preview by screen size, save draft | `client/src/engage/popupEditor/` |
| Notifications: audience by page, schedule, clicks | `server/src/engage/website/pushCampaigns.ts` |

The event names in the example are the sample store's own. "Rejected" and "not answered" share one button because both
mean that nothing is recorded.

### Customer Journeys

| Shown | Evidence in the repository |
| --- | --- |
| Starts: event, segment on a schedule, customer date, API | `server/src/engage/journeys/definition.ts`, `client/src/engage/journeyForm.ts` |
| Wait, wait for an event, branch, email or WhatsApp, "WhatsApp if they can get it" | the same files |
| An order ends it; draft, approve, activate; stop for everyone | `client/src/engage/JourneysView.tsx`, `definition.ts` |
| Held-back group, 24 h / 72 h / 7 days, 95% interval, revenue per customer | `server/src/engage/analytics/`, `client/src/engage/JourneyResults.tsx` |
| Checks before each marketing message | `server/src/engage/messaging/gate.ts` |

The example's interval uses the product's own formula (`analytics/stats.ts`). The small and the large sample have the same
rates, so only the number of customers makes the difference clear.

### Customer Intelligence

| Shown | Evidence in the repository |
| --- | --- |
| Search by email or customer number; events, journeys, addresses, consent history | `client/src/engage/CustomersPage.tsx`, `CustomerDetailPage.tsx` |
| Segments over details, orders and consent, all or any; count before saving; versions | `server/src/engage/segments/definition.ts`, `client/src/engage/SegmentsView.tsx` |
| Sent, delayed or blocked, with reasons; quiet hours delay, the rest block | `server/src/engage/messaging/gate.ts` |
| Unsubscribing withdraws consent and suppresses the address | `server/src/engage/unsubscribe.ts` |
| Add one customer by hand; data by API or CSV file, no upload screen | `client/src/engage/NewCustomerPanel.tsx`, `server/src/engage/import/` |

The example puts events and consent changes in one list; the app shows them in separate sections. Not on the page:
predictions, scores, AI insights, attribution.

## Verification

- Type check and build passed. Client tests: 162 files, 1356 tests passed, 42 of them new in
  `client/src/__tests__/site/channelPages.test.tsx`. No server files changed, so server tests were not run.
- Built site in Chromium, Firefox and WebKit, both languages at 320, 390, 768, 1280 and 1440, every step and its main
  states, all questions open: 768 states with no horizontal overflow, clipped or spilling text, target under 24 px or page
  error.
- axe (WCAG 2.0 to 2.2, A and AA rules), Chromium at 390 and 1440: 102 runs, no violations. The first run found
  unreadable text in the On-site hero and behind the pop-up; both were fixed.
- Keyboard: 110 focus stops in the examples, each with a visible ring.
- 51 distinct links from the three pages in both languages, including the open Products menu: every page and anchor existed.
- No `/api` or socket request.

## Open items

- Turkish copy needs native editorial review.
- Screen-reader, real-device and Safari checks, and field performance, are still open.
- The local review gallery (`growth-canvas/main.tsx`) lists the pages but was not opened in a browser.
- Outside this task: the consent bar needs Turkish button labels before a Turkish store can use it as shown.
