# ADR-062: A new frame for the Lucy page: six places in a menu, behind a switch, with the old screens inside

- **Status:** Accepted (2026-12-31, LW-02). Amends ADR-015 (tabs and tiles) and ADR-016 (what is on the page) for the new look; both stay true for the old one until LW-22 removes it.

## Problem

`/marketing` grew one tab at a time: up to eight tabs, a second row of tabs inside Website, tiles that repeat the tabs, and the app's own sidebar around it. A shop owner has to know our words (journey, segment, template, installation) to find anything. The owner approved a new design of the whole product on 2026-12-31. It cannot replace the page in one step.

## Decision

1. **Six places instead of tabs:** Lucy, Campaigns, Customers, Results, Brand, Settings. On a phone the first four are a bar at the bottom and the rest is under More. Every section of the old page has one place, and the parts of the Website section go where a person looks for them:

| Place | Holds |
|---|---|
| Lucy | what you can make, writing with Lucy, the email studio |
| Campaigns | emails, automatic messages (journeys), pop-ups and notifications, email designs (templates) |
| Customers | people, groups (segments) |
| Results | website numbers and visitors |
| Brand | the look (it was a step of the website setup) |
| Settings | sending, your website (setup, consent), you |

2. **Still one page, `/marketing`.** No second page and no new route, as ADR-015 wants. New: every place has an address (`/marketing?section=customers`), so Back, reload and a copied link work. An editor with unsaved work can refuse to be left, for the menu and for Back.
3. **Off by default, per browser.** `/marketing?look=new` turns it on, `?look=old` or "Back to the old look" (Settings, You) turns it off. It is a preference, not a permission: both looks read and write the same records, and the server decides what a person may do. So it needs no server setting and hides nothing secret.
4. **Old screens inside until each has its new design** (LW-03 to LW-21). They take the new colors and letters from variables; their content is unchanged. Nothing is shown that does not work. A member is not offered what the server would refuse and is told who can do it.
5. **The page brings its own menu.** While the frame is drawn, the app's sidebar, header, phone tabs and floating widgets step aside (`ownFrame` in the UI store). The page is light whatever the saved theme is, because the design is.
6. **Messign's own workspace** keeps its Company-OS pages (Offers, Calendar, Builder, Saved Reels, Shop settings) and the way back to the other modules, under More. They are frozen and unchanged. A tenant never gets them, also not by address.
7. **New shared parts live in `client/src/engage/shell/`.** `client/src/engage/ui.tsx` stays the old look's.

## Consequences

- + The owner can use the real product in the new frame from the first day, and go back with one click.
- + A piece can be finished, compared with the design and merged alone.
- − Until LW-22 there are two looks to keep working. The old one gets no new features. Its tests stay until it goes.
- − Some old texts still say "Open Website, then Setup" or "segment". They are replaced with their screens.
- The notification bell and the search button of the old header are not in the new frame. Both belong to Company-OS. ⌘K still opens the search.

## Not now

The first page shows only what a person can make. What waits, what runs and what Lucy suggests follow when the pages behind them can answer (LW-19).
