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
| Safari, from the home screen | iPhone 17 **simulator**, iOS 27.3 | iOS asks its question; not answered | not checked | not checked | 2026-12-28 | by hand on www.messign.com; notes below |
| Safari, from the home screen | a real iPhone, iOS 26 or later (exact version not written down) | yes, at the **first** press since ADR-054 (2026-12-29); before, at the second | yes (Apple's push service): the phone reported both, with the app open and swiped away | yes, the right page, from the one sent with the app swiped away (owner) | 2026-12-28, again 2026-12-29 | tests from Messign on www.messign.com, two over 4G and one over Wi-Fi |
| Safari, from the home screen | iPad | **not checked** | | | | steps below |
| Chrome | Android phone | **not checked** | | | | steps below |
| Samsung Internet | Samsung phone | **not checked** | | | | steps below |
| Chrome, Edge | Windows | **not checked** | | | | steps below |

### iPhone simulator, 2026-12-28

A simulator is not proof for a real iPhone. Seen on www.messign.com with iOS 27.3:

- "Open as Web App" is on without any change by the visitor, and the icon opens the site without Safari's bars.
- The home-screen app keeps its own storage: the consent bar and the pop-up appear there again.
- The first press on "Turn on notifications" failed ("Notifications were not turned on"), without a question. The second press showed
  the question of iOS. The real iPhone did the same, so this is a fault of ours, not of the simulator. Likely cause: a new visitor's ID
  was fetched from the server before the question, and by then iOS no longer counts the press. The check stopped at the question,
  because the Mac ran out of disk space. **Changed in ADR-054. Seen on the real iPhone on 2026-12-29: a new visitor pressed once, iOS asked, and the pop-up said "Notifications are on."**
- **Our help text does not fit iOS 27.** It says to press "•••" when there is no Share button. Safari 27 has neither in its normal
  layout: Share is behind the button with lines, left of the address. In the Share list, "Add to Home Screen" is under "View More".
  **Changed the same day:** the text names both buttons and "View More".
- **messign.com has no icon and no short name for a phone.** The icon is a plain "M", and its name is the title of the page. The
  question of iOS uses that long name too: "Messign: customer messages, approved before they run" Would Like to Send You Notifications.
  **Changed the same day, seen on the real iPhone on 2026-12-29:** the logo and the name "Messign", also in the question of iOS. An icon that is already on a home screen keeps its old look until it is added again.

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
| Safari 27 (iPhone 17 **simulator**, iOS 27.3) | iPhone 17 | consent bar and notification pop-up on messign.com good, in Safari and from the home screen; the 30 ready-made pop-ups not tried | 2026-12-28 |
| Safari on a real iPhone | | consent bar, privacy choices and notification pop-up on messign.com good; the 30 ready-made pop-ups not tried | 2026-12-28 |
| Chrome on a real Android phone | | **not checked** | |

Only a real phone shows: the keyboard over a form, the browser's bars that come and go, the notch, and the system's own question.

## Steps for a real device

About five minutes for each device, on www.messign.com, which uses Messign itself. Do this after the version with ADR-053 is live.

1. Open `www.messign.com` in the browser. **iPhone and iPad (iOS 16.4 or later):** Safari, then Share (it can be behind "•••" or the
   button with lines beside the address), "Add to Home Screen" (it can be under "View More"), and open Messign from the new icon.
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
