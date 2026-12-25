# ADR-043: Ready-made pop-ups are words and settings, drawn by the same builder as AI

- **Status:** accepted, 2026-12-26 (PX-05). Extends ADR-039, ADR-041 and ADR-042.
- **Context:** the gallery showed 20 templates as text. They were English, plain, opened on every page load for everyone, and their buttons led to `example.com`.
- **Decision:**
  1. **One builder.** `popupDesign.ts` draws a pop-up from words. "Write with AI" and the templates both use it, so a better layout reaches both. A template holds words in Turkish and English, a layout, colours of its own, and its moment, audience and limits.
  2. **The card is the campaign.** The server sends the templates for one website: in its saved look and with its own address behind the buttons. The card draws that design with the website's renderer, and "Use this template" saves the same design and settings as a draft. A shop can also choose the template's own colours.
  3. **Every template brings its settings,** shown in words on the card. What opens over the page shows once per visit, stops after a few times and pauses for days. Bars stay until they are closed. When the website has to report something first (a cart left waiting), the card says so.
  4. **Examples are named.** Discounts, codes, amounts and dates are examples, and the card says which to replace under "Before you publish". A code is shown in the pop-up after the form; no email with it is promised, because none is sent.
  5. **Shopping days** (ten, for Türkiye) come with the next one first. Dates are worked out in Türkiye time. Ramazan and Kurban Bayramı have no date: they move every year, and a wrong one is worse than none.
- **Consequences:**
  - The list route takes `installation`, `language` and `colours`. Without them it answers in English with example addresses, for pages that are open during a deploy.
  - A picture is a small page of its own, so it is made only when its card comes into view.
- **Not included:** photographs in templates. The library works in the editor; ready-made pictures need a licence decision.
- **Rejected:** screenshots of templates (they go out of date and cannot show the shop's look); one template per language (the two would drift apart).
