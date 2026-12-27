# Website push: browser support

For an engineer integrating the Messign website SDK's push commands
(`Messign('pushSubscribe' | 'pushUnsubscribe' | 'pushStatus', { onResult })`). This describes what actually
happens in each browser, checked against the SDK's own detection code (`sdk/src/pushSupport.ts`'s
`detectPushSupport()`), not written from general knowledge of the Web Push spec. If this doc and the code
ever disagree, trust the code and tell us — this file is a description of it, not the other way round.

Web Push (the underlying browser API this SDK uses) needs three things together: a Service Worker, the
`PushManager` API, and the `Notification` API. A browser that is missing any one of them cannot receive push
at all, and no amount of configuration on your side changes that.

## Which browsers

"Seen" means a real notification on a real device, with a date in `docs/quality/device-list.md`. "By the vendor's documents" means nobody
has tried it with Messign yet.

| Browser | Platform | Support | Seen |
|---|---|---|---|
| Chrome | macOS | Yes | 2026-12-27, Mac, Chrome 159 |
| Firefox | macOS | Yes | 2026-12-27, Mac, Firefox 146 |
| Safari 16+ | macOS | By the vendor's documents | not yet |
| Chrome, Edge, Firefox | Windows, Linux | By the vendor's documents | not yet |
| Chrome, Firefox, Samsung Internet | Android | By the vendor's documents | not yet |
| Safari | iOS / iPadOS 16.4+ | By Apple's documents, **only once the site is on the Home Screen**. A normal tab cannot receive push. | not yet |

## Not supported

| Browser | Platform | Why |
|---|---|---|
| Safari | iOS / iPadOS, below 16.4 | Apple did not ship Web Push on iOS before 16.4. No workaround exists, Home Screen install included. |
| A tab of Chrome, Firefox, Edge or another browser | iOS / iPadOS | They use Apple's engine, and a normal tab has no push. Since 16.4 Apple lets other browsers add a site to the Home Screen too, and it then opens as the same kind of web app (webkit.org/blog/13878). Messign gives the steps only in Safari and answers `unsupported` elsewhere; we have not tried the other way. |
| Any browser | Any OS | An in-app / WebView browser (a link opened inside Instagram, an email client, etc.) never has a real Service Worker scope to register against. Treat these the same as "unsupported" — there is no detection trick that turns one into a real browser tab. |

The practical takeaway for a Turkish e-commerce site: a visitor on an iPhone who opens your site from Instagram's
in-app browser, or on iOS below 16.4, or in mobile Safari without having added the site to their Home Screen,
cannot subscribe to push today. Email and WhatsApp remain the right channels for that visitor.

## What `pushSubscribe` actually returns

Call `Messign('pushSubscribe', { onResult })` from an explicit user action (a button click — the SDK never
prompts for permission on page load). `onResult` receives one of:

| Result | Meaning | What to show the visitor |
|---|---|---|
| `subscribed` | Done. | Confirmation. |
| `needs_home_screen_install` | This is Safari on an Apple touch device, not yet running as a Home Screen app. Push *could* work here after one more step. | "Add this site to your Home Screen, then try again." (Only show this if the visitor is actually on 16.4+ — see the caveat below; the SDK cannot tell the difference itself.) |
| `unsupported` | No path to push on this browser at all (any non-Safari iOS browser, an in-app browser, an old desktop browser). | Hide or disable the subscribe control; don't show a generic error. |
| `permission_denied` | The visitor's own browser-level notification permission is denied. | A message to re-enable it in browser settings — the SDK cannot re-prompt. |
| `consent_required` | Messign's own `website_marketing` consent is not currently granted. | Show your consent banner/preference center; this is independent of the browser permission above. |
| `visitor_required` | No visitor could be created. `pushSubscribe` creates one itself after consent, so this means the server refused (`WEBSITE_VISITOR_ISSUANCE` is not `on`) or could not be reached. | Retry shortly, or treat like `error`. |
| `test_mode` | The website is in test mode and this browser is not a test browser. No permission prompt was shown. | Nothing, or hide the control. It works for everyone once the website is live. |
| `error` | Something else failed (network, the server, an unexpected browser rejection). | A generic retry message. |

`Messign('pushStatus', { onResult })` reports the same `supported` value (`'supported' | 'needs_home_screen_install' | 'unsupported'`) up front, plus the live browser `permission` and whether an active subscription already exists — useful for deciding whether to show a subscribe button at all before the visitor clicks anything.

## A known gap in the detector, documented rather than hidden

`detectPushSupport()` tells Safari on an Apple touch device apart from everything else by user-agent and
touch-point sniffing — it has **no way to read the iOS version itself**. The practical effect: on an iPhone
running iOS 16.3 or earlier, a visitor in Safari who has not added the site to their Home Screen gets
`needs_home_screen_install`, the exact same result as a 16.4+ visitor in the same situation — even though, on
that older iOS, adding the site to the Home Screen will **not** make push start working, because the
underlying OS capability simply is not there yet. The SDK cannot currently distinguish these two cases, so an
integrator who wants to give a fully accurate message on very old iOS (realistically a small and shrinking
share of traffic) needs their own iOS-version check on top of this result — the SDK's own result alone is not
precise enough for that one edge. This is a real, named limitation of the current detector, not an oversight
to design around silently.

Since PX-08 (ADR-048) pop-ups do look at the version: `homeScreenAppWorks` reads it from Safari's own part of the user agent, and
checks up to iOS 18 that the site is set up as an app. A pop-up that offers notifications does not show where the steps would not help.
`pushSubscribe` from a shop's own button still answers `needs_home_screen_install` in every case.

## What this SDK does not promise

- **Identical rendering.** Chrome, Firefox and Safari each render notification icon, image and action buttons
  differently (and Safari drops some fields entirely). Design your title/body copy to stand alone without
  relying on the icon or image showing.
- **Confirmation of display.** The server only ever learns that the push *service* accepted the request
  (a 200/201 from FCM, Mozilla's push service, or Apple's). Whether the visitor's device actually displayed
  the notification — the OS was off, Do Not Disturb was on, the browser was uninstalled — is never knowable
  from the server side. This is a limit of the Web Push protocol itself, not a Messign gap.
- **Click tracking.** Clicks are counted (7.1), and so are "reached the browser" and "closed" (ADR-040), with a current
  worker file. None of it says that a person saw the notification.

## Next to a shop's own service worker

Messign's file works in its own place, `/messign-push/`, so a shop's own service worker (an app, offline pages, another push tool) stays
as it is (ADR-053, tried in real Chrome and Firefox on 2026-12-27). The file itself is still at `/messign-push-sw.js`.

## What was really seen

`docs/quality/device-list.md` has the dates, the devices and the steps for the ones that are missing. No real shop's visitors have
received a push yet; messign.com is the only live site.
