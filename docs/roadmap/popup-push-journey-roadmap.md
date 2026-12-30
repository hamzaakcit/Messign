# Pop-ups and push notifications: from working to good

**Date:** 2026-12-25. **Asked by:** Hamza ("push notification is not received", "popup design with AI is very simple", "improve the whole journey"). **Basis:** the code on `main`, the live screens and a real push on messign.com, read and tried on this date.

Phase 7 (push) and Phase 8 (pop-ups) built the engine: it is safe, consent-checked and tested. This plan is about the person who uses it and the visitor who sees it. Work packages are called PX-01 to PX-14. One package per session.

## 1. The two complaints, explained

**"The push is not received."** The campaign "test" went out on 2026-12-25 at 20:54 Turkish time. Google's push service accepted it, the browser received it, and the browser still held it as a shown notification when we looked. Nothing appeared on the screen. The Mac's own setting for Google Chrome looks switched off (the allow flag is missing for Chrome and its alert helper; Apple does not document that flag). So the message was delivered and hidden by the computer. Messign's part of the fault: the screen says "Accepted 100%", which reads as "seen", and nothing helps the person find out why they see nothing.

**"The AI design is very simple."** Until PX-01 the model could choose a heading, one text, one button, four colours and a corner. There was no picture, layout, font, text size or accent, because the design format itself had none. All 20 ready-made templates have the same limit, and the gallery shows them as text only.

## 2. The journey today

| Step | What happens now | What is missing | Package |
|---|---|---|---|
| 1. Set up the site | Address, domain proof, site code, test/live | The shop's logo, colours and font are not kept, so every pop-up starts from nothing | PX-03 |
| 2. Make a pop-up | Blank, 20 templates, or "Write with AI" | Designed layouts; pictures; several versions to pick from; asking for changes in words; templates you can see | PX-01, 04, 05 |
| 3. Choose who and when | Triggers, audiences, limits | Good defaults per goal, in plain words | PX-05 |
| 4. Test | Preview on site; "Send test" for push | A check that finds out why a test push is not visible | PX-02 |
| 5. Visitor subscribes | Pop-up button asks the browser | How many saw, clicked, allowed or refused; help on iPhone, where the site must first be on the home screen | PX-08 |
| 6. Write a push | A form with "Icon URL", "Image URL" and "Action id" | AI writing, picture picker, real previews, drafts, a question before sending to everyone | PX-06 |
| 7. Send | At once or at a set time | Quiet hours; a limit per person per week; the visitor's own time zone | PX-07 |
| 8. Follow up | A welcome push, or several, for each new subscriber | Back in stock and price drop (the cart reminder and the form answer are done) | PX-10, 11 |
| 9. Measure | Accepted, clicks | Received and closed; one line from pop-up to order | PX-02, 12 |
| 10. Improve | A/B test for pop-ups, winner picked by hand | A/B test for push; advice that says when a result means something | PX-13 |
| 11. Every device | Real push seen in Chrome and Firefox on a Mac; pop-ups checked in three engines and at phone sizes (`docs/quality/device-list.md`) | Safari, Android, iPhone, Windows on real devices | PX-14 |

## 3. Work packages

### Stage A: looks good and tells the truth
| WP | Title | What the person gets | Done when | Migration |
|---|---|---|---|---|
| PX-01 | AI pop-ups that look designed | Layouts with a coloured offer panel or a picture, big offer text, a small line above the title, fonts, sizes, gradients. All of it can be changed in the editor. ADR-039 | Drafts from ten different descriptions are readable on phone and computer, and none is the old plain column | no |
| PX-02 | Push: seen, not just accepted | The visitor's browser reports "received", "closed" and "clicked". The screen says "Sent", "Reached the browser", "Clicked": no browser can report that a person saw it (ADR-040). After a test: "Did you see it?" with steps for Mac, Windows, Android and iPhone | A push hidden by the computer is explained on the screen in under a minute | yes |
| PX-03 | Brand look per website | Logo, colours, font and corners, read from the site as a proposal and confirmed by a person. Used by AI, templates and the push icon | A new pop-up carries the brand without being asked | yes |
| PX-04 | AI: three versions, then talk to it | Three different drafts side by side; "make it darker", "shorter", "add a countdown"; pictures from the library, or made by AI within the monthly budget | A person gets from description to a pop-up they like without opening the properties panel | no |
| PX-05 | Templates you can see | Real previews in the gallery, all 20 redrawn with the new building blocks, Turkish and English texts, Turkish shopping days, and a trigger, audience and limit that fit each goal | Every card shows what the visitor will see | no |

