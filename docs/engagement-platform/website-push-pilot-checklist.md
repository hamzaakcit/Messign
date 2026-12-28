# Website push: manual pilot checklist

For whoever runs the first real installation (Kitapyurdu or Lilyana) through website push end to end. This
checklist exists because of a real, named limitation: nothing automated in this codebase can drive an actual
browser's Push API, an actual push service, or an actual device notification. Everything below that is not
already covered by an automated test says so explicitly — treat an unchecked item as "not verified," not as
"probably fine."

## What's already verified, and how

| Area | Automated coverage | Not covered by it |
|---|---|---|
| Subscribe/unsubscribe/status, consent and SSRF checks | Real Postgres + real HTTP (`engageWebsitePush.integration.test.ts`) | A real browser's permission prompt, a real `PushManager.subscribe()` |
| The SDK's own subscribe flow | The real built SDK bundle in jsdom (`sdk/src/push.test.ts`, `engageWebsitePushE2E.integration.test.ts`) | Same as above — jsdom is not a real browser's Push API |
| Delivery, retries, consent re-check at send time | Real Postgres + real HTTP, the real `web-push` library's request-building (network call itself stubbed) | An actual push service (FCM/Mozilla/Apple) actually accepting and routing the message |
| Campaign creation, audience rules, cancel, **pause/resume** | Real Postgres + real HTTP (`engageWebsitePushCampaigns.integration.test.ts`, `engageWebsitePush71.integration.test.ts`) | Nothing — this layer never touches a real push service |
| **Click attribution** (token, endpoint, metrics) | Real Postgres + real HTTP, including forged/cross-tenant tokens | A real `notificationclick` event firing from a real OS notification |
| **The service worker's click-reporting logic** | The real built `push-sw.js` bundle, run in a bare `vm` (`sdk/src/push-worker.test.ts`) | A real Service Worker registration, a real notification, a real click |
| **Test notifications** | Real Postgres + real HTTP (consent, scoping, rate limit, exclusion from analytics) | The actual notification appearing on a real device |

Everything in the right-hand column needs a human, on a real device, on this checklist, at least once per
browser family before trusting it with a live tenant's traffic.

## Before you start

- [ ] Sending is on: the server runs with `SEND_MODE=live` and the tenant's sending is turned on in Settings.
      Otherwise campaigns are refused or held (in `sandbox` only the test send works).
- [ ] The installation is `active`, domain-verified, and has a **published** consent policy that includes
      `website_marketing`.
- [ ] `WEBSITE_VISITOR_ISSUANCE=on` and `ENGAGE_VAPID_SUBJECT` are set on the server. Without the first nobody can subscribe;
      without the second nothing is sent.
- [ ] `https://<shop>/messign-push-sw.js` opens the worker file, not the shop's own page (Website → Setup, step 2).
- [ ] A pop-up from the template "Push opt-in prompt" is active.
- [ ] Quiet hours and the weekly limit (Website → Push) are what the shop wants. Three campaigns in a week to your own browser are
      enough to be left out of the fourth; a test send is not limited.
- [ ] `ENGAGE_WEBSITE_PUBLIC_API_ORIGIN` is set in this environment — without it, pushes still deliver but
      carry no click tracking at all (a silent, by-design degradation; confirm it's actually set if you want
      to test clicks).
- [ ] You have at least two real devices/browsers available: one from "Supported today" and one from "Not
      supported" in `website-push-browser-support.md`, so you see both a real success and a real, correctly
      refused case.

## Core flow, per browser

Repeat this whole block once per browser you can test (Chrome desktop, Firefox desktop, Safari macOS, Safari
iOS 16.4+ added to Home Screen, Chrome Android — see the browser-support doc for the full list). Note which
you actually ran; an unchecked browser is not verified, not assumed fine by analogy with another one.

- [ ] **Subscribe**: visit the live site, grant `website_marketing` consent, trigger the subscribe button.
      The browser's own native permission prompt appears (first time only) and, once granted, the dashboard's
      "Push" tab shows the new subscription.
- [ ] **Send a real campaign**: create a campaign targeting this subscriber (an audience rule that matches
      them, or "All subscribers"), with one button that has a page of its own. Confirm the question before sending shows
      the right number. Confirm the notification actually
      appears on the device, with the title/body/icon you set.
- [ ] **Click the notification body**: confirm the site opens (or an existing tab focuses) at the
      `destinationUrl`. In the dashboard, the campaign's click count goes from 0 to 1 within a few seconds.
- [ ] **Click an action button** (on a second send, to a second subscriber if you have one, or a new
      campaign): confirm it opens the page of that button, and the dashboard's per-action breakdown shows that specific action, not just a bare
      click count.
- [ ] **Double-click/duplicate**: if the OS lets you re-trigger `notificationclick` on an already-clicked
      notification (platform-dependent), confirm the click count does not increase a second time.
- [ ] **Test notification**: in the push composer, use "Send test" against this same
      subscription *before* sending a real campaign. Confirm it arrives, is visibly marked `[Test]`, and
      never appears in any campaign's own send counts or click metrics afterward.
- [ ] **Pause mid-flight**: create a campaign with several recipients, pause it while sends are still
      queued, and confirm no further notifications arrive on this device while paused.
- [ ] **Resume**: resume the same campaign and confirm this device's notification now arrives.
- [ ] **Unsubscribe**: use the SDK's unsubscribe control. Confirm the dashboard shows the subscription
      revoked and no further campaign reaches this device.
- [ ] **Withdraw consent without unsubscribing**: re-subscribe, then withdraw `website_marketing` consent
      through the consent UI (not the push unsubscribe button). Confirm a campaign sent afterward does not
      reach this device, even though the browser-level subscription technically still exists.
- [ ] **Existing service workers on the same site**: if this installation's site already runs its own
      service worker (cart abandonment, PWA offline support, anything else), confirm both work.
      Messign uses its own scope, `/messign-push/` (ADR-053), and `npm run push:real` tries this with a simple worker. The shop's
      real one is still worth a look: open DevTools, Application, Service workers, and see both listed after a reload.
- [ ] **Write the result in `docs/quality/device-list.md`**: device, browser version, date.

## What to report back

For each browser you ran the checklist on: which steps passed, which didn't, and the exact browser/OS
version. If anything in the "Core flow" list fails, that is a real finding — bring it back to this track
before telling Kitapyurdu or Lilyana this is ready for their traffic. Nothing in this document, by itself,
is a claim that live-site validation has occurred; it becomes one only once someone has actually checked
these boxes against a real device.
