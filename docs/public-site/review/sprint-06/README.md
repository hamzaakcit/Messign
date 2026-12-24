# Sprint 06: Lucy Studio

Branch `codex/public-sprint-06`, started from `origin/feat/growth-canvas-gallery` at `37a7d19e`. Pages: `/lucy-studio`
(`/en/lucy-studio`, `/tr/lucy-studio`) and the Lucy block on `/growth`. Both are noindex and not linked from the live
homepage. The homepage at `/` and `main` are unchanged. Nothing was deployed to production.

## Changes

- New Lucy Studio page. One prepared campaign for the fictional brand Auréa Skin, grouped as Create, Publish, Engage and
  Analyze. Create has the brief and ten formats: email, social post, Story, Reel cover, video storyboard, image, SMS,
  WhatsApp, Web Push and pop-up.
- Homepage Lucy block: the four campaign pictures now have SMS, WhatsApp, Web Push and pop-up versions under them. The
  "Inbox" tab is now "Engage". "Explore Lucy Studio" opens the new page. The cards arrive as the block scrolls into view in
  browsers with scroll timelines; reduced motion turns this off.
- `previewLinks.ts` sends the `lucy` route to the new page, including the two header menu anchors (`#campaign-brief`,
  `#creative-review`).
- `/growth` and `/lucy-studio` share one page frame (`growth/PreviewPage.tsx`). The local gallery (`main.tsx`) shows the
  same Lucy page for English and Turkish.
- No new images and no new dependencies.

## Claims

Nothing on either page generates, sends or publishes, and both say so. Each of the four groups carries an
"Illustrative example" label.

| Shown | Capability register | Treatment |
| --- | --- | --- |
| Campaign formats | Text, email, image and Reels: code present | Prepared pictures and text. The video is called a storyboard. |
| Calendar and launch week | Instagram publishing: code present; scheduled Reels need evidence | Sample calendar, stated as not connected to an account. |
| Comment, direct message, reply draft | Inbox, DMs, comments, AI replies: pending | Sample conversation under "Illustrative example". |
| Posting windows and hashtags | Analytics: pending | Sample suggestions, stated as not measurements. |

The page does not mention Facebook, voice input, clarifying questions or automatic replies.

## Owner decisions

- The homepage heading stays "One prompt. An entire campaign.", the working headline in the master spec. The register asks
  for confirmation before one prompt across all channels is described as a feature. The block is labelled as an
  illustration. Change the heading if the label is not enough before release.
- The new page uses its own heading, "One campaign, shaped for every format."

## Verification

- Client tests: 160 files, 1249 tests passed, including 12 new ones in `client/src/__tests__/site/lucyStudio.test.tsx`.
  Type check passed. No server files changed, so server tests were not run.
- Production build served locally, Chromium, EN and TR at 320, 390, 768, 1280 and 1440: no horizontal overflow or clipped
  text on either page, including all ten formats and all four homepage tabs.
- axe (WCAG 2.0 to 2.2, A and AA rules) at 1440 and 390: no violations, including each format and each homepage tab.
- Every link on both pages, header menus and footer included, opened in EN and TR: none led to the not-found page and every
  anchor existed.
- No `/api` or socket request. The only outside requests were the Google Fonts that `index.html` already loads on every page.
- Chromium, Firefox and WebKit, EN and TR: in-page links, format keyboard control, deep link, language switch, homepage
  link and mobile drawer passed.

## Open items

- Turkish copy added in this sprint needs native editorial review.
- Screen-reader, real-device and Safari checks, and field performance, are still open from 04R.3.
- The release build profile (`sprint02`, `sprint03`) still serves its text overview at `/en/lucy-studio/`. Moving the new
  page into it belongs to the release cutover, because that profile also covers other languages.
- The eight Lucy detail routes in the route registry stay reserved.
- `client/node_modules/date-fns` is committed to the repository, so `npm ci` deletes tracked files. Not changed here.
