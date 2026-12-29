# Sprint 07 · Lucy Home prototype

This is an isolated, static design study of the selected Artifact Desk / Paper direction. It is not mounted in Messign, does not use tenant records or AI, and cannot approve, send, schedule, publish, or activate anything.

Open `index.html?lang=en&role=marketing&case=return` in a browser. The preview controls switch between English and Turkish, six provisional roles, and returning, first-use, and loading states. The main action accepts a brief, saves that text only in the current browser tab, and stops before generation. Context changes are likewise tab-local. Work, project, and operational record detail pages are synthetic navigation examples.

Use `&asset=none` to review the no-photo fallback. On a returning mobile Home, **All projects** opens the role-specific synthetic list. Neither control implies tenant persistence or image generation.

The source files are `index.html`, `app.js`, `style.css`, and `fonts.css`. The Still Objects image is reused from the Sprint 06 isolated prototype; it is a fictional campaign fixture. Local font files came from Fontsource packages for DM Sans, DM Mono, and Playfair Display. Their OFL licenses are preserved in `assets/fonts/`.

To repeat the browser checks, run `npm ci`, install Playwright Chromium, then `npm run qa`. The script accepts `CHROMIUM_PATH` when the browser is supplied separately. It writes captures and measurements to `captures/`. These are browser-emulated checks, not physical-device or native screen-reader evidence.
