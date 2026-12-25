# Sprint 09: Solutions, first slice

On `feat/sprint-09-solutions`, based on `main` at `97a0c943`, with `1714e5b5` merged in. Six noindex pages in English and Turkish. Scope: section 8 of the
master spec, which is not on this branch; it was read from the owner's checkout. Nothing was merged or deployed to production.

## Pages

| Address | What it does |
| --- | --- |
| `/solutions` | "Your industry. Your possibilities." One switch changes the brand, picture, message, automations and links together. Leads to the industries, two goals and the three older solution pages |
| `/solutions/industries/e-commerce` | Safari Athletics: two reminders, exit pop-up with a code, second order, quiet customers |
| `/solutions/industries/fashion` | Maison Velin: first look for loyal customers, back in your size, launch pop-up, care after delivery |
| `/solutions/industries/beauty-cosmetics` | Auréa Skin: time for a new one, the next step, special day, first-visit pop-up |
| `/solutions/goals/cart-recovery` | One customer's cart in three moments, then two reminders, the right channel, a pop-up, a notification |
| `/solutions/goals/retention` | From the first order to the second, then second order, reorder, quiet customers, special day |

- **One system.** Industry pages have a hero, a campaign in three places, a playbook of four automations and a closing step. Goal
  pages have the same blocks, with a short story in place of the campaign. The code is in
  `client/src/site/design-gallery/growth-canvas/solution-pages/`.
- **The switch.** On the overview and goal pages it stays on the page and keeps the industry in the address (`?industry=`), so it
  survives a reload and a change of language. On industry pages it leads to the other industry pages.
- **Each automation** shows its steps, what it needs, the message, and the product page behind it. Shared automations have
  their own timing and words in each industry.
- **Closing step.** An industry opens its own example in the Experience Center (`/experience/email?idea=…`). A goal opens the Time
  Machine with a matching journey; that journey is the Time Machine's own sample and does not carry the industry.
- **Links.** The homepage's Solutions section has a row with the three industries and all solutions. The header menu shows the new
  pages by itself.
- **Older addresses.** `/solutions/engagement`, `/automation`, `/enterprise` and `/wholesale` are unchanged. `/solutions` used to be
  a not-found page. In the other languages the new addresses still are.

**Also changed:** the Experience Center has a fourth idea, "The first cool evening" (Maison Velin), so that fashion has an example
to open. It works in all formats and with the brand form.

**Pictures.** No image was generated. The knitwear pictures and the shoe in a shop window are crops of
`client/public/assets/engage-cinema-v3/alex-shops-poster.webp`, which the homepage film already uses.

## Claims

Checked in the code of `origin/main` at `97a0c943`; the changes up to `1714e5b5` (pull request 203) were read as well and change none of them. None was checked against a live account.

| Shown | Evidence |
| --- | --- |
| A journey starts from an event the store sends, waits, branches, sends, and ends at an order | `server/src/engage/journeys/definition.ts` (`trigger`, `steps`, `exit_when`), `engine.ts` |
| "An order with the night cream": a journey starts only for one product | the event filter in `definition.ts`, `client/src/engage/journeyForm.ts`; the store must send the product as a field of the event |
| WhatsApp if the customer can get it, otherwise email | `reachable.whatsapp` in `definition.ts`; the shortcut in `journeyForm.ts` |
| "Size is back" and "delivered" as starting points | event names are free (`server/src/engage/ingest.ts`); Messign does not watch stock or parcels, and the page says that the store sends the event |
| A segment checked every 30 days, each customer once | the `segment` trigger and `re_entry: never` in `definition.ts` |
| A date in the customer's record, once a year, days ahead | the `date_attribute` trigger, `re_entry: after_exit` |
| "Three or more orders in the last year", "not in the last 90 days" | `orders.count_365d`, `orders.days_since_last` in `server/src/engage/segments/definition.ts` |
| An email campaign goes to one segment, starts at once, and can hold some customers back | `client/src/engage/CampaignsView.tsx`, `server/src/engage/campaigns/campaigns.ts` |
| Pop-up moments: leaving (computers only), seconds on the page, a page, a waiting cart; new visitors; times per visit; not again once closed; start and end date | `client/src/engage/popupEditor/PopupDisplaySettings.tsx`, `CampaignResults.tsx`, `client/src/engage/audienceBuilder.tsx` |
| Pop-ups reach visitors only when the website is live | `client/src/engage/WebsiteSetup.tsx` |
| A pop-up shows a code; the store has to accept it | `client/src/engage/popupEditor/craftComponents.tsx`: the code is fixed text |
| A pop-up answer is a lead, not consent to marketing email | `server/src/engage/website/popupLeads.ts` |
| Web push to visitors who added to the cart and did not order; now or at a set time; accepted and clicked counts | `client/src/engage/WebsitePush.tsx`, `server/src/engage/website/pushAudience.ts` |
| Web push needs analytics and marketing consent on the site as well as the browser's permission | `pushDispatch.ts` checks `website_marketing` again; `events.ts` keeps cart events only with consent |
| Stories are Lucy Studio, not Engage | `client/src/engage/MarketingEntry.tsx`; labelled on the page |

