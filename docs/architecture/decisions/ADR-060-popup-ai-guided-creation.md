# ADR-060: Guided AI creation for pop-ups: one piece at a time, the shop's tone, and advice before publishing

Date: 2026-12-30 · Status: proposed (PX-15) · Builds on ADR-030 (draft revisions), ADR-037, ADR-039, ADR-041, ADR-042 (the model gives an idea, our code draws it) and ADR-043

## Problem

"Write with AI" started with an empty text field, so the result depended on how well a marketer can write a brief. Every change went through the whole design. Going back and changing something else threw the later states away. Nothing looked at a design before it went live, and the AI knew nothing about how the shop sounds.

## Decision

1. **Questions write the brief.** Goal, day, offer, tone and audience become a plain text that the marketer sees and can take over. Free text stays, one press away. Goal and audience also go along as fields, because they decide what our code builds: a notification button, a form, a trigger, an audience rule. The form asks for what is missing before the model is paid for. A pop-up for addresses always gets the email field, and one for a code is refused without a code, whatever the model answers.
2. **Only what exists is promised.** A pop-up for notifications cannot offer a discount. The cart goal says that it stays closed until the website reports `cart_add`, which no shop system does by itself yet. "Give a code" says that Messign does not create the code.
3. **One piece means one piece.** For a headline, a text or a button, the model may answer with one text and nothing else. Our code puts it in place, builds the design again and **compares both designs node by node**. If anything else moved, the change is refused (`more_than_the_piece`). Another picture asks no model at all.
4. **In the editor only words come back.** The server gets the words and returns words. The browser puts them into that component when the marketer presses *Use it*, as one Undo step.
5. **No state is thrown away.** Before saving, each version keeps all its steps, and a change from an earlier step adds a new one at the end. After saving, the editor lists the designs that were published. These were always stored but never shown. Bringing one back is an ordinary edit: Undo works, and it is saved with the revision and draft id of ADR-030.
6. **The check before publishing is rules, not AI.** Contrast (WCAG, 4.5 or 3 for large letters, at both ends of a gradient), long words, a missing or pale button, no way to close, a countdown that is over, an empty design. It runs in the browser, costs nothing and never blocks. It stays silent on what it cannot know, such as words over a picture. It has no advice on any of our own templates, and a test keeps it that way.
7. **The shop's tone comes from what it published, not from drafts.** Up to 8 short lines from the last 15 published designs of the same website. A line with a digit, a number word, a code, "free", a deadline, an address or personal data is left out **before** the model sees it. The number and code checks never count these lines as part of the brief, so an old offer that comes back anyway is refused. The marketer sees the lines and can switch them off.
8. **"Surprise me" costs what it says:** three model requests on the shop's monthly AI budget, and nothing saved. The themes are ours, and every one says that there is no offer.
9. **Shopping days** are the ones of PX-05 plus 11.11, Black Friday and Cyber Monday, from one list (`shoppingDays.ts`), so the templates and the form cannot disagree.

## Days that were checked

- Black Friday is the Friday after the fourth Thursday of November (27 November 2026) and Cyber Monday the Monday after it, also in Turkish shops: [indigodergisi.com](https://indigodergisi.com/2026/11/black-friday-2026/), [MediaMarkt](https://www.mediamarkt.com.tr/tr/shop/cyber-monday-indirimleri.html), [Pegasus](https://www.flypgs.com/ozel-gunler/siber-pazartesi).
- 11.11 is a sale day in Turkish shops: [indigodergisi.com](https://indigodergisi.com/2026/11/11-11-indirimleri-2026/).
- Mother's Day is the second Sunday of May, Father's Day the third Sunday of June: [Türkiye](https://www.turkiyegazetesi.com.tr/haberler/her-yil-mayis-ayinin-2-pazar-gununde-kutlaniyor-2026-anneler-gunu-ne-zaman-1787128), [Dünya](https://www.dunya.com/gundem/babalar-gunu-ne-zaman-hangi-tarihte-kutlanacak-haberi-825387).
- **"Çılgın Pazartesi" is left out.** We found no shop that uses it. The name in use is "Siber Pazartesi".
- "Efsane Cuma" is the campaign name of one marketplace, so the day is called Black Friday.
- Ramazan and Kurban Bayramı carry no date, because we do not calculate one.

## Rejected

- **Letting the model return the whole design for one piece and trusting it.** It "copies" values with small differences.
- **A model as design reviewer.** It costs money, answers differently each time, and the rules find what matters.
- **Learning from drafts, or from what visitors did.** A draft is no decision yet, and visitor data has no place in a prompt.
- **Keeping the AI steps after saving.** That needs a table, so a migration, and a rule for how long. Left for later; see below.

## Consequences

- No migration and no new setting. The code can go live on its own. A browser with the new screens and an older server still works: no days, no tone, and no pieces to choose.
- AI steps are gone after *Use this design* or when the page is left. The screen says so.
- "Rewrite" does not know the original brief any more. A number in the new words has to be in the pop-up already or in the marketer's wish.
- The filter for the tone is strict on purpose. A shop whose headlines all carry an offer gets no tone.
- The check does not know the page around the pop-up, and it does not judge taste.
- No pictures made by AI, no CSS, HTML or script, no new components (PX-16 to PX-18).
