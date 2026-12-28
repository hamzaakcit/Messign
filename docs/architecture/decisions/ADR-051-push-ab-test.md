# ADR-051: A push can be tested with two texts, and no text is called better by chance

- **Status:** accepted, 2026-12-27 (PX-13). Extends ADR-045 and ADR-047.
- **Context:** the roadmap asks for two texts for a part of the audience, the better one for the rest, and "not enough data yet" where that is true. Our journey report judges a difference with an approximation that fails on small groups: it calls 3 clicks of 10 against 0 of 10 a difference, which chance alone brings one time in five. Most shops have small groups. The pop-up test showed only percentages, next to a "Declare winner" button.
- **Decision:**
  1. **Only the title and message differ.** Picture, page, buttons and audience are the same, so a difference in clicks has one cause.
  2. **By lot.** 10 to 100 percent of the audience is drawn at random and split into two equal halves. The rest waits. With 100 percent nobody waits, and the campaign only shows the result.
  3. **Judged once, at a moment fixed before:** 1 to 24 hours after the last notification of the test went out. Looking again and again until something shows would name winners by chance. A test that is still going out, for example because of quiet hours, is not judged yet.
  4. **An exact test** (Fisher's, two-sided) on clicks out of notifications that the push service took. A text is better when chance would bring such a difference less than 1 time in 20.
  5. **No clear difference: the rest gets both, half and half.** No text is favoured without a reason, and the extra figures may still show one. Those are looked at again and again, so there the bar is 1 in 100.
  6. **The figures it was judged on are kept.** Later clicks show in the table and do not change the result.
  7. **Said before sending:** how many get each text, and how big a difference a test of that size can show, from the website's own click rate, or 5 in 100 while there is none.
  8. **The same honesty for pop-up tests:** the results name a variant only when it is clearly better than every other one (1 in 100, stricter with more variants, because the figures are watched). "Declare winner" stays the person's choice and says when the figures do not support it.
- **How it works:** every recipient is queued when the campaign starts, as before. The rest is queued for "infinity", so nothing sends it until the result is there. Consent, quiet hours, the weekly limit and the send switches are asked for the rest when it goes out. Pausing holds the result back, and cancelling stops the rest. If sending was off for more than a day after the result was due, the rest is closed as expired, like any late send.
- **Consequences:**
  - Migration 180, before the server is deployed. It only adds; the server before it works unchanged on it.
  - One time in 20, two equally good texts still give a "better" one. That is the price of deciding at all. The screen shows the figures.
  - Small shops will often read "not enough data". That is the true answer.
  - A test cannot be combined with "at this hour on each visitor's own clock": the halves must go out together to be comparable.
  - Someone with two browsers can get both texts.
  - The journey report (WP-21) kept its approximation at first. Since 2026-12-27 it uses the exact test too, with the bar of 1 in 100, because it is looked at again and again while it grows. Its 95% interval stays as information. With small groups the interval can disagree with the test either way, so the report never gives it as the reason.
  - Pop-up figures count showings, and one visitor can see a pop-up more than once. The stricter bar covers some of that, not all.
- **Rejected:** more than two texts (each needs its own share of a small audience); choosing by "shown" or "closed" (browsers do not report those reliably); giving the rest text A when nothing is clear (it looks like a result); shifting more people to the leading text while the test runs (hard to explain, and it needs far more people).