**Not said on the pages, worth knowing.** A journey version needs an admin's approval and holds back 10% of customers by default. The
cart and occasion journeys exist in code but are installed by scripts, so the pages do not promise a ready-made one.

**Left out because the code does not have it:** stock and price-drop alerts by Messign itself, product recommendations, predictions,
SMS sending, scheduled email campaigns, spin to win.

**Illustrations:** every brand, product, code, message and customer. Every page says so in its hero. No results or figures are shown.
A web search found no clothing brand called Maison Velin and no shoe brand called Safari Athletics. That is not a trademark check.

## Verification

- Type check and production build passed. Client tests with `main` merged in: 195 files, 1,894 tests passed; 75 of them are new, in
  `client/src/__tests__/site/solutionPages.test.tsx`. No server files changed, so server tests were not run.
- The six pages, built, in Chromium, Firefox and WebKit, English and Turkish, at 320, 390, 768, 1280 and 1440, with every industry and
  every automation open (450 states in each browser): no horizontal overflow, no clipped text, no missing picture, no target under
  24 px. No `/api` or socket request. The only outside requests are the Google Fonts that `index.html` already loads.
- Those checks were made on a build without `VITE_MESSIGN_SITE_KEY`. The production build has it since pull request 203, so on the live
  site Messign's own consent bar loads on every public page, these six included (`client/src/site/MessignOnSite.tsx`). It records page
  views only after the visitor agrees, and its pop-ups can offer notifications. The Solutions pages add nothing to that. How they look with
  the bar open was not checked.
- axe (WCAG 2.0 to 2.2 A and AA, and best practice), 156 states at 390 and 1440 in Chromium: no violations.
- Keyboard, forwards and backwards, Chromium and Firefox: every control is reached, has a visible ring, and is not under the header.
  The switch keeps its focus; the tabs work with the arrow keys; "Next" moves to the next tab.
- Every link on the six pages, with each automation open, was followed in both languages; every page and anchor exists.
- The new knitwear idea was checked in the same way on the Experience start page and five format pages. The keyboard walk was not
  repeated there.
- Reduced motion was on in every browser check. The pages add no movement of their own beyond the short fade the other pages have.

## Not built

- **Industries:** retail, electronics, home and living, travel and hospitality. **Goals:** acquisition, conversion, loyalty, social
  growth. They stay reserved and nothing links to them.
- The release build still lists the six new addresses as reserved. Moving them belongs to the release cutover, as in earlier sprints.

## Pictures needed

- The running shoe at 1600 px or more, also upright. The current one is 640 x 304, so the story shows it small on a dark ground.
- A knitwear set of its own: the sweater laid flat, a detail, one worn, wide and upright. Today all are crops of one film frame.
- One set of a wide, a square and an upright picture for each further industry. Adults only, fictional brands, no logos.

## Turkish that needs a native reader

All new Turkish text (`solution-pages/solutionTr.ts`, the `knit` entries in `experience/experienceCopy.ts` and `brandCopy.ts`). First of all:

- "Sizin sektörünüz. Sizin olanaklarınız.", "Rutinin bir parçası olun.", "Sepete geri getirin."
- "Müşteriyi elde tutma" for retention, "Sessizleşenler" for quiet customers, "Yenileme zamanı" for time for a new one.
- "Koşup gitmeden önce." plays on running, like the English line.
- "aday müşteri kaydı" for a lead; "analitiği ve pazarlamayı kabul etmiş" for consent on the site.

## Open

- Screen reader, real phone and Safari checks.
- At 320 px some labels in the homepage's Engage section are a few pixels wider than their buttons, and that section shares its name
  with another landmark. Both were there before and were not changed.
