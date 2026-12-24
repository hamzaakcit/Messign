# Sprint 07: product page framework, first slice (Email Marketing)

Branch `codex/public-sprint-07`, started from `origin/feat/growth-canvas-gallery` at `330903d3`. Page: `/products/email`
(`/en/products/email`, `/tr/products/email`). It is noindex and not linked from the live homepage. The homepage at `/`
and `main` are unchanged. Nothing was deployed to production.

**Approved:** the owner approved this page on 2026-12-22 as the model for the other product pages. The WhatsApp
Business, SMS Marketing and Web Push pages built on it are described in [`channel-pages.md`](channel-pages.md).
The On-site Marketing, Customer Journeys and Customer Intelligence pages are described in
[`engage-pages.md`](engage-pages.md). With them, all seven Sprint 07 product pages exist.

## Changes

- New Email Marketing page in the five blocks of master spec section 6: outcome hero, the "from idea to inbox" example,
  capability cards, use cases with expandable questions, related products with the way into the examples.
- The example has four steps: **Write** (marked Lucy Studio, content), **Personalize**, **Deliver** and **Results** (marked
  Messign Engage, campaign). The visitor can pick a prepared revision, edit the subject, switch preview width, type a
  sample name, turn the fallback text off and hold back part of the audience. All of it is local state.
- `previewLinks.ts` sends the `email` route to the new page, so the homepage Engage card and the header menu's Email item
  open it on preview pages. The live site's navigation is unchanged.
- The local review gallery (`main.tsx`) shows the same page. Changing language there returns to the gallery home; the
  served preview pages keep the page.
- No new images and no new dependencies. The picture is the Sprint 06 Auréa Skin product picture.

## Second pass

On branch `codex/public-sprint-07-polish`, after pull request 171 was merged and the owner asked for the page to be
improved. Same five blocks, same claims.

- The hero picture now shows the whole promise: the brief, the draft made from it and the email arriving.
- The **Write** step is laid out as the editor: name, version number, width switch, subject, email. A step with its tabs
  is at most 637 px tall on a laptop, so it fits a 1280 x 720 window. On a phone the width switch is hidden and the image
  is thinner, so a change button and the text it changes share the screen.
- **Personalize** also shows what two other recipients of the same send read.
- Each capability card has a small picture made from the same sample campaign. Use cases are drawn as three-step paths.
  Questions sit beside their heading.
- Type check, the 1268 client tests, the build and the browser checks below were run again on this version, with the same
  results.

## Building the next product page

`design-gallery/growth-canvas/product/ProductPage.tsx` draws the five blocks. A page supplies:

1. a `ProductPageContent` in English and Turkish,
2. a hero picture of its screen,
3. a small picture for each capability group,
4. its signature demo as children,
5. a small component in `site/growth/` using `PreviewPage`, a route in `App.tsx`, the path in `site/paths.ts` and its
   line in `previewLinks.ts`.

`emailCopy.ts`, `EmailDemo.tsx`, `emailExample.ts` and `EmailMarketing.tsx` are the worked example. No other product page,
route or placeholder was added.

## Claims

The page says it is an illustration with sample data and that nothing is generated or sent. Product screens are drawn in
HTML from the product's own fields; they are not screenshots. The capability register marks email design, drafts and
campaign send as **code present**, so the statements below describe what the code does. None has been checked against an
approved sending sandbox, and that check is still needed before release.

| Shown | Evidence in the repository |
| --- | --- |
| Draft from a description in English or Turkish; change the whole email or one section; earlier versions; desktop and mobile width | `client/src/features/email-studio/EmailStudioPage.tsx`, `components/EmailLiveCanvas.tsx`, mounted for engage tenants by `engage/MarketingEntry.tsx` |
| HTML templates, pasted HTML, versions that leave sent messages alone | `client/src/engage/TemplatesView.tsx` |
| Profile and event values with fallback text; a missing value without one blocks the message | `server/src/engage/templates/render.ts`, `messaging/gate.ts` (`checkContent`) |
| Send one template to a segment; hold-back group | `client/src/engage/CampaignsView.tsx`, `server/src/engage/campaigns/campaigns.ts` |
| Segments from customer details, order history and consent | `server/src/engage/segments/definition.ts` |
| Journeys approved before they start; event trigger | `server/src/engage/journeys/journeys.ts`, `client/src/engage/journeyForm.ts` |
| Consent, suppressed addresses, quiet hours, frequency limit, monthly budget, unsubscribe link | `server/src/engage/messaging/gate.ts` |
| Sent or delivered, blocked with reason, failed or bounced | `client/src/engage/CampaignsView.tsx` (`CampaignPanel`) |
| Profiles and events through the API | `server/src/engage/v1Routes.ts`, the developer pages |
| Accounts are set up by the Messign team | `client/src/site/ContactPage.tsx` |

Deliberately not on the page:

- **Open and click rates.** The email events the code records are sent, delivered, failed, bounced and complained.
- **A drag-and-drop editor.** It exists only in the Company-OS screens, which engage tenants do not get.
- **Scheduling a campaign, or a second person approving one.** A campaign sends when it is started.
- Conversion uplift or revenue figures, the sending provider, delivery guarantees and compliance statements.

The example's figures are invented and add up to the 940 people with consent.

## Owner decisions

- **"Book a demo" is not on the page.** The site has no demo request flow; the access page says so. The hero offers
  "Walk through the example" and "How to get access". Adding a demo button needs a real destination.
- The homepage heading "One prompt. An entire campaign." is still open from Sprint 06.

## Verification

- Type check passed. Client tests: 161 files, 1268 tests passed, including 19 new ones in
  `client/src/__tests__/site/emailMarketing.test.tsx`. One homepage test now expects the Email card to open the new page.
  No server files changed, so server tests were not run.
- Production build served locally, Chromium, Firefox and WebKit, English and Turkish at 320, 390, 768, 1280 and 1440,
  each of the four steps with all questions open, a 70-character subject, a long name and the blocked state: no horizontal
  overflow or clipped boxes, and no target under 24 px.
- axe (WCAG 2.0 to 2.2, A and AA rules), Chromium at 390 and 1440 for every step, and the blocked delivery state at 390:
  no violations.
- Keyboard: hero action, step tabs by arrow keys with a visible focus ring, the Next button, deep link, language change,
  homepage card, header menu and mobile drawer. Reduced motion stops the step fade.
- 84 link visits from the page in both languages: none led to the not-found page and every anchor existed.
- No `/api` or socket request. The only outside requests were the Google Fonts that `index.html` already loads.

## Open items

- Turkish copy added in this sprint needs native editorial review.
- Screen-reader, real-device and Safari checks, and field performance, are still open.
- With WCAG 1.4.12 text spacing applied at 320 px, the English header scrolls sideways by 14 to 22 px. It is the shared
  header's menu button, and `/lucy-studio` and `/growth` do the same.
- On `/lucy-studio` the focus ring of the selected format tab is dark on a dark background. Not changed here.
- The shared footer's "Email" link still opens the Engage page's email section, because live pages use the same footer.
- The release build profile (`sprint02`, `sprint03`) still treats `/products/email` as a section of the Engage page.
  Moving the new page into it belongs to the release cutover.
