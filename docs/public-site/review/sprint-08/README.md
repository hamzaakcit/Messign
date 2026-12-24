# Sprint 08: Experience Center, first slice

Branch `feat/sprint-08-experience`, started from `origin/feat/growth-canvas-gallery` at `60a68bc7`. The pages are noindex
previews in English and Turkish. The live homepage and `main` are unchanged. Nothing was deployed to production.

The master spec (section 7) is the scope: a start page with a main prompt, six formats, related simulations, a gallery with
"Remix this" and designed reset states. `MASTER_SPEC.md` itself is not on this branch; it was read from the owner's checkout.

## Pages

| Address | What a visitor can do |
| --- | --- |
| `/experience` | Pick one of three ideas, read its brief, open it in one of six formats; remix one of six finished pieces; go on to six simulations |
| `/experience/email` | Change subject, headline and text; switch width; see the inbox line and the email follow |
| `/experience/image` | See one picture in four shapes, with or without the headline on it |
| `/experience/video` | Play a three-frame storyboard once, or stop on a frame; it never starts by itself |
| `/experience/social-post` | One caption as a post, a story and a Reel cover |
| `/experience/pop-up` | Choose format, parts and words on a sample store |
| `/experience/journey` | Set a journey up, approve and activate it, then open it in the Time Machine |
| `/experience/journey-time-machine` | Move one sample customer through seven days, forwards or backwards, choose when they order or unsubscribe, and compare with a week in which they do nothing |

- What a visitor types follows them from format to format, kept apart for each idea, until Reset or leaving the format pages. It is
  in memory only. The address holds the idea (`?idea=`) and the three journey settings, never typed text.
- The header's Experience link, the homepage's "Explore Experience Center" and the product pages' closing button now open
  `/experience`.
- The pop-up editor, email preview, journey builder and week log are the product pages' own parts, now shared, not copied.
- No new images and no new dependencies.

## Corrected on merged pages

- **On-site Marketing** said that pop-ups cannot be published from Messign. Pull request 179 reached `main` on 2026-12-24
  and they can. The capability card, one use case, one question and the example's hint were corrected in both languages.
- The closing text of the product pages now names the Experience Center instead of the homepage.
- A long unbroken word no longer runs out of the email example.

## Claims

Every page says that its content is prepared and that nothing is generated, sent or saved. Checked against `origin/main` at
`49b69b34`. These describe code; none was checked against a live account.

| Shown | Evidence |
| --- | --- |
| Email from a description in English or Turkish; change all or one section; earlier versions | `client/src/features/email-studio/EmailStudioPage.tsx`, `client/src/engage/MarketingEntry.tsx` |
| Pop-ups from a template or nine formats | `client/src/engage/popupEditor/TemplateGallery.tsx` |
| Publish now or on a date, pause; versions and results | `client/src/engage/popupEditor/CampaignResults.tsx`, `client/src/engage/websiteApi.ts` |
| A pop-up opens on page load; no other moment or audience in the app | The app's create call sends name, format and design only; the server's default trigger is `page_load` |
| Journeys as a step list, approved by an admin, with a hold-back group | `client/src/engage/JourneyEditor.tsx`, `server/src/engage/journeys/definition.ts` |
| Waits, the WhatsApp branch, ending at an order | `server/src/engage/journeys/definition.ts`, `engine.ts` |
| Unsubscribing stops the next marketing email, not the journey | `server/src/engage/unsubscribe.ts`, `messaging/gate.ts` |
| Images, video and social posts are Lucy Studio and not part of an Engage account | `client/src/engage/MarketingEntry.tsx` |

**The Time Machine is an illustration.** Messign cannot fast-forward a journey and does not react to an opened email; the
page says both.

## Not in this slice

- Own pages for Campaign Transformer, Living Storefront, Social Inbox and Customer Intelligence. The start page links to the
  existing examples of a store visit, a customer, a WhatsApp order, a notification and Lucy's messages instead. No address
  or placeholder was added for the four.
- Real generation, guest drafts and their move into an account, quotas and Brand DNA. They need server work, a spending
  limit and an owner decision.

## Verification

- Type check and production build passed. Client tests: 182 files, 1,644 tests passed, 70 of them new
  in `client/src/__tests__/site/experienceCenter.test.tsx`. No server files changed, so server tests were not run.
- Built pages in Chromium, Firefox and WebKit, English and Turkish, at 320, 390, 768, 1280 and 1440, in the first state, with
  60 characters in every field, in every shape, placement and pop-up format, and with each customer action: no horizontal
  overflow, no clipped text, no target under 24 px. No `/api` or socket request. The only outside requests were the Google
  Fonts that `index.html` already loads.
- axe (WCAG 2.0 to 2.2 A and AA, and best practice), 140 states at 390 and 1440 in Chromium, each from the top of the page: no
  violations. The changed Email, On-site Marketing and Customer Journeys pages were checked again as well: overflow in
  Chromium, and axe in the first state.
- Keyboard, Chromium and Firefox: every control on all 16 pages is reached, with a visible ring, and is not hidden by the
  fixed header. The day slider works by arrow keys, and focus stays on Reset.
- Every link on the eight pages was followed in both languages; every page and anchor exists.
- Local gallery: the pages open and link to each other in Turkish, without console errors.

## Open

- Turkish copy needs native review.
- Screen reader, real phone and Safari checks.
- On merged product pages, a control reached backwards by keyboard can stop under the fixed header (five of 22 on On-site
  Marketing, none on Email). Fixed for the Experience Center only.
- The picture of the running shoe exists only at 640 x 304, so square and tall shapes show it whole on a dark ground. A larger
  picture would fill them.
- The release build profile still lists these addresses as reserved. Moving them belongs to the release cutover.
