# Pop-ups and push notifications: from working to good

**Date:** 2026-12-25. **Asked by:** Hamza ("push notification is not received", "popup design with AI is very simple", "improve the whole journey"). **Basis:** the code on `main`, the live screens and a real push on messign.com, read and tried on this date.

Phase 7 (push) and Phase 8 (pop-ups) built the engine: it is safe, consent-checked and tested. This plan is about the person who uses it and the visitor who sees it. Work packages are called PX-01 to PX-19. One package per session.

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

### Stage E: creative power and an honest look at the editor
Proposed on 2026-12-29, not started. Each one waits for Hamza to greenlight it, same as every package above, and only one session builds a given package at a time.

| WP | Title | What the person gets | Done when | Migration |
|---|---|---|---|---|
| PX-15 | Prompt and AI creation upgrades | A short form (goal, offer type, tone, audience) builds the real AI prompt instead of a blank box; "redo just the image" or "rewrite only the headline" on one piece, not a full redraw; the conversation is tied to the existing draft history (ADR-030), so "go back to before the countdown" works instead of being thrown away; an advisory check before publish for weak contrast, a long headline or a buried button, in the spirit of the Email Studio's own checker; the AI remembers a shop's own accepted headlines and offers so later drafts stay in one voice (design and copy only, never personal data); one-click Turkish shopping-day presets (11.11, Black Friday, Çılgın Pazartesi); a free, fast "surprise me" draft for browsing ideas that is never saved and never calls paid AI image generation | A person builds from the form, asks for one change at a time, and can step back through what they tried | likely |
| PX-16 | New components, pictures, and video or GIF backgrounds | An image carousel, a star-rating or testimonial block, a vector icon set, a step-progress bar for multi-step pop-ups, a corner badge; in-editor crop, focal point, duotone or gradient-over-photo, and AI background removal for a shop's own product pictures; a video or GIF background through the same closed, safe-URL check as pictures today, autoplay/muted/loop only, never a free embed or iframe. Left out on purpose: a live visitor-count badge, because most shops here do not yet send reliable traffic data (the same gap as PX-10/PX-12), and a number without it would be a fabricated claim | A pop-up can use any of these without a new kind of unsafe content reaching a visitor's browser | no |
| PX-17 | Typography and surface richness | The closed font list grows from 4 to around 12–16, still never a free upload or custom CSS, with variable weights and a text-behind-highlight effect; drop-shadow presets, a glass or blur panel, dashed or double borders, subtle pattern or blob backgrounds, all closed choices; AI drafts a light and a dark version together, shown by the visitor's own system setting; a shop can save several brand themes (for example "Sale red", "Holiday green") and pick one per campaign, instead of the one-time PX-03 pull | A pop-up can look as rich as the brand needs without a single open-ended style field | likely |
| PX-18 | A small motion system | An entrance and exit choice on the pop-up (fade, slide-up, slide-from-side, scale-in), built as ready CSS, never raw CSS or script, with the exit mirroring the entrance; a pulsing button, a shimmer on a coupon code, a ticking countdown, each its own on/off choice; scroll reveal for bars and embedded pop-ups, using the triggers already in `popupTriggers.ts`; a slide or cross-fade between steps of a multi-step pop-up instead of a hard cut; a small CSS or SVG celebration on a finished form, not a new script library; a subtle parallax on decorative pictures, desktop only. Every motion choice turns itself off for a visitor whose system asks for less motion: the whole safety model (ADR-028, the Phase 8 plan) depends on a design staying closed data that can never carry arbitrary styling or script into a stranger's browser, and that line holds here too | A pop-up can move without ever becoming free-form CSS or script | no |
| PX-19 | Popup editor, looked at properly | An audit first, in the same spirit as Phase 7f's architecture-audit-first work: a real pass over the editor (`client/src/engage/popupEditor/*` — shell, canvas, layers panel, properties panel, component library, AI form and versions, analytics summary, display settings, template gallery) to write up genuine bugs and real friction, found firsthand, not assumed | A written list of real problems exists, each one seen firsthand | no, for the audit itself |

**Two things raised but not decided, flagged for Hamza:**
- A free-text custom-CSS escape hatch was considered for PX-17 and left out on purpose: it would break the closed-schema guarantee that keeps a design safe to render in a stranger's browser. If more flexibility is wanted later, a bigger closed enum is the safe answer, not a text field.
- AI-generated pictures, as opposed to library pictures, already exist in the code and stay off by default per §5.2 — unchanged by PX-15 or PX-16, not a new decision.

**Order:** PX-01, 02, 03, 04, 05, then 06 to 08, 09 to 11, 12 to 14. PX-02 may move ahead of anything if a pilot shop starts sending push. PX-10 and PX-12 wait for a shop that sends cart and order events. PX-15 to 19 are proposed only; none is ordered yet, and none starts without Hamza naming it.

## 4. Rules that stay
Every send passes the send gate, consent is read right before each send, no personal data goes to a model, AI makes drafts only, a design is data and never HTML or script, and nothing here is a statement about any law. A new design setting must be harmless for a browser that still has the previous Messign files (ADR-028, point 7).

## 5. Decisions for Hamza
1. Quiet hours and the weekly limit (PX-07): built as proposed, 22:00 to 09:00 and three pushes a week per subscriber, changeable per website (ADR-046).
2. AI pictures (PX-04) cost money per picture. Proposal: within the existing monthly AI budget, off until a shop turns it on.
3. The four open questions in `docs/quality/popup-push-security-review.md` are still open. Number 4, traffic limits, must be settled before a shop the size of Kitapyurdu goes live.
