# ADR-036: A consent policy can carry one text per language

- **Status:** Accepted (2026-12-25)
- **Context:** A published consent policy is one text. messign.com has Turkish and English pages, so its policy said everything twice, Turkish first. The bar shows the first 240 characters, so English visitors read only Turkish. The bar also kept its first language when a visitor changed the site's language, because that does not reload the page.
- **Decision:**
  1. **The published text may be divided into parts, each under a line with only `[tr]` or `[en]`.** The bar and the preferences center show the part in the bar's language, or the other part when that one is missing.
  2. **It stays one policy text:** one version, one hash over all of it, one publication. No new column, so no migration and no change to the consent API.
  3. **The admin screen writes the marks.** An admin sees one box per language and cannot publish with one of them empty.
  4. **A text that is not clearly divided this way is not divided at all,** so every policy published before this works as it did and no words are hidden.
  5. **The bar shows 300 characters instead of 240,** which is enough for both texts of messign.com. The preferences center always shows everything.
  6. **A second `consentBanner` call with a `locale` changes the language of the bar.** It never adds a bar and never asks for the policy again.
- **Consequences:** + what was shown in either language can be proven from one stored record; + no deploy order to respect. − The marks are visible in the version history, which shows the stored text exactly. − A change in one language is a new version for both, and every visitor is asked again. − A third language needs its own bar words first (`sdk/src/bannerCopy.ts`).
