# Pop-up editor audit (PX-19)

**Date:** 2026-12-30 · **Version:** `main` at `5fcd9e6d` · **A1 to A5, B1 to B4 and C1 to C8 fixed** between 2026-12-30 and 2027-01-02, see the end. The list itself is unchanged and describes the version above.

## How it was done

The editor was used in a real browser (Chromium) against a local server and a throwaway database: pop-ups built by hand, published, and opened on a test shop page with the real website script. Every problem below was seen that way. Where a visitor got something wrong, the same visit was repeated with a correct pop-up to be sure the test itself was right.

Line numbers are for the version above. "PR 261" is the open guided AI creation work (PX-15); its code was read, not run.

## A. Visitors get something other than what the shop made

These come first: the app says "Saved" and "Live now", and nothing tells the shop.

| # | What happens | How to see it | Cause | PR 261 |
|---|---|---|---|---|
| A1 | **A hand-built sign-up form saves nothing.** The visitor types an address and presses the button; the window closes and the address is gone. | Add Form, Email Field, Button. Publish. Fill it in as a visitor. Saved answers: 0. With the button set to "Submit form": saved. | A new button always means "Close pop-up", also inside a form (`componentLibrary.ts:28`). | Not covered. Its check sees a button and is content. |
| A2 | **Only the last of two answers is kept.** "Ayse" and "Izmir" typed, only "Izmir" saved. | Form with two Input Fields and a "Submit form" button. | Every new field gets the same hidden name, `field` (`componentLibrary.ts:33`); answers are stored by name (`popupRender.ts:35`). | Not covered |
| A3 | **An Image without a picture hides the whole pop-up.** "Live now", and visitors see nothing. | Heading plus an Image with no picture chosen. Publish. | The server accepts an empty picture (server `popupSchema.ts:49`), the website script refuses the whole design (sdk `popupSchema.ts:53`). | Not covered |
| A4 | **In a multi-step pop-up, what you add first is never shown.** The editor shows it together with the step. | New Multi-step pop-up, add a Heading, then "Add step" and add more. Visitors and Preview show only the step. | It starts without a step, so the first parts land outside the steps, and the script shows steps only (`popupPlacement.ts:383`). | Not covered |
| A5 | **Changes to a live pop-up do not go live, and nothing says so.** The editor says "Saved", the list "Active", Results "Live now". Visitors keep the old text. | Edit an active pop-up, save, visit the shop. | The only button for it, "Publish latest edits", is under "A/B test variants", below the visible part of the screen (`CampaignResults.tsx:267`). | Not covered |

Templates and AI versions build their forms with a sending button, so A1 concerns pop-ups built by hand.

## B. Work that cannot be saved or finished

| # | What happens | How to see it | Cause | PR 261 |
|---|---|---|---|---|
| B1 | **Choosing "Open a link" stops all saving** until a full address is entered. Everything done meanwhile stays unsaved, under "Invalid designDocument: must be an http(s) URL". | Button, "Open a link", carry on working. | The choice stores an empty address at once (`actionEditor.tsx:46`), which the server refuses with the whole design. | Not covered |
| B2 | **An address without `https://` is erased.** `www.shop.com/indirim` disappears when you leave the field. | Type it into the URL field. | `propertyControls.tsx:260` puts the old value back. | Not covered |
| B3 | **Emptying the "Email Permission" text stops all saving**, as in B1. | Clear the text and leave the field. | The server requires the text; the field does not say so. | Not covered |
| B4 | **"Turn on notifications" cannot be seen or clicked** as a button action. The sixth choice lies outside the panel. | Select a button, look at "When clicked" (1440 px wide screen). | Six choices in one row that cuts off the rest (`propertyControls.tsx:164`). | Not covered |
| B5 | **Unusable on a phone, poor on a tablet.** On a phone the side panels cover the design, and the close button is off the screen: reloading the page is the only way out. On a tablet half of the design is covered. | Open a pop-up at 390 and 820 px. | Two fixed side panels (`PopupEditorShell.tsx:271`, `:649`). | Says itself that the editor is for a computer |

After B1 the work is not lost for good: the same browser offers it again on reopening ("Restore it"), and that works. The copy is kept in that browser only. B3 was not reopened, but fails to save in the same way.

## C. Friction

| # | What happens | Where |
|---|---|---|
| C1 | Clicking a component that does not fit does nothing and says nothing, for example Image or Countdown while a form field is selected. | `ComponentLibraryPanel.tsx:56` |
| C2 | "Results" on a pop-up low in a long list opens far above (about 2,800 px with 40 pop-ups). On screen nothing changes. | `WebsitePopups.tsx:205` |
| C3 | Backspace on a tick box or color box deletes the whole component. Undo brings it back. These boxes pass shortcuts on by design, so that undo works there; deleting should not be one of them. | `editorKeyboardShortcuts.ts:27` |
| C4 | Leaving within two seconds of an edit asks "Discard unsaved changes?". Autosave then saves it, yet the question stays and still says the edits are not saved. | `PopupEditorShell.tsx:629` |
| C5 | Setting something for Mobile while the design shows Desktop changes nothing you can see. The two switches do not follow each other. | `PropertiesPanel.tsx:225` |
| C6 | The Mobile and Tablet settings offer font size and alignment for a divider, and show 16 as the size of a heading that is 24. | `PropertiesPanel.tsx` |
| C7 | The design does not change while you type, only when you leave the field. Double-clicking a text in the design does not edit it. | `propertyControls.tsx` |
| C8 | Move, duplicate and delete for a step are 11 to 12 px wide and invisible until the mouse is over them, so a touch screen has no way to find them. Deleting a step does not ask. | `StepStrip.tsx:86` to `:115` |
| C9 | An archived pop-up opens and saves like any other, though it can never be shown again. | `WebsitePopups.tsx` |
| C10 | A pop-up cannot be renamed, copied or searched for in the list. The name in the editor cannot be changed either. | `WebsitePopups.tsx` |
| C11 | "Field name" refuses "Ad Soyad" with a rule about lowercase letters and underscores. A shop should not need this field. | Goes with A2 |
| C12 | A countdown accepts an end in the past without a word. | PR 261 warns about it |
| C13 | The color box shows black for "default", also for a button whose default letters are white. | `propertyControls.tsx` |

