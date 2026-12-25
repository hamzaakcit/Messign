# ADR-042: AI makes three versions, a person chooses and changes one in words

- **Status:** accepted, 2026-12-26 (PX-04). Extends ADR-037, ADR-039 and ADR-041.
- **Context:** "Write with AI" saved one design at once. A marketer who did not like it had to start again or open the properties panel, and a pop-up without an offer came out as plain text on one colour.
- **Decision:**
  1. **Three versions of one description**, asked for at the same time in three requests, each with its own direction (a coloured side and direct words; one colour all over and warm words; a coloured band and very short words). The brief wins over the direction. Three requests, because one long answer could run into the 25 seconds a request may take, and because one bad answer then costs one version, not all.
  2. **A version that fails the checks is left out**, and the screen says how many were. Only when none is left the request fails.
  3. **Nothing is saved until a person chooses.** The browser keeps the model's answer ("idea") and sends it back. The server treats it like an answer that just arrived: same schema, same checks, and the design is built again on the server. A design document is never taken from this route.
  4. **Changes in words** go to the model with the description, the earlier changes, and the version as it is. A change counts as part of the description, so a number or code in it is allowed from then on, and it is screened for personal data in the same way. At most 30 changes of 300 characters.
  5. **For a change, the model sees the colours** of the version, also when they are the shop's saved look (this replaces "not what it is" in ADR-041 point 6, for changes only). "Make it darker" needs them. When it leaves them alone, the version keeps following the shop's look, with its logo.
  6. **New layout "solid"**: the main colour fills the pop-up. And without an offer, the title now stands on the coloured side or band, so these layouts work for every message.
  7. **Countdown:** the model may give the end of an offer (`ends_at`), in Turkish time; a date alone means the end of that day. A moment that is over, or more than a year away, gives no countdown. The card shows the exact end, because a person has to check it. The model is told today's date.
  8. **"Nothing changed" is decided by the server**, which compares what a visitor would see before and after.
- **Consequences:**
  - Three model calls per description and one per change, all within the tenant's monthly AI budget. Saving costs none.
  - A version that is not saved is gone when the page is closed.
  - Text stays the marketer's to check: the checks find invented numbers and codes, not a wrong promise in words.
- **Not included:** pictures made by AI. They cost far more than text and wait for the owner's decision on a budget. Pictures from the library work.
- **Rejected:** saving all three as drafts (leaves unwanted campaigns behind); letting the model write the design document (it could produce anything, and unreadable pop-ups).
