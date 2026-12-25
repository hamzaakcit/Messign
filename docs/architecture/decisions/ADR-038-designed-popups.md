# ADR-038: Pop-ups with a layout, and an AI that chooses one

**Status:** accepted 2026-12-25 (PX-01). Builds on ADR-027 (design as data), ADR-028 (renderer), ADR-037 (AI look).

## Context
A pop-up could only be one column in the browser's own type sizes, one font and flat colours. The AI could therefore not make anything but a plain pop-up, however good its words were.

## Decision
1. **New settings on existing components, no new component types.** Text size, weight and kind (small line, label, small print); a second colour for a gradient; font, width and "reaches the edge" for the pop-up; sizes, gap and "below each other on a phone" for columns; height and "fill" for pictures; full width and large for buttons. All optional: a design without them is drawn as before. There is no migration.
2. **Names and checked numbers, never CSS.** `sdk/src/popupLook.ts` turns them into styles from fixed lists. The editor's canvas uses the same function, so there is one place to change.
3. **Fonts that devices already have.** Four families of system fonts. A pop-up loads no font: no delay, and no request to another company from a visitor's browser.
4. **The model chooses, our code builds.** The model picks one of three layouts, a large offer line, small texts, a font and colours. `buildDesign` makes the design, checks that every text can be read on its ground (4.5 to 1, both ends of a gradient) and replaces what cannot. A side or band without anything to show becomes a plain column. The narrow formats get a layout that fits.
5. **The picture is the marketer's.** It comes from the website's own library or an upload. The model is not told its address and does not see it.
6. **Always a look.** Before, a description without a style gave a plain white pop-up. Now the model chooses one that fits, and where it fails ours is used.

## Consequences
- A browser with the previous Messign files ignores the new settings: the pop-up is complete and works, but plain, for up to five minutes after a deploy.
- Announcement bars put text, code and button on one line where there is room. The window no longer has the browser's focus line around it; focus still starts in it. Both also change pop-ups that are already published.
- A picture has an empty description after "Write with AI", so a screen reader skips it. The marketer can add one in the editor.
- The templates do not use this yet (PX-05), and a shop's own brand colours are not known (PX-03).
