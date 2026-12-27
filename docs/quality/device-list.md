# Browsers and devices: what was seen, where and when

PX-14. A browser is "supported" in our documents only with a date and a device here. "Engine" means the browser's engine, driven by a
test on a Mac: good for layout and code, not proof for the real device.

**Keep it up to date:** run both commands after a change to the SDK or the notification file, and before a shop goes live. Replace the
date and version in the row. If something fails, write what failed; do not delete the row.

## Notifications

| Browser | Device | Subscribe | Arrives and is shown | Click opens the page | Date | How |
|---|---|---|---|---|---|---|
| Chrome 159 | Mac, macOS 26.6 | yes | yes (Google's push service) | not checked by hand | 2026-12-27 | `npm run push:real`, also next to a shop's own service worker |
| Firefox 146 | Mac, macOS 26.6 | yes | yes (Mozilla's push service) | not checked by hand | 2026-12-27 | `npm run push:real` (Playwright's build of Firefox), also next to a shop's own service worker |
| Owner's own browser on messign.com | not written down | yes | yes | not checked | 2026-12-27 | real campaign, before ADR-053 |
| Safari | Mac | **not checked** | | | | steps below |
| Safari, from the home screen | iPhone | **not checked** | | | | steps below |
| Safari, from the home screen | iPad | **not checked** | | | | steps below |
| Chrome | Android phone | **not checked** | | | | steps below |
| Samsung Internet | Samsung phone | **not checked** | | | | steps below |
| Chrome, Edge | Windows | **not checked** | | | | steps below |

## Pop-ups, forms and the consent bar

All 30 ready-made pop-ups: on the screen, nothing cut off, buttons large enough, closes (a form inside the page has no close button). Also a form that is filled in and sent, and the
consent bar. `npm run test:browsers`, about a minute and a half.

| Engine | Screen | Result | Date |
|---|---|---|---|
| Chromium 145 (Chrome, Edge) | computer, 1280 x 720 | all good | 2026-12-27 |
| Firefox 146 | computer, 1280 x 720 | all good | 2026-12-27 |
| WebKit 26 (Safari) | computer, 1280 x 720 | 29 good; the notification pop-up needs the real Safari | 2026-12-27 |
| Chromium 145 | size of a Pixel 7 | all good | 2026-12-27 |
| WebKit 26 | size of an iPhone 15 | all good | 2026-12-27 |
| WebKit 26 | size of a small iPhone SE | all good | 2026-12-27 |
| Safari on a real iPhone | | **not checked** | |
| Chrome on a real Android phone | | **not checked** | |

Only a real phone shows: the keyboard over a form, the browser's bars that come and go, the notch, and the system's own question.

## Steps for a real device

About five minutes for each device, on www.messign.com, which uses Messign itself. Do this after the version with ADR-053 is live.

1. Open `www.messign.com` in the browser. **iPhone and iPad:** Safari, then Share, "Add to Home Screen", and open Messign from the
   new icon. This needs iOS 26 or later here, because messign.com has no app settings of its own (before iOS 26 the icon only opens Safari).
2. Accept in the consent bar. Does the bar fit, and does it stay away after a reload?
3. Wait for the pop-up that offers notifications. Press its button and allow notifications.
4. On the computer: Messign, Website, Push, new notification, "Send test", choose the newest browser, "Send test". A test goes to that
   one browser only.
5. Did it appear? Press it. Did the right page open?
6. Do steps 4 and 5 again with the browser closed (on a phone: with the app swiped away). On a Mac, Chrome and Firefox must be running;
   Safari need not be.
7. Write down: device, system version, browser version, date, and yes or no for steps 2, 3, 5 and 6.

Nothing appeared? In Messign, the box under the test says whether the push service took it, and what to check on the device (Focus,
notifications switched off for the browser in the system settings).
