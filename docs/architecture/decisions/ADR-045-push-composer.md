# ADR-045: A push notification is written as a draft, and only a confirmed question sends it

- **Status:** accepted, 2026-12-26 (PX-06). Extends ADR-040, ADR-041 and ADR-042.
- **Context:** the push form asked for an "Icon URL", an "Image URL" and an "Action id". Its button sent to every subscriber without a question, a text that was not finished could not be kept, and the preview was one box that looks like no device.
- **Decision:**
  1. **Always a draft first.** The composer saves a draft and then sends that draft. A draft can be changed and deleted, and leaves the state `draft` once: a second send of the same draft is refused. When the server refuses to send, the text is still there.
  2. **A question with a number.** "Send to 1,240 subscribers now?" with the number counted at that moment. Nobody to send to means no send button. Changing the text takes the question back.
  3. **Pages, not addresses.** A person types `/sale`, and the screen shows the full address. Every page must be on the website itself, on the server too.
  4. **A button has a label and a page.** Its id is made by us. The page travels in the notification, and the worker file opens it. An older worker file opens the page of the notification, and the screen says so with a link to the current file.
  5. **Pictures come from the library.** The icon starts as the one in the saved look (ADR-041).
  6. **AI writes three texts** in one call, with the rules of pop-ups (ADR-042): no personal data in the description, and nothing claimed that the description does not say. Each text is judged by itself. Choosing one fills the form and saves nothing.
  7. **The preview shows what a device leaves out.** Chrome on a Mac has no big picture and keeps buttons in a menu; Safari shows neither buttons nor icon; Firefox has no picture; an iPhone shows only the text, and only for a website on the Home Screen.
- **Consequences:**
  - No migration: the state `draft` and a list of buttons already existed.
  - Creating a campaign that sends at once still works through the API. The screen no longer uses it.
  - A shop that hosts `messign-push-sw.js` replaces the file once to give buttons pages of their own.
- **Not included:** quiet hours and a weekly limit (PX-07).
- **Rejected:** a confirm box of the browser (it cannot show the number while it is counted); different pages for the button ids in the settings of the website (one more thing to set up, for something that belongs to the text).
