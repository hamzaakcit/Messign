# ADR-041: Each website has a look, read from the site and confirmed by a person

- **Status:** accepted, 2026-12-25 (PX-03)
- **Context:** A shop's colours, font and logo were not kept anywhere, so each pop-up started plain, and the AI guessed a brand or had to be told.
- **Decision:**
  1. **One look per website** (`website_installations.brand_look`, migration 172): background, text, main colour, button, button text, corners, one of the four pop-up fonts, a logo and a square icon.
  2. **Read, then confirmed.** "Read it from my website" proposes a look and saves nothing. Only a look that a person saved is used.
  3. **The reading is text only** (`brandReader.ts`): the home page and up to five of its style files. No script runs, no AI is asked, nothing of the page is kept. It uses the tenant's own website with a current domain proof, never an address from the request.
  4. **Requests go to public addresses only** (`fetchPinned`): https on the normal port, every name looked up and refused if any of its addresses is private, the connection made to exactly the address that was checked, the same again after each redirect (three at most), with limits on size and time. Five readings a minute per website.
  5. **New pop-ups copy the look**; they do not follow it. A later change of the look never changes a pop-up that a person has approved.
  6. **The brief wins.** The model is told that the shop has a look, not what it is, and leaves the look out unless the brief describes one. The logo is shown only on the shop's own look.
- **Consequences:**
  - The proposal is a guess. Sites that build their page in the browser, block automatic visits or name things unusually give little, and the screen says so. Everything can be filled in by hand.
  - A logo read from the site stays on the shop's server: when the shop moves it, the pop-up loses it. Uploading it to the picture library avoids that.
  - Unreadable colour pairs are corrected when a pop-up is made, as for AI looks (ADR-037).
- **Also fixed here:** `filePin.ts` answered Node's address question in a form that Node 20 and newer refuse, so the file proof of a domain always failed for real websites.
- **Rejected:** letting an AI look at a screenshot (needs a browser on the server and costs on each reading); one look for the whole organization (shops can have more than one brand).
