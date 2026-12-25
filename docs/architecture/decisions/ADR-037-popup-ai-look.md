# ADR-037: AI may choose the colours and corners of a pop-up

- **Status:** Accepted (2026-12-25, WP-8O). Extends ADR-033, whose other rules stay.
- **Context:** "Write with AI" ignored every wish about the look. "10% discount for new members. Porsche design" gave the same white window as any other description. A button could not have a colour at all, and a background on the root component showed as a coloured box inside a white frame.
- **Decision:**
  1. **The model may return a `look`:** four `#rrggbb` colours (background, text, button, text on the button) and one of three kinds of corners. It returns `null` when the brief describes no look, and the pop-up is plain as before. It still writes no design, no CSS and no picture.
  2. **Colours are repaired, words are not.** Text below a contrast of 4.5 on its background becomes black or white; a button in almost the colour of the pop-up takes the text colour. A `look` that is not valid is left out and the draft is still made. The consent text is on the same background, so it can always be read.
  3. **The root component dresses the whole pop-up.** Its background, text colour and corners go on the panel (`sdk/src/popupLook.ts`), on the website and on the editor's canvas alike. With a background and no text colour, the text is black or white, whichever can be read, and buttons follow.
  4. **The schema gets optional properties only:** `color` on a container; `background`, `color` and `borderRadius` on a button. All of them can be edited by hand. `popup-v1` and saved designs stay valid.
- **Consequences:** + a described style, mood or brand gives a different pop-up. + A person can now colour any pop-up. − A saved design with a background on its root changes: the colour now fills the pop-up. − No fonts, pictures or logos. − A brand in the brief is only a hint for colours; whether a shop may look like another brand is for the person who publishes.