### Stage B: a proper push tool
| WP | Title | What the person gets | Done when | Migration |
|---|---|---|---|---|
| PX-06 | Push composer | Write with AI, pick the icon and picture from the library, buttons with a label and a page, previews for Mac, Windows, Android and iPhone, drafts, and "Send to 1,240 people?" before it goes | Nobody types an image address or an "action id" | no |
| PX-07 | Respect the visitor | Quiet hours, a weekly limit per person across all push campaigns, sending in the visitor's time zone | A campaign cannot pass the limit, and the screen says how many were held back | yes |
| PX-08 (done, ADR-048) | More and healthier subscribers | Figures for each opt-in step, asking again after a pause, iPhone home-screen steps, renewing a subscription the browser replaced (`pushsubscriptionchange`) | The screen shows where people drop out | small |

### Stage C: the journey runs by itself
| WP | Title | What the person gets | Done when | Migration |
|---|---|---|---|---|
| PX-09 (done, ADR-049) | Push inside Journeys | "Send a push" as a step of a journey that starts with a subscription, through the same send gate; a welcome push ready to switch on. Not in a customer's journey: ADR-049 says why | A new subscriber gets the welcome push without anybody doing anything | yes |
| PX-10 | Cart and product reminders (**cart reminder done, 2026-12-29, ADR-059**; the rest waits for product data) | Reminder after a cart is left, stopped by an order; back in stock and price drop where the shop sends product data | An order cancels the reminder | yes (184) |
| PX-11 (done, ADR-050) | Pop-up answers start a journey | A form answer starts a journey; one discount code per person instead of one for all | Subscribe on a pop-up, get the code by email, get a reminder before it ends | yes |

### Stage D: measure and improve
| WP | Title | What the person gets | Done when | Migration |
|---|---|---|---|---|
| PX-12 | One line from pop-up to order | Seen, subscribed, push shown, clicked, ordered, with the definition of each number. Revenue only where the shop sends a reliable order event | Each number can be traced to its events | likely |
| PX-13 (done, ADR-051) | A/B test for push, honest advice | Two texts for a part, the better one for the rest; "not enough data yet" where that is true | No winner is named on chance | yes |
| PX-14 | Real devices | A checked list for each browser and phone, kept up to date | Every "supported" in the documents has a date and a device | no |

**Order:** PX-01, 02, 03, 04, 05, then 06 to 08, 09 to 11, 12 to 14. PX-02 may move ahead of anything if a pilot shop starts sending push. PX-10 and PX-12 wait for a shop that sends cart and order events.

## 4. Rules that stay
Every send passes the send gate, consent is read right before each send, no personal data goes to a model, AI makes drafts only, a design is data and never HTML or script, and nothing here is a statement about any law. A new design setting must be harmless for a browser that still has the previous Messign files (ADR-028, point 7).

## 5. Decisions for Hamza
1. Quiet hours and the weekly limit (PX-07): built as proposed, 22:00 to 09:00 and three pushes a week per subscriber, changeable per website (ADR-046).
2. AI pictures (PX-04) cost money per picture. Proposal: within the existing monthly AI budget, off until a shop turns it on.
3. The four open questions in `docs/quality/popup-push-security-review.md` are still open. Number 4, traffic limits, must be settled before a shop the size of Kitapyurdu goes live.
