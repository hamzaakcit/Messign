# Sprint 08: Experience Center

Two parts. The first slice (start page, six formats, Journey Time Machine) was merged into `feat/growth-canvas-gallery` as pull
request 187. The second part is on `feat/sprint-08-experience-2`: Campaign Transformer, Living Storefront, Social Inbox and
Customer Intelligence, and the manual brand form. What needs server work or money is not built; the owner decided on 2026-12-24 to
launch without it, see [owner-decisions.md](owner-decisions.md). The pages are noindex previews in English and Turkish. The live homepage and `main` are unchanged. Nothing was deployed to production.

The master spec (section 7) is the scope: a start page with a main prompt, six formats, related simulations, a gallery with
"Remix this" and designed reset states. `MASTER_SPEC.md` itself is not on this branch; it was read from the owner's checkout.

## Pages

| Address | What a visitor can do |
| --- | --- |
| `/experience` | Pick one of three ideas, read its brief, open it in one of six formats; remix one of six finished pieces; go on to five simulations |
| `/experience/email` | Change subject, headline and text; switch width; see the inbox line and the email follow |
| `/experience/image` | See one picture in four shapes, with or without the headline on it |
| `/experience/video` | Play a three-frame storyboard once, or stop on a frame; it never starts by itself |
| `/experience/social-post` | One caption as a post, a story and a Reel cover |
| `/experience/pop-up` | Choose format, parts and words on a sample store |
| `/experience/journey` | Set a journey up, approve and activate it, then open it in the Time Machine |
| `/experience/journey-time-machine` | Move one sample customer through seven days, forwards or backwards, choose when they order or unsubscribe, and compare with a week in which they do nothing |
| The five formats other than Journey | "Use your own brand": the visitor's name, two colours, tone and logo on the samples |
| `/experience/campaign-transformer` | Move one offer between email, WhatsApp, SMS and web push; change the discount and the customer's name; see what each channel keeps, drops or adds |
| `/experience/living-storefront` | Shop on a sample store, answer its consent question, leave a cart or order, come back after two days; see what is recorded and which audience the visitor matches |
| `/experience/social-inbox` | Work through five comments and messages: use or edit a prepared answer, or pass it to a colleague. An illustration, not a Messign product |
| `/experience/customer-intelligence` | Replay a customer's year by month, choose what they do, and see when and why they enter or leave four segments |

- What a visitor types follows them from format to format, kept apart for each idea, until Reset or leaving the format pages. It is
  in memory only. The address holds the idea (`?idea=`) and the three journey settings, never typed text.
- The header's Experience link, the homepage's "Explore Experience Center" and the product pages' closing button now open
  `/experience`.
- The pop-up editor, email preview, journey builder and week log are the product pages' own parts, now shared, not copied.
- Every simulation has a reset. Nothing is kept after the page is left.
- The Customer Intelligence product page shows one customer today. The experience adds time: the same rules month by month.
- No new images and no new dependencies.

**Use your own brand** (the manual form, in line with the decisions of 2026-12-24; the owner chose to keep it):

- It opens over the email, image, video, social post and pop-up samples, and from "Or start with your own brand" on the start page.
  It follows the visitor between formats, also through Journey, which shows no brand itself.
- It runs in the page alone. The logo is shown from the visitor's own file (PNG, JPEG, WebP or SVG, up to 2 MB) and is not uploaded or
  stored. Leaving the format pages drops everything.
- Text on a visitor's colour is black or white, whichever reads better; one of them always reaches 4.5:1. A logo stands on white, or on
  dark if it is a light one, so it cannot disappear into the header.
- Tone switches between texts written in advance, two extra versions of each idea in each language. It never changes words the visitor
  typed. Nothing is generated.
- The form says that no brand is set up in Messign. Engage has no brand profile today, and the page does not call this Brand DNA.
- If the site gets a content security policy, it must allow `blob:` pictures, or the logo will not show.

Where the four simulations differ from the spec's suggestions:

- **Living Storefront** uses Auréa Skin instead of the Safari shoes, because only one shoe picture exists. Spin-to-win, personal
  recommendations, social proof and AI search are left out: Messign's code does not have them. "The invisible layer" is a panel
  next to the store (a second view on phones), not an animation.
- **Social Inbox** is marked as an illustration in its introduction, on the example and on the start page.
- **Customer Intelligence** makes no prediction. A segment is a rule on orders, spending, time and consent.

## Corrected on merged pages

- **On-site Marketing** said that pop-ups cannot be published from Messign. Pull request 179 reached `main` on 2026-12-24
  and they can. The capability card, one use case, one question and the example's hint were corrected in both languages.
- The closing text of the product pages now names the Experience Center instead of the homepage.
- A long unbroken word no longer runs out of the email example.
- Moving backwards by keyboard, a control could stop under the fixed header (five of 22 on On-site Marketing). On all seven
  product pages none does now, and links into a page land right below the header instead of 90 px lower.

- After the release: the pop-up texts say that a website must be live before visitors see a published pop-up
  (`client/src/engage/WebsiteSetup.tsx`), the consent bar answer names English and Turkish, and the wide "Bağlantı" label on the
  Turkish WhatsApp page fits its column.

