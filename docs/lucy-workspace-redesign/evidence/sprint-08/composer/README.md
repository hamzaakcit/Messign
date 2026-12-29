# Sprint 08 — Intelligent Composer & Conversation

Isolated design prototype for owner review. Open `index.html?lang=en` or `?lang=tr` in a local server. The state selector in the dark preview strip jumps between synthetic examples. It is a review control, not product navigation.

The same fictional Still Objects winter email moves from brief to one clarification, simulated progress, a saved local draft and refresh recovery. A subsequent decision creates a new local version; a failed save retains the earlier version. The composer shows brand, audience and channel as inspectable context. Voice and reference attachments are labeled inactive. No AI, provider, customer data, consent check, approvals, sending or publishing is invoked.

This fixed prototype accepts only the displayed example brief, Still Objects, returning customers and Email. Other text or context is rejected visibly; it does not pretend to generate arbitrary work. The draft and its version use browser `localStorage`; the unsent textarea uses `sessionStorage`. Neither is production persistence. The draft's photo and copy are synthetic.

Run `npm ci` and `CHROMIUM_PATH=/path/to/chromium npm run qa` for 36 EN/TR responsive states, 16 axe samples, and the two recovery/version flows. `qa.cjs` depends on a Chromium executable. Captures and measurements are in `captures/`. Font licenses are in `assets/fonts/`.

See `SPRINT_08_DESIGN_REVIEW.md` for the visual assessment and production prerequisites. The Sprint 08 visual gate is open; Sprint 09 and implementation have not started.

For the failure case with a previously saved draft, inspect `captures/error-with-prior-en-390.jpg` and `captures/error-with-prior-tr-390.jpg`; the ordinary error preview is a separate empty-history fixture.