An empty heading, an empty pop-up and a pop-up that cannot be closed can all be published without a warning. PR 261 adds one for each.

## Suspected, tried, and fine

- Two people editing the same pop-up: the second save is stopped, explained, and nothing is overwritten, also after further edits.
- Closing the browser tab with unsaved work: the browser asks first, and the work is offered again.
- Undo, redo, duplicating, and moving parts by dragging, both in the design and in the layers list.
- The design, Preview and position on the page agree for eight of the nine formats. The floating button is the exception: the editor shows the open window, while visitors first see a round ★ button.

## Not tried

A pop-up in Safari or Firefox, a screen reader, the AI writer with the real model, uploading pictures, and the A/B test screens beyond opening them. The published pop-ups on messign.com were not looked at.

## Suggested order

1. **A1 to A4**, together: a button added to a form sends it, each field gets its own name, a multi-step pop-up starts with a step, and a pop-up with an empty picture cannot be published (and the script skips the picture instead of the whole pop-up). Also a check before publishing for designs that already have these problems.
2. **A5**: "Publish changes" in the editor and at the top of Results whenever there are changes visitors do not see yet.
3. **B1 to B4**: unfinished settings no longer block saving, `https://` is added for the shop, and the six actions become a list.
4. **C1 to C4**, small and quick.
5. The rest, and B5 only if shops ask to edit on a phone.

None of this needs a migration.

## Fixed since: A1 to A5, B1 to B4, C1 to C8

- **A1:** when a pop-up asks for something and nothing sends it yet, a new button is set to "Submit form". Further buttons close the pop-up, as before.
- **A2:** every new or copied field gets a field name of its own (`field`, `field_2`). Results show the answers under these names.
- **A3:** the website script leaves out an image without a picture and shows the rest. This also repairs pop-ups that are already published, once the new script is live.
- **A4:** the first "Add step" makes what is already there Step 1. With steps, a component goes into the open step, never next to them.
- **A5:** saving still never changes a live pop-up. Now the editor says that visitors see the version of a given time, with "Publish changes" next to it; the list marks the pop-up "Changes not live"; Results says it at the top. The same goes for a pop-up that is scheduled or paused. The button shows only when the design really differs: before, it was offered after every publish, also with nothing to publish.
- **B1:** "Open a link" goes into the design once there is an address. Until then the button keeps doing what it did, and the panel says so. Everything else is saved as usual.
- **B2:** `www.shop.com/indirim` gets its `https://`. What cannot be an address stays in the field, with the reason.
- **B3:** the Email Permission text, field names and the coupon code cannot be emptied any more: the last text stays, and the field says so. These are all the texts the server requires.
- **B4:** more than four choices stand in two columns, so "Turn on notifications" can be seen and clicked.
- **Found on the way and fixed:** a click on the *name* of a setting pressed its first choice or its reset arrow (a click on "When clicked" made the button "Close pop-up"); a second click on "Open a link" erased the address; half-typed text carried over to the next component.
- **C1:** a component that does not fit into the selected block goes right after it, and a line above the list says so. When the pop-up is full, the line says that instead.
- **C2:** results open under their own pop-up, and the row comes up when it was low on the screen. The same button closes them.
- **C3:** Backspace and Delete do nothing to the component while any field has the focus. Undo still works in a tick box and a color box.
- **C4:** leaving saves first and closes then. The question comes only when saving fails.
- **C5:** the view of the design and the Desktop, Tablet and Mobile choice in the settings are one switch. On a phone or tablet view a line says that the settings above it count on every screen.
- **C6:** Tablet and Mobile offer only what changes something for a visitor. Which that is was measured with the website's own renderer, component by component (`responsiveFields.ts`). One that was set before stays, to be taken back. The boxes show the size the text really has; a width nobody set says "Automatic", so that 100% can be chosen. The normal text size box said 24 for every heading and now goes by its level.
- **C7:** the design follows every letter and number. One visit to a field is one undo. While a text is not valid, the design shows the one from before. Addresses and dates still wait until the field is left. A double click on words in the design opens them in the settings, all marked, so one can type at once; the writing itself happens there and not inside the design.
- **C8:** the open step has its four buttons always in sight, 32 by 32 px. Deleting a step with something in it asks first, also from Layers, the settings and the keyboard.
- **For pop-ups made before:** nothing is changed in them. The design check names these problems in the editor and before publishing, and Results shows them for a pop-up that is live.
- **Still possible:** a button added *before* the first field keeps "Close pop-up", and a component can be dragged out of a step. A "Submit form" button in a step before the last one sends at once, and the steps after it are not shown. The design check names all three.