## Claims

Every page says that its content is prepared and that nothing is generated, sent or saved. Checked against `origin/main` at
`49b69b34`. These describe code; none was checked against a live account.

| Shown | Evidence |
| --- | --- |
| Email from a description in English or Turkish; change all or one section; earlier versions | `client/src/features/email-studio/EmailStudioPage.tsx`, `client/src/engage/MarketingEntry.tsx` |
| Pop-ups from a template or nine formats | `client/src/engage/popupEditor/TemplateGallery.tsx` |
| Publish now or on a date, pause; versions and results | `client/src/engage/popupEditor/CampaignResults.tsx`, `client/src/engage/websiteApi.ts` |
| The moment, audience and frequency of a pop-up are chosen in the app (since pull request 195) | `client/src/engage/popupEditor/PopupDisplaySettings.tsx`, `client/src/engage/audienceBuilder.tsx` |
| Journeys as a step list, approved by an admin, with a hold-back group | `client/src/engage/JourneyEditor.tsx`, `server/src/engage/journeys/definition.ts` |
| Waits, the WhatsApp branch, ending at an order | `server/src/engage/journeys/definition.ts`, `engine.ts` |
| Unsubscribing stops the next marketing email, not the journey | `server/src/engage/unsubscribe.ts`, `messaging/gate.ts` |
| One brief gives an email, an SMS and a WhatsApp draft; nothing turns one finished campaign into another | `server/src/engage/copy/lucyMessages.ts`, `lucyMessageRoutes.ts` |
| WhatsApp templates: approved text with variables, a link button, a stop reply; no picture | `client/src/engage/WhatsappTemplateForm.tsx`, `server/src/engage/whatsapp/render.ts` |
| SMS is a draft only | `server/src/engage` has no SMS provider, only a test one |
| Web push: title, text, picture, buttons; not addressed by name | `client/src/engage/WebsitePush.tsx` |
| Events without consent are dropped and not added later | `sdk/src/runtime.ts` |
| Web push audiences: returning, did something, did not do something, combined | `client/src/engage/WebsitePush.tsx`, `server/src/engage/website/pushAudience.ts` |
| WhatsApp: STOP or İPTAL opts out; other incoming messages are not shown and their text is not kept | `server/src/engage/whatsapp/inbound.ts` |
| Segments on orders, spending, days since the last order, consent; worked out when used | `server/src/engage/segments/` |
| Images, video and social posts are Lucy Studio and not part of an Engage account | `client/src/engage/MarketingEntry.tsx` |

**Illustrations, and labelled so:** the Time Machine (Messign cannot fast-forward a journey and does not react to an opened
email), the Social Inbox (there is no inbox for social comments or messages), the month slider and membership chart of Customer
Intelligence, and the one-press change of channel in Campaign Transformer.

## Not built

Real generation, guest drafts and their move into an account, usage limits, and reading a visitor's website for their brand. The owner
decided on 2026-12-24 to launch without them: [owner-decisions.md](owner-decisions.md).

## Verification

On the second part, with the merged gallery branch:

- Type check and production build passed. Client tests: 184 files, 1,698 tests passed. The Experience Center has 124 of them, in
  `experienceCenter.test.tsx`, `experienceDemos.test.tsx` and `experienceBrand.test.tsx`. No server files changed, so server tests were not run.
- All 12 Experience pages, built, in Chromium, Firefox and WebKit, English and Turkish, at 320, 390, 768, 1280 and 1440, in the first
  state, with 60 characters in every field and through every step of the four simulations, and with the brand form filled with a
  30-letter name without spaces, a wide logo, a rejected file and awkward colours: no horizontal overflow, no clipped text,
  no target under 24 px. No `/api` or socket request. The only outside requests were the Google Fonts that `index.html` already
  loads; the checks fetched those once and reused them.
- axe (WCAG 2.0 to 2.2 A and AA, and best practice), 400 states of the Experience pages and 28 of the seven product pages, at 390
  and 1440 in Chromium: no violations.
- Keyboard, Chromium and Firefox: every control on the 12 pages in both languages is reached, with a visible ring, and is not
  hidden. The open brand form was walked both ways, and its order is the order on the screen. Backwards in Chromium, English, on these and the seven product pages: nothing stops under the header.
- Every link on the 12 pages was followed in both languages; every page and anchor exists.
- Vercel preview of `d4e5087e`: the 12 pages in both languages load without errors or app requests. A name, a colour and a logo were
  given there and show in all five formats; nothing was sent. The four simulations were used from start to end on the preview of
  `c2a62570`, each in one language. The commit after `d4e5087e` changes only these notes.

## Open

- Turkish copy needs native review.
- Screen reader, real phone and Safari checks.
- The page waits for Google's font stylesheet before it shows anything. When that is slow, the whole site is. Hosting the fonts
  ourselves would remove the wait and the outside request.
- The picture of the running shoe exists only at 640 x 304, so square and tall shapes show it whole on a dark ground. A larger
  picture would fill them.
- The release build profile still lists these addresses as reserved. Moving them belongs to the release cutover.
