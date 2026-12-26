# Website push: browser support

For an engineer integrating the Messign website SDK's push commands
(`Messign('pushSubscribe' | 'pushUnsubscribe' | 'pushStatus', { onResult })`). This describes what actually
happens in each browser, verified against the SDK's own detection code (`sdk/src/pushSupport.ts`'s
`detectPushSupport()`), not written from general knowledge of the Web Push spec. If this doc and the code
ever disagree, trust the code and tell us — this file is a description of it, not the other way round.

Web Push (the underlying browser API this SDK uses) needs three things together: a Service Worker, the
`PushManager` API, and the `Notification` API. A browser that is missing any one of them cannot receive push
at all, and no amount of configuration on your side changes that.

## Supported today

| Browser | Platform | Support |
|---|---|---|
| Chrome, Edge, Firefox | Windows, macOS, Linux | Full. No special handling. |
| Chrome, Firefox | Android | Full, by the same Push/Notification APIs as desktop. (Verified against the spec and vendor docs, not against real device traffic — see "Not verified" below.) |
| Safari | macOS (Safari 16+) | Full, treated the same as the other desktop browsers. |
| Safari | iOS / iPadOS, 16.4+ | **Only once the site has been added to the Home Screen.** Regular tabs in mobile Safari, even on 16.4+, cannot receive push. See below. |

## Not supported, full stop

| Browser | Platform | Why |
|---|---|---|
| Safari | iOS / iPadOS, below 16.4 | Apple did not ship Web Push on iOS before 16.4. No workaround exists, Home Screen install included. |
| Chrome, Firefox, Edge, or any other browser app | iOS / iPadOS, any version | Every browser on iOS — regardless of its own name or engine on other platforms — runs on Apple's WebKit and Apple's own Safari UI restrictions. None of them expose `PushManager`, ever. "Use Chrome instead of Safari" is not a fix on iOS. |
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

## Not verified against real traffic

Everything above about Safari/iOS behavior is checked against Apple's own published developer documentation
and current public sources, and the desktop/Android behavior is well-established, spec-level support — but
none of it has been run against real visitor devices on a live Kitapyurdu or Lilyana installation yet (this
platform is still in local development with no live tenants). Treat the Android row, in particular, as
"should work, by the spec" rather than "seen working," until a real pilot proves it.
