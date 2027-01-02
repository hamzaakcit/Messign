# Weekly Progress

Append one entry per session: date · session · WP · done · remaining · next · blockers. Newest on top.

## 2027-01-02 · One list of everything the shop makes (LW-11)
- **Why:** emails, automatic messages, pop-ups, notifications and designs each had a screen and words of their own. Nobody could see in one place what still needs them, what is running and how it went.
- **Done (ADR-070):** the Campaigns page of the new look is one list. On top, as cards, what waits for somebody, with one button that goes on with it. Then what is running, then what is finished. Each thing has its picture, one line for where it stands, and one number.
- **The picture is the thing itself,** small: the email, the pop-up as the website draws it, the notification.
- **Something that reaches nobody does not say "on".** It says what holds it, for example that all emails are stopped or that the website is in test mode, and leads to where that is changed.
- **How it went:** an email that left some people out on purpose says whether it helped, with both groups side by side. In the first three days it says that it is too early. An email that went to everybody shows how many got it and claims nothing.
- **Beside the list:** one thing with its numbers and what can be done now: change it, pause it, turn it off or on again, stop it, use it again, look at it as a visitor. Whatever cannot be taken back is asked about first.
- **Deleting:** a design, pop-up or notification that nobody has got or seen. Everything else is finished and stays.
- **After sending,** the person is back on this page with the email open beside it, and the page follows it until everybody has it.
- **The first page** has a sixth way to begin: a notification.
- **The old screens** are behind three links at the bottom, and the old look is as it was.
- **Found on the way:** taking customers out of a big audience read the whole list for every step until the database had counted the table; it is two quick steps now. Pictures were only asked for once they were in sight, not shortly before, because the page scrolls inside its own box. The list did not notice when something was turned on in a panel over it.
- **Dates** within half a year are written without their year in the whole new look.
- **Checked:** Client, all 2,701 tests. Server, in the full run on fresh databases, 4,057 passed and one failed: that test read the answer to a delete by the wrong name; corrected, it passes. All 93 browser tests with a real server have passed: 92 in the full run, and the last one after the new test stopped writing to a customer that the other one reads. The new ones at 320, 390, 1024 and 1440 pixels, without sideways scrolling, with the automatic accessibility check. Type-checks and release builds are clean. 18 rules broken on purpose: a test noticed 17, and the last one has a test now. With 100,000 customers the list takes 6 to 8 ms in the database's own time, and one number up to 0.6 seconds.
- **Not verified:** a real phone, a real screen reader, a design made by the real Lucy (the test puts one into the database).
- **Not done:** since when a pop-up is live (needs the migration of LW-14); the new design of the screens behind the list (LW-12 and later).
- **Owner steps:** none. There is no migration.
- **Next:** LW-12, the last check before something goes out.

## 2027-01-02 · Adding somebody, their role, and removing them (LW-10)
- **Why:** only Messign could add somebody to a shop, with a script and a temporary password. A shop has to do that itself, on the day somebody starts or leaves.
- **Done (ADR-069):** in Settings under People, in the new look, for an admin.
- **Adding:** an address and what the person may do. Messign makes a link that works once, for seven days. Whoever opens it sees who invites them and to which shop, chooses a name and a password, and is in. Nobody gets a password from somebody else. The link is shown once; if it gets lost, a new one replaces it.
- **The role:** admin or member, changed in the row of the person, together with whether they hear when something breaks. Somebody is always an admin, also when two give it up at the same moment.
- **Removing:** the person is signed out at once and cannot sign in any more. What they made stays, and the list of what changed still has their name. Invitations they had sent stop working.
- **The email with the link** leaves from the same address as the emails of LW-09, which is not set up yet. Until then the page does not claim an email: the admin copies the link, or opens a ready email in their own mail program.
- **Not in Messign's own workspace:** an account there opens far more than a shop, so nobody can be added, changed or removed there from this page. The database refuses it too.
- **Found on the way:** signing in to a shop's account also wrote a row for it into the default organization when its own was missing. That would have brought a removed person back in the wrong place. Fixed. Making somebody an admin switched off their emails when something breaks; the tick now follows the role where it can be seen. Somebody joining at the moment their inviter is removed could have failed with an error; the order of the steps in the database is the same now. When a password is changed later, the server took any digit for the special sign it asks for; now it asks for what the page says. In the list of customers, while a new search was loading, the line above the list already said that the people of the search before match the new words; it says "Looking…" now. Something saved in Settings while the list of changes was loading for the first time was missing from it until the next visit; it is asked for again now.
- **Checked:** server, in the full run on fresh databases, 4,027 tests passed and five ran out of time on a busy computer; repeated alone, all five passed. Client, all 2,670. Browser tests with a real server, 84 of 85; the one that failed was the customer search, and after that and the list of changes were repaired, all 42 tests of customers, groups, the team and Settings passed on the code of `main`. The new ones at 320, 390, 1024 and 1440 pixels, without sideways scrolling, with the automatic accessibility check. Migration 187 twice in a row. Rules broken on purpose, three in the database and two in the page: a test noticed each.
- **Not verified:** a real phone, a real screen reader, a real email with a link.
- **Not done:** "I forgot my password" (needs the same sending address, in the backlog as LW-10b); one person in two shops; changing the role of an open invitation.
- **Owner steps:** migration 187, before this is merged.
- **Next:** LW-11, one list of everything the shop has made.

## 2027-01-02 · What changed, who did it, and who hears when something breaks (LW-09)
- **Why:** the log has known who changed what for a long time, but no screen showed it. And when something broke, a shop only found out by opening Settings. A shop that does not look for a day loses the emails that waited.
- **Done (ADR-068):** two more parts of Settings, in the new look: People and Records.
- **People:** everybody in the shop with what they may do. An admin chooses who gets an email when something breaks, and everybody may choose for themselves. By default an admin gets them and a member does not. If nobody does, the page says so in red.
- **Records, for an admin:** what changed and who did it, one plain sentence for each entry, by day, and a second list for signing in. Also the day of the agreement about the customers' data. If an entry was changed after it was written, the page says so.
- **More is written down:** pop-ups, websites, customer lists and notifications were not in the log. A new monthly limit now says what it was before.
- **The email:** once when something breaks, once more after three days if nobody repaired it, and for some things when it is over. New: when four fifths of the monthly limit are used, and when it is reached. Everything there is to say at one moment is one email. Nobody hears about something only an operator can repair.
- **These emails come from Messign's own address,** not from a shop's, and do not go through the send gate: they go to the people of the shop, never to a customer. They have a switch of their own, which is off until the owner has set up that address. Until then the page says that these emails are not switched on yet.
- **Found on the way:** the check of LW-08 on GitHub hung twice, until its time limit. Removing the test shop with 150,000 customers never ended, because the database planned for empty tables. Fixed in hamzaakcit/Messign#284, with the cause proven on a local database.
- **Checked:** server: in the full run on fresh databases 3,991 tests passed and two failed. Both are guards that speak up when something new is allowed: a route a member may use for themselves, and a second place that sends email. Both are now named there, with a stricter rule for the second, and pass. Client: all 2,622. All 76 browser tests with a real server, the new ones at 320, 390, 1024 and 1440 pixels, without sideways scrolling, with the automatic accessibility check. Type-checks and release builds are clean. 34 rules broken on purpose: 33 noticed by a test, and the last one was a call that did nothing, which is gone. The email to a shop was looked at in a browser at two widths, not in a mail program.
- **Not verified:** a real phone, a real screen reader, a real email through Amazon SES.
- **Not done:** adding and removing people (LW-10).
- **Owner steps:** migration 186, before this is merged. Messign's own address at Amazon SES (docs/runbooks/ops-monitoring.md), after the new look is the default and before the first live shop.
- **Next:** LW-10, adding somebody, their role, and removing them.

## 2027-01-02 · Where answers go, and the company under every email (LW-08)
- **Why:** an answer to an email went to the address it was sent from, which often nobody reads. And nothing made sure that an email says which company it is from; that was left to whoever wrote the template.
- **Done (ADR-067):** two more rows in Settings, in the new look. An admin opens and changes them, a member reads them. The old look has one card for both.
- **Where answers go:** an address somebody reads. If its domain clearly gets no email, the page says so and keeps what was typed. An address on another domain (Gmail, for example) is allowed, and the page says that too.
- **At the bottom of every email:** the company with its registered name and MERSIS number, or a sole trader with name and tax or identity number, and an address if wanted. The page shows what people will see while it is typed. A number whose check digits do not fit is doubted, never refused.
- **Every email gets them from the server** when it is made: campaigns, automations, the Studio, imported templates. The preview of a template shows the same. An email that already has them in its own footer does not get them twice.
- **Live campaign emails without them are refused,** and sending cannot be turned on in live mode until both are set. What a customer waits for, such as an order confirmation, is not held up by this.
- **The log** says that they changed and who did it, never to what: a sole trader's are personal.
- **Found while building it:** a template with a capital "İ" in front of its styles, for example in the title, could not be saved ("a variable inside <style> is not allowed"). Fixed, with a test.
- **Found while looking at the pictures:** in the long form the message about a wrong field stood at the very end, out of sight on a phone. It now stands right under the field, for the monthly limit as well.
- **Checked:** server: in the full run on fresh databases 3,928 tests passed and five failed. Two ran out of their 15 seconds on a busy computer and pass on their own. Three need last month's table, which a new database does not have early in a month; they fail on main in the same way and pass with the test setup of hamzaakcit/Messign#280. Client: all 2,598. All 71 browser tests with a real server, the new ones at 320, 390, 1024 and 1440 pixels, without sideways scrolling, with the automatic accessibility check; the lines at the bottom were changed a little after that, and the 10 of Settings were run again. Type-checks and release builds are clean. 27 rules broken on purpose, all noticed by a test.
- **Not verified:** a real phone, a real screen reader, a real answer to a real email through Amazon SES. The numbers are not looked up in the trade registry.
- **Not done:** the MERSIS number in SMS, which has to be settled before SMS goes live.
- **Owner step:** migration 185, before this is merged.
- **Next:** LW-09, what changed and who did it, and an email to the admin when something stops.

## 2027-01-02 · The journey test that counted how many customers meet
- **Why:** "several customers at once, never more than allowed" (WP-45) failed once in CI on PR 283 (3 instead of 4) and held up a change that had nothing to do with it. Each customer stayed in the step for only 10 ms, so on a slow machine the four never met. With a slowed database connection the old test failed the same way.
- **Done:** whoever is in the step now stays until nothing else of the tick is at work, and then all go on together. So as many meet as the tick handles at once, no fewer and no more. There is no time limit in it: an engine that handles three fails at once.
- **A second test had the same fault:** "a campaign leaves turns for its own shop's events" counted how many customers were through beside a hundred events. The same engine gave 21 to 35, and the test needs 21. It had not failed yet. It now works the same way, with half as many customers and events, and asks for more than 60 in 100 instead of more than 20.
- **The other tests in the file** stay as they are. With slow, unsteady and stalling connections and with every core busy, those that count an order kept a wide margin (for example 7 where 12 is the limit).
- **Checked:** both passed 10 of 10 runs with every core of the computer busy, half of them with a slow, unsteady or stalling database connection as well. The whole file passed like that too. With an engine that handles three, five or eight at once, or a fifth one only from the middle on, the first test fails and names that number. With one that puts events first, the campaign first, or gives the campaign one turn in four, the second fails. Only tests changed, nothing in the engine.
- **Full server run** on fresh databases, in three parts side by side: 3,917 passed, 9 skipped, three failed. Those three write into December, which a fresh database does not have today (`engageWebsitePopupAnalytics` twice, `engageWebsitePushOptIn`); pull request 280, merged since, repairs them. Type-check clean.
- **Remaining:** nothing here.

## 2027-01-01 · Server tests no longer block each other over a new month of website events
- **Why:** `engageTablesThatGrow` failed now and then with "deadlock detected" when test files ran side by side. Making a month locks `engage.website_events` and then `organizations`; another file's teardown locked `organizations` first and reached `website_events` later. `engage.events` was already protected against this, `website_events` was not.
- **Done:** the teardown locks both tables that are kept in months before it deletes a shop, and every engage test that deletes a shop does it this way. A new test fails when a table kept in months is missing there. Only tests changed.
- **Found while checking:** early in a month, `engageWebsitePushOptIn` passed on a fresh database only when another file had already made last month (it failed alone today). The months of `website_events` are now made before any test, as those of `engage.events` already were.
- **Checked:** before, the two ways to make a month failed in 10 of 10 tries against the teardown; after, in none of 10. Full server run together with LW-07 and PR 282, on fresh databases, in two halves side by side: 3,920 tests passed, 1 failed, no deadlock. The failure: a test in `engageWebsiteConsent` waited 21 seconds for a table that another connection held, most likely the teardown of a shop with 150,000 customers; the teardown takes as long without this change, and the file passed three times beside the files that make months. Type-check clean.
- **Seen in the product, not changed:** deleting a customer while a month of `engage.events` is made can deadlock; the deletion and the order import try again by themselves, an event request gets an error and can be sent again, the hourly job runs again an hour later. The product has no code that deletes a shop; by hand in SQL, lock `engage.events` and `engage.website_events` first.
- **Owner step:** none. No migration, no new setting.

## 2027-01-01 · No other test waits for a date in 2027 or 2028
- **Why:** the yearly test in `engageDateTrigger` stopped working when 2027 began (fixed in pull request 281). This looked for other tests with the same fault.
- **Done:** one found. In `engageVisitorAdmin` three visitors ended on 1 January 2027. From 31 January the clean-up that other test files run could have deleted them in the middle of the test. They now end 30 days after the run. Only this test changed.
- **Checked:** with a clean-up in the middle and the clock in July 2027 the old test loses all three visitors; the new one keeps them in November 2028. With the clock of the tests and the database in November 2028, every server (3,901), client (2,515) and SDK (454) test passed, with the yearly test fixed in the same way as in 281. Type-check clean.
- **Found, not changed here:** early in a month, `engageWebsitePopupAnalytics` and `engageWebsitePushOptIn` can fail on a fresh database, because last month's table for website events is there only if another file made it first. Pull request 280 fixes that; together with it the full server run passed today (3,902).
- **Not covered:** three client tests of push notices (two in `WebsitePush`, one in `pushTest`) use 2031 as "later" and fail once it has passed. The browser tests were not run with another date.
- **Owner step:** none. No migration, no new setting.

## 2027-01-01 · Website events of a month without a table are stored
- **Why:** the public events endpoint accepts an event of up to 400 days ago, but only the hourly job makes months, for the next two days. One event of an older month got a 500, and every other event of the request was lost with it. Our script sends the browser's clock and keeps nothing between pages, so this happens to a browser whose clock is wrong, and on a newly set up database early in a month.
- **Done:** when an event cannot be stored because its month is missing, the request is undone, the month is made, and the request runs once more. An ordinary request costs nothing extra.
- **Making a month stops everybody for a moment,** so it has a short transaction of its own. At the start of the request's transaction, as for the API events, other websites waited for as long as that request waited (seen in a test).
- **A wrong clock cannot make many:** only an event with consent, under the current policy, makes one. There are at most fourteen past months, and each is made once.
- **The endpoint now accepts 399 days, not 400,** as the API already does. At exactly 400 the database could refuse the month a moment later.
- **Checked:** six new tests, in a database of their own; before the change the first one got the 500. Eight requests of two websites that need the same new months at once are all stored, without a deadlock. Four rules broken on purpose, all noticed. Type-check clean.
- **Full server run** on fresh databases, in two halves side by side: 3,897 passed, five failed. Three of them write into December, which a fresh database does not have today; they fail without this change too, and pass with pull request 280. One is the run over the year 2027, repaired on main since (LW-07). One counts a limit (`engageWebsitePush71`) and failed once while the computer was very busy; it passed in both later runs. With the test files of 280, all 46 files around website events pass (604 tests).
- **Seen, not changed:** the API events (`ingest.ts`) still make their months at the start of the request's transaction, so by reading the code, a batch with an old event holds up the other batches until it is done. It needs a shop's own key, and no harm was seen.
- **Owner step:** none. No migration, no new setting.

## 2027-01-01 · Three rules in plain words, and quiet nights (LW-07)
- **Why:** the monthly limit, the quiet hours and how often somebody gets an email were set on technical cards (a currency code, "HH:MM", a window in hours). Nobody could see how much of the month was used, and a new shop's reminders could go out at 3 in the morning.
- **Done (ADR-066):** in the new look, Settings has one row for each rule. It says the rule in one line, and an admin opens it and changes it there. A member reads them.
- **Monthly limit:** how much is used and left, and how many emails an amount pays for while it is typed, the Turkish or the English way. The sentence on top says when four fifths are used and when the limit is reached, and leads straight to the field.
- **Quiet at night:** new shops start quiet from 21:00 to 09:00. Shops that exist keep what they have. While it is quiet, Campaigns says when emails go out.
- **How often:** one, two, three or five emails a week for each person. A rule set by hand before stays.
- **Found while building it:** an email that waited through the night still went to somebody who had ordered meanwhile ("your basket is waiting" after the order). The gate now looks once more, and also refuses what belongs to an automation that was stopped.
- **Also found:** a price and a limit in different currencies stopped every email, and nothing said so. It is now among the things that are missing, and saving the limit puts it right.
- **The page behind** is now called "More settings" and has only what has no row yet: sender name, records, prices, time zone, accounts. The old look keeps everything.
- **Checked:** server: in the full run on a fresh database 3,898 tests passed and 11 failed, all in two test files; both are repaired and pass (41 of 41). Ten failed because of a step this change adds to the shared test setup. The eleventh counted on 2027 being next year, so since today it would have failed on main as well; it now picks its year itself. Client: 2,575 of 2,576 in the full run; one test of the public homepage ran out of its 30 seconds on a busy computer and passes on its own. All 66 browser tests with a real server, the new ones at 320, 390, 1024 and 1440 pixels, without sideways scrolling, with the automatic accessibility check. Type-checks and release builds are clean. 20 rules broken on purpose, all noticed by a test.
- **Not verified:** a real phone, a real screen reader, a real night with live emails.
- **Not done:** an email to the admin at four fifths of the limit (LW-09). Limits for SMS and WhatsApp are still on the page behind. What waited through the night leaves all at once from 09:00 on.
- **Owner step:** none. No migration, no new setting.
- **Next:** LW-08, where answers go, and the company line under every email.

## 2026-12-31 · Fewer surprises in the pop-up editor (PX-19, C1 to C4)
- **Why:** some clicks showed nothing, Backspace could delete a whole component, and leaving asked about edits that were being saved anyway.
- **Done:** a component that does not fit goes next to the block, with a line that says so. Results open under their own pop-up. Backspace in a tick box or color box deletes nothing. Leaving saves first, and asks only when that fails.
- **Tested** in a real browser with a list of 24 pop-ups. 18 rules broken on purpose are all noticed.
- **Next:** the rest of the C items, or PX-17 and PX-18.
- **Owner step:** none. No migration.

## 2026-12-31 · Whether everything works, and stopping all emails (LW-06)
- **Why:** Settings had eleven technical cards, and nobody could tell from them whether emails go out, who had stopped them, or what to do. A DNS record that disappeared for an hour cost a shop its emails for good.
- **Done (ADR-065):** in the new look, Settings starts with one sentence, the most serious thing first: "Everything works", "You stopped all emails", "Your emails are on hold", "Nothing is connected yet". It says who stopped them, when, how many emails wait, and has the button that helps.
- **Four connections:** website, store, sending address and İYS, each with when it was last heard from. Each opens at the side with what to do. For a missing record: its type, its name, and a message to copy for a colleague.
- **Stop all emails** says what waits, what goes on, what is not sent any more and what cannot be taken back. While nothing goes out, the first page and Campaigns say so too.
- **Emails wait while a record of the address is gone** (old look too). Before, they were refused. What is older than 24 hours is not sent any more. The operator gets one alert for it, not a second one about late messages.
- **A member** can read all of this and change none of it.
- **Found while looking at the pictures:** a store that sends baskets but no orders was shown as working, although a reminder could then reach somebody who already bought. It now says so.
- **Found while reading it again:** with two things not connected the sentence was broken ("Your website is Your store is not connected yet"). Fixed, with a test.
- **Checked:** server 3,896 and client 2,515 tests passed on a fresh database; type-checks and the release builds are clean. All 61 browser tests with a real server, the new ones at 320, 390, 1024 and 1440 pixels, without sideways scrolling, with the automatic accessibility check. 14 rules broken on purpose, all noticed by a test.
- **Not verified:** a real phone, a real screen reader, a real DNS record that disappears in live mode, a real İYS account.
- **Not done:** the rules are still the old cards, one click behind Settings (LW-07 to LW-09). There is no email to the admin yet when a record disappears (LW-09).
- **Owner step:** none. No migration, no new setting.
- **Next:** LW-07, the rules: monthly limit, quiet at night, how often.

## 2026-12-31 · Groups in one sentence (LW-05)
- **Why:** a group needed a key, rules or JSON, and a new version for every change. Its number was not the number of people an email reaches, nobody could see who is in it, and it could not be renamed or removed.
- **Done (ADR-064):** in the new look, Customers, Groups. Every shop starts with four: everyone, bought in the last six months, have not bought for six months, never bought anything. Each card says how many people get emails, of how many.
- **Making one** is one sentence: "People who bought twice or more, but not in the last 3 months, and spent any amount". The number of people changes while it is written, the group names itself, and it can go straight on to the email.
- **Its number opens the people in it:** the same list, search and parts as for everybody, with an address of its own.
- **Changing and removing:** a new name, a new rule or a removal is a new version, so nothing that was sent to a group is lost. A group that an active automation goes to cannot be removed; the message says which one.
- **While no order is known** there is only "Everyone", and a sentence that says why.
- **Found by a test:** going back and choosing another group could open the new email with no group chosen, because the closing panel lent its choices to the next one. Each group now opens its own.
- **Found by measuring:** the people of a group did not appear within minutes in a new shop with 100,000 people. Now they take one to six seconds in the first minutes after such a list is loaded, and under two seconds after that. The cards take one to two seconds.
- **Checked:** server 3,872 and client 2,474 tests passed on fresh databases. Three tests of the journey engine ran out of time in the full server run on a busy computer; that file passes on its own (33 of 33), and making it independent of speed is a separate piece of work. Type-checks and the release build are clean. 27 browser tests with a real server, the new ones at 320, 390, 1024 and 1440 pixels, without sideways scrolling, with the automatic accessibility check. 16 rules broken on purpose, all noticed by a test.
- **Not verified:** a real phone, a real screen reader, orders of a real shop.
- **Not done:** the email screen behind "Write to them" is still the old one, and its number can be higher than the card, because it also counts addresses that stopped working; nobody gets an email because of it. The last check (LW-12) shows one number. A sentence knows only orders, not the city or what somebody bought.
- **Owner step:** none. No migration, no new setting.
- **Next:** LW-06, state and connections in one sentence, and stopping all emails.

## 2026-12-31 · The last two journey tests that measured real time
- **Why:** "a flood of events leaves time for the customers whose wait is over (WP-32)" and "the time limit is kept" (WP-45) gave the tick a real budget, so a slow CI runner could fail them and delay a release.
- **Done:** in both, the budget's time stands still and only the work moves it on: an event or a customer's run in the first, a customer's step in the second. The first now gives exactly 36 events and 4 customers; which of the two is faster is up to the machine, so the 36th event waits for the customers. The second gives 10 to 13 runs of 200: ten use up the time, and those already in hand are finished. Only the tests changed, nothing in the engine.
- **Checked:** 11 of 11 runs passed with sixteen busy processes beside them, with a slowed database connection, and with both; also with an engine whose customers, or whose events, are slow. With an engine that puts events first the first test fails (40 events, no customer); with one that ignores the time limit both fail (60 events; 200 runs). Every server test passed on fresh local databases together with LW-04 (3,871, run in parts), type-check clean.
- **Remaining:** in earlier attempts of the first half, tests in two other files failed now and then. `engageTablesThatGrow`, three times: a deadlock between making a month of `website_events` and another file's teardown that deletes its shops (proposed as its own task). `engageWebsitePopupStats`, once: two tests ran into their 15 seconds; the cause is not known.

## 2026-12-31 · A journey test no longer depends on the speed of the machine
- **Why:** "time that the waiting customers do not need goes back to the events (WP-32)" failed once in CI on PR 274 (11 events instead of more than 13) and held up a release. It measured real time, so a slow runner had less of the budget left for events.
- **Done:** in this test the budget's time stands still, and only an event moves it on. The whole budget is then exactly 24 events, half of it 12. Only the test changed, nothing in the engine.
- **Checked:** with eight busy processes beside it 6 of 6 runs passed; with a slowed database connection 2 of 2, where the old test failed 2 of 2 (7 and 8 events). With an engine that stops the events at half the budget it fails (12), with one that ignores the time limit too (30). Server 3,855 tests passed on a fresh local database, type-check clean.
- **Remaining:** "a flood of events leaves time for the customers whose wait is over" in the same file, and "the time limit is kept" in `engageJourneyTick`, still measure real time.

## 2026-12-31 · Everybody a shop knows, and one person in plain words (LW-04)
- **Why:** the list was a table with an ID and technical words, search knew only the address and the ID, and "why did this customer not get my email?" was answered with codes such as `no_consent`. To stop emails to one person who asked by phone, a shop had to write to us.
- **Done:** in the new look, Customers starts with how many people can get emails, and how many said yes, have not said yes, get none, or have no address. Each of these is also a filter. Search takes a part of the name, the address or the phone number, with or without Turkish letters.
- **One person** opens at the side, with an address of its own: whether they get emails and since when, what they bought, and what happened, newest first: what they got, what they did not get and why, what they agreed to. Nothing in it is guessed: every sentence comes from a record. Where the records are cut because there are too many, the story ends and says so.
- **Stop emailing them** (admins): for good, with the person who did it on record. A later file or form does not undo it (ADR-063).
- **Adding one person** needs a name and an address; phone, WhatsApp and customer number are one click away.
- **Also fixed:** somebody whose file had only an empty box could not say yes on a sign-up pop-up; they were refused as unsubscribed. And looking at a hundred products pushed a customer's orders out of their history.
- **Checked:** server 3,866 and client 2,454 tests passed on fresh databases; type-checks and the release build are clean. Browser tests with a real server at 320, 390, 1024 and 1440 pixels, without sideways scrolling, with the automatic accessibility check. 13 rules broken on purpose, all noticed by a test. With 100,000 people: the numbers in half a second, the first page at once, a search in under a second.
- **Not verified:** a real phone, a real screen reader, a shop with a million people (a search would want its own index then).
- **Not done:** the groups are still the old screen (LW-05). A stop covers email only; WhatsApp and SMS follow when these channels can send.
- **Owner step:** none. No migration, no new setting.
- **Next:** LW-05, groups.

## 2026-12-31 · A shop adds its own customers from a file (LW-03)
- **Why:** a list could be loaded only through the API or by us, with our column names, dates as `YYYY-MM-DD` and a customer number in every row. No shop has such a file.
- **Done (ADR-063):** in the new look, Customers, "Add people", "From a file". The screen reads what a store or a Turkish Excel writes, matches the columns itself, and shows before anything is added how many people are new, how many get emails, who does not and why, and which rows are left out. Only the chosen columns leave the computer. Then it adds them, and the Customers page says how far it is.
- **No customer number is needed**, neither in a list nor when adding one person by hand. The list shows names.
- **Permission:** a yes needs its date and its place; both can be said once for the whole list. Without a date a person is added and gets no email. **A yes in a file never undoes a no that the person gave.** Until now a newer file could do that, also through the API.
- **Also fixed:** after signing in, or after a session ended, the page that was asked for opens. Before, everybody landed on the first page.
- **Checked:** server 3,855 and client 2,390 tests passed on fresh databases; type-checks and the release build are clean. A browser test signs in, chooses a file as a Turkish Excel writes it, checks and adds it, at 320, 390, 1024 and 1440 pixels without sideways scrolling, with the automatic accessibility check. 18 rules broken on purpose; two had no test and got one.
- **Found by measuring:** the check of 100,000 people did not end within five minutes for a new shop. Two questions to the database compared everybody with everybody. Now the check takes 20 seconds and adding 26 on this computer, also for lists with customer numbers.
- **Not verified:** a real export of each store, a real phone, a real screen reader, two hours of use by a real shop.
- **Not done:** reading Excel files (`.xlsx`) directly; the screen says how to save one as CSV. The list of people itself is still the old one (LW-04).
- **Owner step:** none. No migration, no new setting.
- **Next:** LW-04, people and one person.

## 2026-12-31 · The frame of the new Lucy workspace, off by default (LW-02)
- **Why:** the owner approved a new design of the whole product. The page had up to eight tabs, tabs inside tabs, and words only we understand.
- **Done (ADR-062):** six places in a menu (Lucy, Campaigns, Customers, Results, Brand, Settings), a bar at the bottom on a phone, a light look, and an address for every place, so Back, reload and a copied link work. The old screens are inside, in the new colors. They get their new design one by one.
- **How to see it:** `/marketing?look=new`, in one browser only. Settings, You, "Back to the old look" ends it. Everybody else sees the old page.
- **Written down:** the plan of all 22 pieces (`lucy-workspace-plan.md`), the plan for store connections to six platforms (`store-connections-plan.md`), and the owner's decisions D-20 and D-21.
- **Checked:** every place at 320, 390, 1024 and 1440 pixels without sideways scrolling, and the automatic accessibility check on the new parts. Six rules broken on purpose; the test for the most important one (old look by default) was missing and was added.
- **Not verified:** a real phone, a real screen reader. The Company-OS pages under More were opened with a pretended Messign account only.
- **Still old inside:** the AI Email Studio is black and gold until LW-20. Some texts still say "segment" or "Open Website, then Setup".
- **Owner step:** none. No migration, no new setting.
- **Next:** LW-03, upload a customer list.

## 2026-12-31 · Only an admin creates and publishes emails in the AI Email Studio (LW-01)
- **Why:** every member of a shop could generate and revise emails (this spends the shop's AI budget) and publish them as templates, although only an admin may create a template anywhere else.
- **Done:** the server asks for an admin on these three routes. A member still opens every design and version, and the screens say who can change them instead of failing on a click.
- **Checked:** all other engage routes that change something. No other one was open. A new test walks every engage route and fails when one has no check; it noticed when the fix was taken out again.
- **Owner step:** none. No migration, no new setting.
- **Next:** LW-02, the frame of the new Lucy workspace.

## 2026-12-31 · New components, picture tools and moving backgrounds for pop-ups (PX-16)
- **Why:** a pop-up could show one picture and text. Shops want several products, customer words, and a stronger look.
- **Done (ADR-061):** picture carousel, customer rating, 18 icons, step progress and corner badge. Pictures can be cropped, zoomed, kept on what matters and tinted; the file stays as it is. A picture, and a video or GIF, can lie behind the whole pop-up.
- **Honest by design:** ratings start empty and the editor asks for real ones. AI never writes them. No live visitor count.
- **Video:** the shop hosts it (https, up to 5 MB, checked by the server). Our storage takes no video. Visitors who want less motion or save data get the picture, and everybody can stop the motion.
- **Also fixed:** in a pop-up over the page, the Tab key always jumped back to the first button.
- **Tests:** server 3,831, client 2,194 and SDK 454 passed on fresh databases; type-checks clean. A browser test builds the pop-ups by hand and opens them as a visitor on a computer and a phone. Pop-up tests pass in Chrome, Firefox and WebKit, and with the previous script. Ten rules broken on purpose were all noticed.
- **Script:** the pop-up part grows from 11.7 to 16.8 KB compressed. The part every page loads is unchanged.
- **Not verified:** a real iPhone or Safari (only its engine), a real screen reader, a real shop video.
- **Not done:** AI background removal and AI pictures. Prices are in ADR-061; the owner decides.
- **Owner step:** none. No migration, no new setting.
- **Next:** PX-17 and PX-18 wait for the owner. PX-19: C1 to C4 (above).

## 2026-12-31 · The pop-up editor no longer stops saving (PX-19, B1 to B4)
- **Why:** choosing "Open a link", or emptying the Email Permission text, stopped every later save. An address without `https://` was erased, and "Turn on notifications" was cut off.
- **Done:** an unfinished link or an emptied required text is not written into the design, and the field says so. `www.shop.com` gets its `https://`. All six button actions can be seen.
- **Also fixed:** a click on the name of a setting reset it or pressed its first choice.
- **Tested** in a real browser up to the visitor's click on the link. 13 rules broken on purpose are all noticed. A test now compares every text field of the panel with what the server accepts.
- **Next:** C1 to C4 (above). B5 (editing on a phone) only if shops ask for it.
- **Owner step:** none. No migration.

## 2026-12-30 · A changed pop-up says that its changes are not live (PX-19, A5)
- **Why:** after changing a live pop-up the app said "Saved", "Active" and "Live now", while visitors kept the old text. The only button for it was far down, and showed even when nothing had changed.
- **Done:** the editor says which version visitors see and has "Publish changes" there. The list marks the pop-up "Changes not live", and Results says it at the top. Also for scheduled and paused pop-ups.
- **Safe:** publishing from the editor saves first, so a newer version by someone else is never published unseen. Saving alone still never changes what visitors see.
- **Also fixed:** opening the editor again after going live from Results used an old copy, and the first save could fail with a false "someone else saved" warning.
- **Tested** as a visitor before and after publishing. 15 rules broken on purpose were all noticed.
- **Next:** B1 to B4 (above).
- **Owner step:** none. No migration.

## 2026-12-30 · Pop-ups built by hand no longer lose answers (PX-19, A1 to A4)
- **Why:** the app said "Live now" while a hand-built form saved nothing, two fields kept one answer, an image without a picture hid the whole pop-up, and the first content of a multi-step pop-up was never shown.
- **Done:** a new button sends the answers when nothing else does; every field has its own name; the website script leaves out a missing picture instead of the pop-up; the first "Add step" takes along what is there.
- **Pop-ups made before** are not changed. The design check names these problems in the editor and before publishing, and Results shows them for a live pop-up.
- **Tested** by building the pop-ups in a real browser and opening them as a visitor with the real script. 23 rules broken on purpose were all noticed.
- **Not covered:** see "Still possible" in `docs/quality/popup-editor-audit-px19.md`.
- **Next:** A5 (above), then B1 to B4.
- **Owner step:** none. No migration.

## 2026-12-30 · The pop-up editor, looked at properly (PX-19)
- **Done:** the editor was used by hand in a real browser, and the pop-ups were opened as a visitor. 23 problems, each one seen, are in `docs/quality/popup-editor-audit-px19.md`.
- **Not affected:** pop-ups from templates or made by AI send their forms correctly.
- **Next:** the fixes, worst first (above).

## 2026-12-30 · Pop-ups with AI: questions instead of an empty field, and one piece at a time (PX-15)
- **Why:** the result depended on how well a marketer writes a description, every change touched the whole design, and nobody looked it over before it went live.
- **Done (ADR-060):** a few questions write the description, with Turkish shopping days; free text stays. AI can rewrite only the headline, a text or the button, and the server refuses the change if anything else moved. Another picture needs no AI. Every step can be opened again. In the editor: "Rewrite with AI", a design check and the versions published before. "Surprise me" gives three ideas. Drafts can take the tone of pop-ups the shop published, without their offers.
- **Honest limits in the screens:** a cart reminder stays closed until the website reports carts. "Surprise me" makes three requests on the monthly AI budget. The design check is advice and never blocks.
- **Days:** 11.11, Black Friday and Cyber Monday added. "Çılgın Pazartesi" left out: no shop found that uses the name.
- **Also fixed:** the check for personal data could be slowed down on purpose. A crafted text of 10,200 characters, sent by a signed-in shop admin, held the server for 94 seconds for every shop. The same text now takes a few milliseconds, and the check finds the same things.
- **Browser tests:** each sign-in used three of the 100 login tries, so `main` was at 99 and any new test broke the run. The demo sign-in of the development build no longer reaches the server in the two largest files.
- **Tests:** server 3,761, client 2,134, SDK 399 and all 32 browser tests passed on fresh databases. Type-checks clean. Used in a real browser at computer and phone width.
- **Not verified:** the real AI model. A local stand-in answered, so how good the new texts are is not known yet.
- **Not done:** AI steps are not kept after saving; that needs a new table. The editor itself is still made for a computer.
- **Owner step:** none. No migration, no new setting.
- **Remaining / next:** merge after the owner's yes. PX-16 to PX-19 wait for the owner.
- **Blockers:** none.

## 2026-12-29 · A cart reminder by push (PX-10, first part)
- **Why:** a subscriber who leaves a full cart is the one a notification helps most, and the email reminder reaches only customers the shop sends us.
- **Done (ADR-059):** Website → Push has a **Cart reminder** next to the welcome push: one switch, a text, and how long to wait. The wait counts from the visitor's last visit. An order or an emptied cart cancels it, also when it already waits for the morning. Journeys has the same start, "A subscriber leaves a cart on the website", for more than one push.
- **It cannot be switched on** until the website has reported a cart and an order. The screen shows the code for both, and warns when no order came for a week.
- **Tested** on a real database and in the browser with the real website script. Twelve rules broken on purpose were all noticed.
- **Also fixed:** the pop-up settings showed a line of code for shop events that the website script ignores (`Messign('track', 'cart_add')` instead of `Messign('track', { name: 'cart_add' })`). The browser test found it.
- **Not covered:** an order in another browser does not cancel it. The text cannot name products. No real shop reports orders yet, and messign.com has no cart.
- **Owner:** migration 184 before the merge; D-19 (g), a question for the legal check.
- **Next:** back in stock and price drop need product data; PX-12 needs a shop's orders.

## 2026-12-29 · One busy shop no longer uses up another's website requests (WP-47)
- **Why:** the website limits were one number for every shop and each server process counted for itself. Also found: the per-address limits, and the general engage limit of 600 a minute per address, counted all shops together, so one shop could get another's visitors refused.
- **Done (ADR-058):** counted in Redis, so a second process does not double them. Each website has its own counts, also per address. A large shop gets its own numbers from one variable. A refused request says how long to wait, and the script waits quietly instead of asking again every few seconds.
- **Without Redis:** each process counts for itself with the same limits, as before. Nothing is refused because Redis is down.
- **Numbers:** 600 page views a minute for every website. Raised where normal traffic would be refused: site checks 200,000 a day (was 20,000), consent saves 300 a minute (60), event calls 1,200 (600); per address events 300 (60).
- **Owner step:** before a large shop goes live, set `ENGAGE_WEBSITE_SITE_PAGE_VIEWS=<installation id>=<page views a minute>` on Railway. No migration.
- **Not done:** nothing measured on Railway. The server-wide flood guard (2,000 a minute per address) still counts all shops together.
- **Remaining / next:** merged on 2026-12-30 (PR 257). Open: the owner step above, and the Redis service in CI.
- **Blockers:** none.

## 2026-12-29 · Different people are counted, and returning visitors are known (after WP-46)
- **Why:** "Unique impressions" was 0 on messign.com with 13 views. Nothing ever asked for a visitor id except turning on notifications. So unique views, "has been here before" and rules about viewed pages worked for push subscribers only.
- **Done (ADR-057, the owner's decision):** whoever accepts analytics gets an anonymous visitor id with their first event. Whoever refuses gets none. The code from Website → Setup now also reports the visit (`Messign('page')`).
- **Changed because of it:** "has been here before" means an earlier day, no longer "has an id". Other answers from the same browser are saved too; before, the second ones were lost. Up to 50,000 new visitors a day for each website (was 5,000).
- **Tested** in six browser setups with a first visit from the consent bar to the pop-up. The tests fail when each part is broken on purpose.
- **Good to know:** views from before stay without a visitor. An id ends after 180 days, and that browser then gets no new one.
- **Owner:** D-19 (f), a question for the legal check. A site that already has the setup code should take the new one.
- **Next:** WP-47.

## 2026-12-29 · A campaign starts in the background, with no limit on customers (WP-44)
- **Why:** WP-32 found that the request behind **Send now** enrolled the whole audience itself, ran the segment's query again for every 500 customers, stopped at 100,000, and that an interrupted start waited for somebody to press **Finish sending**.
- **Done:** the request only records the campaign. The journey tick reads the audience once into `engage.campaign_audience` and enrolls 500 at a time, in the shop's turn like other work. A break anywhere goes back to the last finished step and the next tick goes on. No limit. Who withdraws consent after the read is still left out. The screen shows "Adding customers… N of M" (ADR-055, `docs/runbooks/send-a-campaign.md`).
- **Changed behaviour:** the number of customers is known a few seconds after Send. A segment about orders that nobody matches is no longer refused at Send; that campaign ends as failed, "nobody had consent". A scheduled segment run keeps its 100,000 limit.
- **Measured** (`docs/quality/campaign-start-wp44.md`): Send answered in 69 ms for 150,000 customers; 150,000 messages for 150,000 different customers after 5 minutes of ticks.
- **Tests:** 150,000 customers (Send under a second, each added once), a break during the read and in the middle of a chunk, two servers at once, sending switched off after Send. Server suite 3,657 passed and 9 failed on old expectations, which were fixed and their four files run again (66 passed); client 2,091, SDK 393, type-check clean.
- **Owner step:** migration 182, **done** (the owner ran it on the hosted database on 2026-12-29).
- **Browser tests:** their server now runs the job queue, without which no campaign is enrolled.
- **Remaining / next:** no campaign was run against the hosted database, and the screen was checked by its tests, not by eye.
- **Blockers:** none.

## 2026-12-29 · Pop-up results stay fast, and old data no longer piles up (WP-46)
- **Why:** the results of a pop-up were counted from every website event since the start, so the screens became slower each month. A row for every event a shop ever sent stayed in the journeys' waiting list, although only waiting ones are needed.
- **Done (ADR-056):** results come from daily figures plus the events since the last count, so they are still exact to the second. Handled triggers go after a week. Website events go after 13 months, as planned from the start; the results of a pop-up stay.
- **Measured** (`docs/quality/tables-that-grow-wp46.md`): results 262 ms before, 4 to 29 ms now; over time 445 ms before, 2 to 17 now. Same figures as before in every comparison.
- **Left out:** daily order totals. Measured: they would save nothing, and WP-44 removes the real cost.
- **Owner step:** migration 183, **before** the merge. The old server runs unchanged with it.
- **Not done:** customer events are still kept for good, because segments use the whole order history. Nothing measured on Railway.
- **Next:** WP-47.

## 2026-12-29 · One large request can no longer use more than a gigabyte of memory (WP-31f)
- **Why:** a journey, segment or pop-up design was checked for its limits only after zod had read all of it. Measured: a request under 1 MB from a signed-in shop user took up to 1.15 GB, and a very deep one answered 500.
- **Done:** depth and size are checked first. A too deep condition or design gets one message and costs no memory. Pop-up designs had the same fault and are fixed too. Within the limits, messages and accepted values are the same (compared on about 117,000 generated inputs). Section 8 of `docs/quality/wp-31-dependency-remediation.md`.
- **Also found:** a journey could reach 1.15 GB without any condition being too deep (hundreds of wrong conditions). Now 62 MB.
- **Left:** one condition filled to every limit with wrong values still takes about 190 MB. Ingestion `attributes` nested very deeply overflow the stack instead of being refused.
- **Next:** merge after the owner's yes.
- No migration, no new setting.

## 2026-12-29 · A choice that was allowed can be refused again (PX-14)
- **Found on the iPhone:** after a yes to Analytics, unticking it and saving said "Preferences saved.", but the choice stayed "granted", in the browser and on the server. The same for Website marketing and Personalization. Only withdrawing Essential, which removes everything, worked. The fault is as old as the privacy window.
- **Cause:** the server takes `denied` only for a choice that was never allowed; a no after a yes must be `withdrawn`. The SDK always sent `denied`, the server refused the whole save (`invalid_transition`), and the window only looked at Essential before it said "saved".
- **Done:** (1) the SDK sends a no after a yes as a withdrawal, also for `Messign('consent', { action: 'set' })` in a shop's own code. (2) The bar and the window say "saved" only when the browser has exactly what was asked; otherwise "This could not be saved yet. You can try again."
- **Why no test saw it:** the played server in the SDK and browser tests accepted everything. The browser test shop now uses the server's own rule (`consentTransition`).
- **Cannot be repaired afterwards:** a no that was refused before this fix was not stored anywhere, so those visitors still count as "granted" until they save again.
- **Seen on the iPhone, 2026-12-29, on messign.com:** Analytics unticked and saved; opened again, it is off and says "currently withdrawn". The two others stayed allowed.
- No migration, no new setting. The server is unchanged.

## 2026-12-29 · The privacy window closes after saving, and works with the keyboard (PX-14)
- **Why:** seen on the iPhone. After "Save preferences" the window said "Preferences saved." but stayed open, with "Close without saving" and "(currently unset)" still in it.
- **Done:** (1) After a save that worked, the window shows "Preferences saved." for 1.5 seconds and closes by itself, as the bar does. When the save fails, or Essential is not ticked and nothing is saved, it stays open as before. (2) A visitor who closed the window with Escape while it was still saving is no longer asked again by the bar.
- **Found and fixed:** with a keyboard, Tab never left the × of this window, so nobody could tick a choice or save without a mouse or a finger. Now Tab goes through everything in the window, in both directions, and stays inside. After closing, the keyboard is on the privacy button again.
- **Tests:** two new checks, in the engines of Chrome, Firefox and Safari; the first also at phone sizes (`npm run test:browsers`).
- **Also fixed, a test only:** `engageJourneyAnalytics` wrote orders up to three days in the future and failed in the last days of every month ("no partition of relation events"). Production is not affected: the partition job makes the next month's partition two days ahead.
- **Seen on the iPhone, 2026-12-29:** "Preferences saved.", then the window closed by itself. The same check found the fault in the entry above.
- No migration, no new setting.

## 2026-12-29 · The new public pages can be found in search
- **Done:** the product pages, Lucy Studio, the Experience Center and the Solutions pages (26 pages, English and Turkish) no longer ask search engines to skip them. Each has a description (its own opening sentence), a main address and its other-language address, and is in the sitemap (28 → 80 entries). The address without a language names the English page.
- **Tests:** a new check opens every listed page (`growthPagesInSearch`). Checked on a local production build in a browser.
- **Not done:** a native reader has not checked the Turkish. Search engines read these tags only after running the page's scripts.
- **Owner step:** after the deploy, submit the sitemap in Google Search Console.

## 2026-12-29 · The wait after "Allow" (PX-14)
- **Measured:** on the slow try the server saved the subscription 8.6 seconds after it created the visitor; an hour before, 1.6 seconds. Our server's own answers take about 0.35 seconds each. So the long part was on the phone's side: starting the worker, Apple's push service, or the connection. Which of the three is not known, and it is not ours to shorten.
- **Done:** (1) after the yes, the button says "Turning on…" ("Açılıyor…") until it is done. (2) The steps that do not need each other now run at the same time: 1.85 → 1.48 seconds for our own part, with a played push service and 0.35 seconds per answer. (3) The subscription also reaches the server when the visitor leaves at that moment. Before, only the browser could know of it, and no pop-up offered notifications again.
- **Seen on the iPhone, 2026-12-29 (version with PR 244, over Wi-Fi):** "Turning on…" was there at the first look after "Allow" and stayed until "Notifications are on.", about 8 to 11 seconds (estimated from screenshots). So the visitor now sees that something happens, but on this iPhone the wait itself is still long.
- **Left as it is:** when the server refuses to save a subscription, the visitor reads "try again". If they do not, the browser keeps a subscription that the server does not know, and later pop-ups do not offer it.
- No migration, no new setting.

## 2026-12-29 · Two small faults in pop-ups, seen on the iPhone (PX-14)
- **Done:** (1) Once notifications are on, the pop-up no longer offers "Maybe later". In a design without a × that button becomes "Close". (2) The × of the privacy choices is inside its window, large enough for a finger, and stays in sight while scrolling. Before, it was in the corner of the screen. The window also no longer reaches under Safari's bars.
- **Tests:** a new check in the engines of Chrome, Firefox and Safari, also at phone sizes (`npm run test:browsers`).
- **Seen on the iPhone, 2026-12-29:** both. After "Allow", "Notifications are on." took between 10 and 25 seconds; an hour before it took less than 6. See the entry above. A test notification arrived, and a tap opened the right page (owner).
- No migration, no new setting.

## 2026-12-28 · The last accepted security warning is fixed: zod 4 (WP-31a)
- **Why:** it ended on 2027-01-04, and from that day every pull request would fail its security check. It was real: one 1 MB request could cost about 280 MB of server memory.
- **Done:** zod 4 in server and client. API clients and the screens see the same error messages, defaults and accepted values as before. This was checked with 91 tests and with about 112,000 generated inputs run on both versions. The few differences are listed in section 7 of `docs/quality/wp-31-dependency-remediation.md`.
- **Found:** a deeply nested journey or segment condition can still use a lot of memory (423 MB for a 310 KB request; worse before this change). It needs its own fix: WP-31f, proposed.
- **Owner steps:** merge this pull request before 2027-01-04 (PR 237 is already merged). After the merge, check that the server was redeployed.
- **Not done:** the forms of the old CRM and employee screens were not clicked through in a browser.
- No migration, no new setting.

## 2026-12-28 · What a real iPhone showed (PX-14)
- **Seen on the owner's iPhone:** Messign on the home screen gets notifications, with the app open and swiped away, and a press opens the right page. Three things were wrong.
- **Done:** (1) The first press on "Turn on notifications" now brings iOS's question; before, a new visitor had to press twice (ADR-054). (2) The steps for "Add to Home Screen" name the buttons of iOS 26 and iOS 27. (3) messign.com has a phone icon, the short name "Messign" and a web app manifest, so notifications can also work there from iOS 16.4.
- **Seen again on the iPhone, 2026-12-29:** one press, iOS asks with the name "Messign", and notifications are on. The new icon shows the logo.
- **Not done:** Safari on a Mac, iPad, Android and Windows are still not checked.
- No migration, no new setting.

## 2026-12-28 · 15 of 16 accepted security warnings fixed before they expire (WP-31c, WP-31d)
- **Why:** all 16 entries in `audit-accepted.json` ended on 2027-01-04. From that day every pull request would fail its security check.
- **Done:** puppeteer 26, sharp 0.35, adm-zip 0.6, react-router 7, a newer `ws`, and `image-size` 2 forced under `pptxgenjs`. PDFs, pictures and a slide deck were compared before and after: no visible difference. Details in section 6 of `docs/quality/wp-31-dependency-remediation.md`.
- **Left:** zod (WP-31a). It is real: one 1 MB request from a signed-in user or an API key can cost about 280 MB of memory. It needs its own session.
- **Owner steps:** migrate zod before 2027-01-04, or approve a new date (2027-01-31 proposed). Check that the Railway build uses Node 22.12 or newer (`engines` now says so). After the merge, check that the server was redeployed. Have a look at one PDF of each kind.
- **Not done:** PDFs not tried on the Linux server.
- No migration, no new setting.

## 2026-12-27 · Notifications work next to a shop's own service worker, and a dated device list (PX-14)
- **Why:** the documents called browsers supported that nobody had tried.
- **Found:** on a shop with a service worker of its own (an app, another push tool), Messign and the shop pushed each other out. The push service took our notification, and no visitor saw it.
- **Done (ADR-053):** Messign's notification file has its own place, so both work. A subscriber who was lost this way is moved on the next visit. Tried with real notifications in Chrome 159 and Firefox 146 on a Mac: `npm run push:real`. All 30 ready-made pop-ups, a form and the consent bar pass in the engines of Chrome, Firefox and Safari, and at Android and iPhone sizes: `npm run test:browsers`. `docs/quality/device-list.md` says what was seen, where and when.
- **Owner step:** the five-minute steps in that list on Safari, an iPhone, an Android phone and Windows.
- **Not done:** those devices. The two commands are not part of CI: one needs the network, the other two more browsers.
- No migration, no new setting.

## 2026-12-27 · The journey report names no result by chance (WP-21, after PX-13)
- **Why:** the report said "The journey helped" for 3 orders of 10 against 0 of 10, which chance alone brings one time in five.
- **Done (ADR-051, ADR-014):** "helped" and "did worse" now come from the exact test, and only when chance would bring such a difference less than 1 time in 100. Otherwise the report says "Not enough data yet". The 95% interval stays, as information. The results of a campaign with a held-back share use the same report.
- **Good to know:** a report that named a result before can now say "Not enough data yet". The figures are the same, only the bar is higher.
- **Open:** the pilot's success threshold in `90-day-roadmap.md` still says "95% interval excludes 0". That was agreed as a goal, so it was not changed here.
- No migration, no new setting.

## 2026-12-27 · Two texts in one push, and no winner by chance (PX-13)
- **Why:** nobody could find out which text works better, and the pop-up test showed percentages without saying whether they mean anything.
- **Done (ADR-051):** a push can carry a second text. Part of the audience gets one or the other by lot, and some hours later the rest gets the better one. If the figures do not show a better one, the screen says "not enough data" and the rest gets both. Before sending, the composer says how big a difference a test of that size can show. "Write with AI" can fill both texts. Pop-up results now say whether a variant is clearly better, also before a winner is declared.
- **Found:** the journey report's check (WP-21) calls 3 of 10 against 0 of 10 a difference. PX-13 uses an exact test; the report still has the old one.
- **Owner step:** migration 180 before the merge.
- **Not done:** not tried with a real push service or a real audience.
- Next: PX-14 (real phones and browsers). PX-10 and PX-12 wait for a shop that sends cart and order events.

## 2026-12-27 · A pop-up sign-up gets a code by email, and a reminder (PX-11, WP-43)
- **Why:** a pop-up collected addresses the shop could not email, without saying so, and showed the same code to everybody.
- **Done (ADR-050):** a new form box asks for permission to send marketing emails; the words, the pop-up version and the time are kept. Each sign-up says whether it can be emailed, or why not. The shop puts in its own single-use codes, and each customer gets one. One button on the pop-up's results prepares the emails and the journey as drafts: the code, then a reminder some days before it ends; an order stops it. Journeys have a new start, "Someone sends the form of a pop-up", and two new steps.
- **Owner step:** migration 179 before the merge, after 178.
- **Open:** the legal check of the box and the conditional code (D-19). Published pop-ups need the new box added before they give permission. Messign does not report new permissions to İYS.
- **Not done:** no email was sent through a real provider; no shop has checked a code.
- Next: PX-13 or PX-14 (PX-10 and PX-12 wait for a shop that sends cart and order events).

## 2026-12-27 · One shop's campaign no longer holds up another shop's cart reminders (WP-45)
- **Why:** the journey tick handled one customer after another. A campaign to a whole large shop kept it busy for about an hour, and new carts of every other shop waited for their turn.
- **Done (ADR-052):** the tick works on 4 customers at once, and shops take turns. Inside a shop, a cart reminder goes before a campaign, also when the campaign is already running. New events come in while the tick works, instead of waiting for the next one. When the server shuts down, the tick finishes what it has begun and starts nothing new.
- **Measured** (`docs/quality/journey-tick-wp45.md`): a campaign to 82,669 customers is through in 13 minutes with the database about 1.7 ms away (was 66, calculated), and in 3 with the database beside it. Another shop's new cart is picked up after about half a second (was over half a minute). Nobody got the campaign twice.
- **Owner step:** migration 181 (one index, one function), before or after the deploy: the old and the new server both run with and without it. The engage role now uses up to 16 connections per server (was 10), so up to 32 during a deploy; the hosted database must allow that.
- **Not done:** nothing measured on Railway, and two servers under load only tested, not measured. Sending is now what decides when a large campaign is finished: about 1 hour 45 minutes at 14 a second.
- Next: WP-44, or PX-13 / PX-14.

## 2026-12-27 · Every new subscriber can get a welcome push (PX-09)
- **Why:** someone who turned notifications on heard nothing until the next campaign, and a journey could not push.
- **Done (ADR-049):** a card on the Push screen switches on a welcome push, with a Turkish or English text to start from. In Journeys there is a new start, "Someone subscribes to notifications", and a step "Send a push", so it can become several pushes with days between them. Quiet hours, the weekly limit, consent and the send switches count as for a campaign. The journey shows how far each push came.
- **Different from the roadmap:** a push step works only in a journey that starts with a subscription, not next to email and WhatsApp in a customer's journey. Which browser is a customer's is known only from an address someone typed in a form, so a stranger could get notifications about that customer.
- **Owner step:** migration 178 before the merge.
- **Not done:** not tried with a real push service; subscribers from before it is switched on get no welcome.
- Next: PX-11 (PX-10 waits for a shop that sends cart and order events).

## 2026-12-27 · The İYS test that failed now and then (WP-31e, fifth cause)
- **Why:** "an imported opt-out that was already older than the limit ... is history" failed once in a full run: the opt-out stayed pending.
- **Cause, a mistake in the test and not in the product:** the test's clock is cut to whole milliseconds, the database stamps the opt-out in microseconds. When both fell in the same millisecond, the opt-out looked not due yet and the push left it for the next run. Repeating the same steps 1,500 times missed 604; with the corrected clock 0 of 3,000.
- **Fixed:** the clock of this test file is rounded up, never down. This covers every test in the file that reports opt-outs.
- **On the live site:** an opt-out recorded in the very same millisecond as a run waits for the next run, ten minutes later. The limit is three business days, so nothing was changed there.
- **Checked:** the file 12 times beside 45 other engage files, without a failure. In the full server suite it passed, but the push test for "too fast" failed; pull request 226 has fixed that since. The other causes are fixed in pull request 229.
- No migration, no new setting.

## 2026-12-26 · How a shop with 100,000 customers behaves, and what breaks first (WP-32)
- **Why:** the likely first shop is large, and nothing had been tried at that size.
- **Done:** two scripts fill and measure a throwaway local database (`npm run engage:load-fill`, `engage:load-bench`): 100,000 customers, a million events, 50,000 of them in a journey, two small shops beside it. Report: `docs/quality/performance-baseline-wp32.md`.
- **Fixed on the way:** starting a campaign to 83,000 customers takes 8 seconds (was 78). The customer list opens in 5 ms (was 275). 500 events are stored in one statement. One website carries about twice as many page views. A product view no longer wakes every journey its customer is in.
- **What breaks first:** the journey tick. A campaign to a whole large shop keeps it busy for about an hour (calculated), and other shops' cart reminders wait behind it. Proposed as WP-45, before the first large shop. WP-44, 46 and 47 are smaller.
- **Correct:** in everything that was run, nobody was written to twice and nobody without consent was.
- **Owner steps:** migration 176 (two indexes; before or after the deploy, both servers run with and without it). Before a large shop goes live: the website limits from the report, checked against the shop's analytics.
- **Not done:** nothing measured on Railway or with a real provider.

## 2026-12-26 · Where visitors stop on the way to notifications, and subscriptions that stay alive (PX-08)
- **Why:** the Push screen said nothing about those who did not subscribe, two pop-ups could ask the same visitor, an iPhone got no offer, and a subscription that the browser replaced was lost.
- **Done (ADR-048):** a new card on the Push screen shows who saw the offer, pressed the button and subscribed, and where the others stopped, per pop-up. After closing an offer a visitor is left alone by every pop-up for 14 days (can be changed). On an iPhone or iPad the pop-up shows the steps for the Home Screen, only where they help. A replaced or ended subscription renews itself, in the background or at the next visit.
- **Owner step:** migration 177 before the merge. Shops with their own copy of `messign-push-sw.js` should replace it; an older one keeps working.
- **Not done:** not tried on a real iPhone, and no real browser has replaced its subscription in a test (PX-14). Refusals from before today were not reported, so those browsers show as "nothing more was reported".
- **Found, not fixed:** a campaign that already waits for the end of the quiet hours keeps waiting when quiet hours are switched off.
- Next: PX-09.

## 2026-12-27 · Server tests that failed now and then (WP-31e)
- **Why:** server tests failed now and then without a mistake in the change being tested, so a red run said little.
- **Causes and fixes:**
  1. The events rollup test also handled shops of other test files, which were being deleted at that moment. It now handles only its own (`onlyOrganizations`). The rollup also logs why a shop failed: the database's code and the rule's name, no data.
  2. Migration 111 changes a role, and roles belong to the whole Postgres server. Two test files doing that at once failed. They now take turns (`helpers/roleLock.ts`). No migration file was changed.
  3. The push "too fast" test, and emptied push tables that Postgres planned badly for: fixed in PR 226, together with a push campaign that slowed down up to half a second too late.
- **Checked:** the three test files six times beside 40 others without a failure; the full server suite on fresh databases.
- No migration, no new setting.

## 2026-12-26 · Push campaigns reach a big audience in minutes (after PX-07)
- **Why:** push went out at 50 per shop per minute, one at a time. 1,240 subscribers took 25 minutes, and of an audience above about 72,000 the rest was dropped as a day late.
- **Done (ADR-047):** the server now sends for 50 of every 60 seconds, up to 100 at a time, and shares its time between the shops. Consent, quiet hours and the weekly limit are still decided right before each send.
- **Measured (local, stand-in for the push service):** 100,000 subscribers all got theirs in 157 seconds of sending, so a little over 3 minutes in real time. None was dropped, none went out twice. The old job sent 50 in a run. Numbers: `docs/quality/push-pace.md`.
- **Found and fixed:** a server that stopped in the middle of a campaign made up to 50 people get it twice. Now nobody gets it twice; after a crash up to 100 may get nothing, and the campaign counts them under "Not sent".
- **Changed:** after pausing, cancelling or switching off, up to 100 notifications that are already on their way still leave (before: up to 50 after a pause, 1 after a switch).
- **Owner step:** migration 175 before the merge, after 174. The live server runs unchanged on it.
- **Not done:** not tried on Railway or with real push services.

## 2026-12-26 · Push leaves people in peace: quiet hours and a weekly limit (PX-07)
- **Why:** a campaign went out at any hour, and nothing stopped ten in a week. People then block notifications for good.
- **Done (ADR-046):** nothing arrives from 22:00 to 09:00 on the visitor's own clock, and one subscriber gets at most three campaigns in seven days. Both can be changed per website on the Push screen. Before sending, the screen says how many are left out and how many get it in the morning; the campaign shows both afterwards. A scheduled campaign can go out at the same hour on each visitor's own clock.
- **Found and fixed, in a pull request of its own:** when several visitors arrived at the same moment and one turned notifications on, requests ended with a 500. Eight at once: most failed. Now none.
- **Owner step:** migration 174 before the merge.
- **Found, not fixed:** push goes out at 50 per shop per minute, and what is a day late is dropped. An audience above about 72,000 would not be reached in full.
- **Not done:** subscribers from before today have no time zone of their own; for them the shop's counts.

## 2026-12-26 · A push composer instead of a form (PX-06)
- **Why:** the form asked for picture addresses and an "action id", sent to everyone without a question, and could not keep an unfinished text.
- **Done (ADR-045):** write with AI (three texts to choose from), icon and picture from the library, up to two buttons with a label and a page of their own, previews for Mac, Windows, Android and iPhone that leave out what the device leaves out, drafts, and "Send to 1,240 subscribers now?" before anything goes.
- **Worker file:** a button opens its own page only with the current `messign-push-sw.js`. An older one opens the page of the notification.
- **Also:** the countdown in the pop-up editor says "5 gün" for a Turkish pop-up, and the settings line of a pop-up says "not again for 3 days" instead of "4320 minutes apart".
- **Not done:** the AI texts are not tried with the real model yet, and the notification itself is not tried on real devices with the new buttons.
- No migration, no new setting. Next: PX-07 (quiet hours and a weekly limit; needs a decision and a migration).

## 2026-12-26 · Sending is faster and shared fairly between shops (WP-42)
- **Why:** all shops together sent at most 200 messages a minute, so 100,000 took over 8 hours and one shop's campaign delayed another shop's cart reminder.
- **Done (ADR-044):** the server now sends for 50 of every 60 seconds and shares its time between the shops. Transactional messages go first, then journeys, then campaigns. Each account has its own speed limit. Numbers: `docs/quality/sending-pace-wp42.md`.
- **Measured:** a cart reminder behind 2,000 campaign messages leaves after 0.03 seconds instead of about 10 minutes. At SES's 14 a second, 100,000 messages need about 2.5 hours (calculated).
- **Found and fixed:** a shop with sending off and 200 or more waiting messages stopped sending for every other shop. A message could go out twice when writing down its result failed.
- **Changed:** when a kill switch is pressed, up to 6 messages already being handed over still leave (before: 1).
- **Owner steps:** migration 173 before the merge; the live server runs unchanged on it. Then `max_per_second` on every real SES account: without it, it sends 1 a second.
- **Not done:** no test on Railway or with a real provider; WP-32 (performance baseline) is still to do.

## 2026-12-26 · Templates you can see, in Turkish and English (PX-05)
- **Why:** the gallery was a list of texts. The templates behind it were plain, English only, opened for everyone on every page, and their buttons led to example.com.
- **Done (ADR-043):** every card draws the real pop-up in the shop's own look, on a computer or a phone. All 20 are redrawn, and 10 are new for shopping days in Türkiye, the next one first. Each brings a moment, an audience and limits that fit its goal, in words on the card, and says what is only an example.
- **Fixed on shop sites:** an embedded form in the place the shop made for it stayed empty, since the first version. "Step 1 of 2" is now "Adım 1 / 2" on Turkish pages. A full-screen pop-up has a readable column instead of fields as wide as the screen. A small corner box is at least 300 pixels wide, so its title stays clear of the close cross.
- **Checked:** all 30 in both languages at three screen widths in a real browser: nothing cut off, nothing under the close cross.
- **Not done:** photographs in templates (needs a licence decision).
- No migration, no new setting. Next: PX-06 (push composer).

## 2026-12-26 · API keys for a shop without hand-made HTTP (WP-41)
- **Why:** a shop needs a key to send cart and order events. Making one was the only step of the onboarding kit that needed a hand-made HTTP call.
- **Done:** `npm run engage:api-key -- create|list|revoke --org <uuid>`, from the operator's terminal. A new key is shown once; the list never shows a key; a revoked key is refused from its next request on. The audit log names the script. The HTTP call still works and uses the same code.
- **Kit:** `shop-events.md` section 1 and checklist step 9c use the script, and say how to change a key.
- **Not done, on purpose:** a Settings screen. A shop's admin still asks the operator for a key.
- No migration, no new setting.

## 2026-12-26 · The editor shows the pop-up as visitors see it
- **Why:** after "Use this design" the editor cut the pop-up off at the right, showed 00:00:00 for the countdown, put form fields on one line and the close cross at the bottom. Only the preview was right.
- **Done:** the editor's canvas uses the website's own style sheet for pop-ups, so the two cannot drift apart. The page is drawn smaller when the window is narrow, so nothing is cut off. A selected part has a blue frame. Settings for phone and tablet show in those views; a part hidden there stays faintly visible.
- **Checked:** a browser test compares every part of a pop-up with all components, in five formats, on computer and phone, between the editor and the preview: the same place and size within 1.5 pixels.
- **Also:** the phone in the preview was 2 pixels too narrow. The close cross of an embedded form now stays in the form on shop sites.
- **PX-04 tried live with the real AI:** three different designs in under three seconds, and three changes in words did what they asked for.
- No migration, no new setting.

## 2026-12-26 · AI makes three pop-ups to choose from, and changes them in words (PX-04)
- **Why:** "Write with AI" gave one design, take it or start again. Without an offer in the description it was plain text on one colour.
- **Done (ADR-042):** one description gives three different designs next to each other, for computer and phone. A person picks one and says what to change ("make it darker", "add a countdown until 31 December"), can undo each change, and only "Use this design" saves it as a draft.
- **Designs:** a new layout where the main colour fills the pop-up; without an offer the title stands on the coloured part; a running countdown in the language of the page.
- **Also fixed on shop sites:** in the small corner box the close cross lay on top of the title.
- **Not done:** pictures made by AI, which wait for the owner's budget decision.
- No migration, no new setting. Next: PX-05 (templates).

## 2026-12-25 · Business-start dry run: is the kit enough? (WP-34)
- **Why:** before a real shop starts, somebody who has never seen the code must be able to set one up with the kit alone.
- **Done:** a new synthetic shop was set up from zero on a local database, up to a campaign, an unsubscribe, a consent bar in two languages and a pop-up. Nothing was sent to anyone. Times, evidence for pilot gates 4 to 8 and what is left: `docs/quality/business-start-dry-run-wp34.md`.
- **The kit was not enough; now it is, for email.** New parts for shop events and for the website; order of steps, variables and limits corrected.
- **Fixed, found on the way:** "Turn sending on" could never be pressed, so no shop could start; the cart simulator failed every message; the import did not count skipped consents.
- **Good to know:** all shops together send at most 200 messages a minute, and a pop-up sign-up gives no permission to send email.
- **Proposed:** WP-41 (API keys without hand-made HTTP), WP-42 (sending pace), WP-43 (from sign-up to email permission).
- **Also:** WP-31b (xlsx to ExcelJS) was already done; the backlog says so now.
- **Owner steps:** time the kill switch on Railway; a real domain and email account; the push checklist on real devices.
- No migration, no new setting.

## 2026-12-25 · New pop-ups start in the shop's own look (PX-03)
- **Why:** every new pop-up started plain, and "Write with AI" had to be told the brand each time.
- **Done (ADR-041):** Website → Setup has "Your look". It reads the home page and proposes colours, font, corners, logo and icon; a person checks and saves them. Blank pop-ups, templates and "Write with AI" start with it, new push campaigns with the icon. A brief that describes another look still wins. Pop-ups that exist do not change.
- **Found and fixed:** proving a domain with the file could not work on Node 20 or newer, for any website. The DNS way was not affected. Nobody had reported it.
- **Owner step, before the merge:** migration 172. It adds one empty column; the live server runs unchanged on it.
- **Tried on real home pages:** Kitapyurdu, D&R, Idefix, Trendyol, Madame Coco, Penti and messign.com gave usable colours. Lilyana's page gave none, and logos are often missing: both can be filled in by hand.
- **Not done:** templates only take the colours, font and corners; their layouts are PX-05. The AI's choices with a saved look are not tried with the real model yet.

## 2026-12-25 · Push says what reached the browser, and helps when nobody saw it (PX-02)
- **Why:** "Accepted 100%" read as "seen" while the Mac hid the notification.
- **Done (ADR-040):** the notification file reports "received" and "closed". A campaign shows Sent, Reached the browser, Clicked, Closed without a click. After a test the screen follows the browser, asks "Did you see it?", and explains what to switch on for Mac, Windows, Android and iPhone.
- **Not claimed:** that a person saw it. No browser can report that.
- **Owner step, before the merge:** migration 171. It adds two small tables; the live server runs unchanged on it.
- **Shops** that host the notification file must replace it to get the new figures. messign.com gets it with the deploy.
- **Checked:** the notification file in real Chromium: silent without permission and with an older server, one report with the new one. Not on Safari, Firefox or real phones (PX-14).

## 2026-12-25 · Plan for pop-ups and push, and AI pop-ups that look designed (PX-01)
- **Plan:** `popup-push-journey-roadmap.md`, 14 packages from making a pop-up to measuring an order.
- **"The push is not received":** it was. Google accepted it and Chrome on the Mac held it as shown; the Mac most likely hides Chrome's notifications. Our screen gives no hint of that: PX-02.
- **Done, PX-01 (ADR-039):** pop-ups can have a coloured side or band, a picture, gradients, four fonts, text sizes and full-width buttons, all changeable in the editor. "Write with AI" chooses a layout, a large offer line, a font and colours, and takes a picture from the library. Text that could not be read is corrected.
- **Also changes published pop-ups:** announcement bars use one line where there is room, and a window has no blue focus line around it.
- **Checked:** ten sample designs in a real browser at computer and phone size. Then on messign.com with the real AI model: two descriptions gave two different designs, readable on computer and phone.
- No migration, no new setting. Next: PX-02 (needs a migration).

## 2026-12-25 · Request limits count each visitor, and the consent bar tries again
- **Why:** on messign.com the consent bar and the pop-ups went missing after about twenty quick page views. All visitors shared the same few counters, because the server counted Railway's address instead of theirs. Sign-in tries were shared the same way.
- **Done:** every limit per address uses the visitor's own address (ADR-038). The reads each page view makes have more room. The bar asks again after a refusal instead of staying away for that page.
- **Check after the deploy:** one computer uses one counter, and a made-up `X-Real-IP` does not change it.
- **Before a large shop goes live:** set the limits per website from measured traffic, the daily resolve limit too.
- No migration, no new setting.

## 2026-12-25 · Pop-ups keep working right after a site update (WP 8P)
- **Why:** after a deploy that changed the pop-up code, a visitor who had been on the site in the last five minutes saw no pop-ups: the browser still had the old Messign file, which asked for a pop-up file that was gone. Every shop with Messign was affected.
- **Done:** browsers keep the pop-up file as they keep the main one, and the site code falls back to the current pop-up file under a fixed name (ADR-028, point 7).
- **Good to know:** the deploy that brings this fix can still have the gap once, because the files browsers hold now do not know the fallback.
- No server change, no migration, no new setting.

## 2026-12-25 · AI chooses the look of a pop-up too (WP 8O)
- **Why:** "Write with AI" ignored "Porsche design": every draft was the same white window with a black button.
- **Done:** the AI picks colours and corners when the description mentions a look, a style or a brand (ADR-037). Text that could not be read becomes black or white. Without such a wish the pop-up stays plain.
- **By hand too:** a button has a colour, text colour and corner radius in the editor. A background on the root component now fills the whole pop-up instead of a box inside a white frame.
- **Tried on messign.com with the real model:** "Porsche design" gave a black pop-up with white text, a red button and square corners.
- No migration, no new setting.

## 2026-12-25 · Consent bar in the visitor's language
- **Why:** on the English pages of messign.com the consent bar showed only Turkish text, and it stayed Turkish when a visitor changed the language from the menu.
- **Done:** a consent policy can hold a Turkish and an English text, published as one version (ADR-036). The bar shows the one in its language and follows the language menu. It cuts at 300 characters instead of 240, so neither messign.com text is cut.
- **Owner step, after the deploy:** on the Messign website, publish the policy again with one text per language. Until then the bar shows the old text. Every visitor is asked to choose again, notification subscribers too. No migration and no server change.

## 2026-12-25 · messign.com live; the pop-up faults found on the way (WP 8N)
- **Live:** messign.com runs Messign: consent bar, a Turkish and an English push opt-in pop-up, and a real push received in Chrome. Set up by hand in the app; nothing in the repo.
- **Fixed, all found by using it:**
  - "Write with AI" failed whenever the model chose "after some time" (`trigger.afterSeconds is required`). The moments the AI can choose are now checked by the compiler against what a campaign accepts, and each one has a test.
  - "Preview on site" never worked: the tab stayed blank (`noopener` makes `window.open` return null), and the site code ignored the link since A/B variants added a part to its token. A test now holds the server's token against the site code's check.
  - Text typed in the editor was lost when a layer or the canvas was clicked straight after: Chrome leaves the focus in the field when something draggable is pressed.
  - The editor's canvas showed white text on white in the dark theme, and dark buttons on a dark bar.
  - The editor's preview was taller than the window, so a pop-up at the bottom was out of sight. It could also open empty: the pop-up was put into the frame before the frame's page had loaded.
  - Two buttons next to each other touched, on the website too.
- No migration, no new setting.

## 2026-12-25 · Public site · Sprint 09, Solutions (first slice)
- **Done:** a Solutions overview, three industry pages (e-commerce, fashion, beauty) and two goal pages (cart recovery, retention), in English and Turkish, noindex. One switch changes brand, picture, messages and automations together. The Experience Center has a fourth sample, a fictional knitwear brand.
- **No server change and no migration.** Notes, claims and evidence: `docs/public-site/review/sprint-09/README.md`.
- **Remaining:** retail, electronics, home, travel; acquisition, conversion, loyalty, social growth. They need pictures first (listed in the notes).
- **Needs a person:** native read of the Turkish text; screen reader, real phone and Safari.

## 2026-12-25 · Pop-ups and push, ready to run on messign.com (WP 8M)
- **Why:** no shop could collect push subscribers without programming: the "Push opt-in prompt" template had no button that did anything, and no screen said what push needs.
- **Done:** a pop-up button "Turn on notifications" (ADR-035), a real button in that template, and the push steps with the file to download in Website → Setup. messign.com can run Messign on its own public pages: it loads once the Vercel build has `VITE_MESSIGN_SITE_KEY`, and never in the signed-in app.
- **Walked with real Chrome and a real push** on a local server: add the website, publish the consent policy, go live, accept in the bar, subscribe from the pop-up; the test notification and the campaign both arrived. The domain proof was set in the database; clicking the notification, Safari, Firefox and phones are not tried.
- **Fixed, found on the walk:** the consent bar stayed open over the page after "Accept all"; its round button covered pop-ups in the bottom left corner; a push campaign said "Scheduled" for ever, now "Completed" when nothing is left to send.
- **Owner steps:** four server variables and one Vercel variable (`server/.env.example`, `docs/engagement-platform/SDK.md`), the domain proof and the consent text. No migration.

## 2026-12-24 · Deleting and downloading one customer's data (WP-35)
- **Done:** on a customer's page, an admin can download everything stored about them as one file, or delete it. Deleting takes typing the customer ID (ADR-034, migration 170).
- **After a deletion:** no engage table holds anything that says who it was. A test searches every table for the person's addresses, name, IP address, page views and form answers. Consent and message records stay without the person.
- **Never messaged again:** the address stays blocked if it comes back by import, API or form. The customer ID is refused, so the shop's next export does not bring the person back.
- **Good to know:** events leave with the person, so past order and conversion figures go down a little. Backups keep deleted data until they expire; after a restore, newer deletions must be repeated (runbook).
- **For the owner and a lawyer [LC]:** which consent evidence may stay; whether a person who returns should get order messages again (today: no, and it cannot be lifted).
- **Owner steps, in this order:** apply migration 170, then deploy.

## 2026-12-24 · Pop-ups written by AI, as drafts (WP 8K)
- **Done:** "Write with AI" in Website → Pop-ups. A description in Turkish or English becomes a draft campaign that opens in the editor. The model writes the words; our code builds the design, with our consent text and a close button (ADR-033).
- **Refused, with the reason on screen:** answers with a number, discount code or web address that the description does not have, or with personal data. Nothing is saved then.
- **Not verified:** the tests use a stand-in for the model. How good the Turkish texts are, and how often an answer is refused, needs a try with the real model.

## 2026-12-24 · Security review of pop-ups and push (WP 8L)
- **Fixed seven findings**, listed in `docs/quality/popup-push-security-review.md`. The two that matter most: a page-address rule with several `*` could freeze the server for every shop, and one visitor who had sent a form stopped the nightly deletion of old visitors (migration 169).
- **Open for the owner:** a customer record from a form without a consent checkbox; what the browser keeps before consent; whole page addresses in events; request limits before a large shop goes live.
- **Deploy note:** the shop script now asks for pop-ups with a POST. If the script is live a few minutes before the server, no pop-up shows in between.

## 2026-12-24 · Pop-up analytics count the right things (WP 8J)
- **Fixed:** closing a pop-up with the × counted as a click. The conversion rate divided saved forms from everyone by impressions from visitors who accepted analytics, so it could pass 100%; it now compares the same visitors, with a `popup_convert` event the SDK reports after the save. A floating button never counted an impression. Days are UTC days whatever the database's time zone.
- **Added:** closed pop-ups as a figure, and one line in Results that says what each figure counts.
- **Good to know:** forms saved before this have no `popup_convert` event, so they stay in Leads and drop out of the conversion rate.
- **Not built, as planned:** attributed revenue. It needs a purchase event a real shop sends reliably.

## 2026-12-24 · The engage browser tests run in CI
- **Why:** nothing ran `e2e-engage` on a pull request, so a test broken by a label change stayed broken for a month (entry below).
- **Done:** a CI job, "Engage browser tests (Playwright)", runs the whole suite on every pull request and on main, against its own throwaway Postgres and Redis. Locally: `npm run e2e:engage` with `ENGAGE_E2E_ADMIN_URL` set to a throwaway local database, and Redis on `localhost:6379`.
- **When it fails:** traces and screenshots are kept for 7 days as `engage-e2e-results`. They contain the test admin's password, which is generated per run and useless once the job's database is gone.
- **Found, not fixed:** when Redis is unreachable, the server waits forever at startup instead of falling back or exiting, and `/api/health` hangs instead of reporting an error. The first CI run failed on this.
- **Open:** a red job does not block the merge button, because GitHub's current plan has no required checks for this private repo; look at it before merging. The older `e2e/` specs still do not run in CI.

## 2026-12-24 · Pop-ups checked against the plan: when, who and how often (WP 8E-8G follow-up)
- **Why:** triggers, audiences, frequency limits and priority all worked on the server, but no screen set them. Every pop-up opened on every page load, for everyone, without a limit, also after it was closed. The "Exit-intent offer" template opened on page load.
- **Done:** "When, who and how often" in a campaign's Results (`PopupDisplaySettings.tsx`, over the existing settings route). New campaigns start with once per visit and never again after the form is sent; bars, embedded forms and the floating button stay until they are closed. Existing campaigns keep what they have. Push and pop-ups share one audience form (`audienceBuilder.tsx`).
- **Also fixed, found by drawing all 20 templates at phone and computer size:** in the black bars, the button and the close button were black on black; the bar templates and the multi-step template had no close button; form fields were cramped next to their label. An announcement bar or an embedded form kept every other pop-up away; now each only takes its own place. An embedded form shows the code that places it in the page.
- **Good to know:** "has been here before" and conditions about past visits need the website to recognise visitors (`Messign('visitor')`, after consent). Limits are kept in the visitor's browser, not on the server as the plan first said.
- **Open:** a countdown and buttons cannot be centred in the editor; the "Push opt-in" template explains notifications but cannot turn them on.

## 2026-12-24 · Pop-up form answers are no longer lost (WP-8H follow-up)
- **Why:** visitors saw "thank you" while nothing was saved. Four causes: (1) the submit button, which every ready-made form template uses, sent an empty form (only the Enter key sent the answers); (2) a page without a visitor token sent nothing, and the code from Setup never asks for one; (3) an answer the server refused, or a lost connection, was ignored; (4) a multi-step pop-up sent only its last step.
- **Done:** the button sends the filled-in form after checking it. Answers are saved without a visitor token, once per submission (migration 169 makes the visitor optional). The visitor is thanked only after the save; otherwise the form stays, says so, and can be sent again. Multi-step pop-ups keep and send every step. The form's thank-you message can be edited in the pop-up editor.
- **Also fixed, in the same migration:** one visitor who had sent a form stopped the nightly deletion of every old visitor of that organization, also of those who withdrew their consent. Now the visitor is deleted and the answers stay without the link.
- **Verified:** `e2e-engage/website-setup.spec.ts` fills in the newsletter template on a shop page with the exact code from Setup, fails once, tries again, and finds the answers in the results.
- **Owner steps, in this order:** apply migration 169, then deploy. The other way round, answers without a visitor are refused until the migration runs (the visitor is told, nothing is lost silently).

## 2026-12-24 · Consent bar in the site code of Website → Setup
- **Why:** the consent bar had no place in the app. Its code was only in the SDK docs, so a tenant admin could publish a consent policy that no visitor ever saw.
- **Done:** step 2 of Setup has a Consent bar choice: not shown (default), English or Turkish. It adds the `consentBanner` line after `init` in the code on screen, and asks the server for nothing, so the site key stays. A site that already has the code gets the one line to add, without a new key. The screen says that the bar shows nothing until a policy is published, and that it then shows to every visitor, in test mode too. Two sentences in steps 3 and 4 said visitors see "nothing" in test mode; they now speak of pop-ups. No migration, no server change.
- **Remaining:** the screen offers the language only. Placement, theme and accent are still added by hand (`SDK.md`).

## 2026-12-24 · The engage browser tests pass again
- **Why:** `e2e-engage/journey-builder.spec.ts` ("send an email to a segment now") failed on every run since WP-40b (2026-11-23) and was noted as a flake. The campaign wizard was right: WP-40b put "Email: " or "WhatsApp: " before each template name, and the test still looked for the name without it.
- **Done:** the test uses the current label, and a client unit test (which CI runs) now checks it. Also fixed a second, occasional failure: in local development only, the background demo sign-in could replace the sign-in page and clear what was typed. The suite now builds the website SDK itself, so it runs from a clean checkout.
- **Open:** CI does not run `e2e-engage`, which is why this went unnoticed for a month.

## 2026-12-24 · WP 8D.11 · Test mode is enforced, and a website that is off holds its pushes
- **Done:** a website in test mode serves pop-ups, takes form answers and accepts push subscriptions only from an enrolled test browser (`siteAudience.ts`, one decision in `audience.ts`). Push campaigns wait while their website is off, unverified or in test mode (`pushHold.ts`, ADR-004). Setup has a Test/Live step with a confirmation, and creates test-browser links. The preview link works in both modes.
- **Decided by Hamza:** websites that work today are set to live (migration 168), and test mode holds push campaigns.
- **Also fixed:** a shop's own page could not load "Preview on site" or save a pop-up form's answers, because the CORS preflight knew only `/popup-campaigns` itself and not the two routes under it.
- **Also fixed:** the pop-up editor saved the same draft again two seconds after a manual Save (or after an undo). A second tab opened in between got a "Save conflict" nobody caused.
- **Owner steps, in this order:** apply migrations 167 and 168, then deploy. The other way round, pop-ups are hidden on every existing site until the migration runs. A site turned on between the two starts in test mode and needs Go live.
- **Good to know:** a test browser's impressions and form answers count in the campaign's statistics and leads.
- **Still open:** a pop-up form drops answers silently when the page has no visitor token.

## 2026-12-24 · Website domain proof renews itself (WP-8D.10)
- **Done:** a passed domain check opened a 30-day window that nothing renewed, so every pop-up went off after a month. The proof that passed is now remembered (hash and method, migration 167) and an hourly job looks for it again from 14 days before the window closes. It extends the window only when the proof is still there; a failed check changes nothing; a closed window is never reopened (ADR-032).
- **Admin sees:** Settings "Needs attention" from 7 days before the end when renewal has not worked, critical once the window has closed; Website > Setup says to leave the record in place instead of verifying again every month.
- **On deploy:** migration 167 must run before the new server code. It also remembers the proof of windows open today, unless a newer code was created since; those need one more check by hand.
- **Open:** no email to the tenant about a lapsing proof (same gap as ADR-020, point 9).

## 2026-12-24 · Consent bar in Turkish
- **Done:** the website consent bar and preferences center can be shown in Turkish with `Messign('consentBanner', { locale: 'tr' })`. All of its words are in one catalog (`sdk/src/bannerCopy.ts`). English stays the default, an unknown value shows English, and `<html lang>` is not followed, so no existing site changes by itself. Options are documented in `docs/engagement-platform/SDK.md`. No migration; what is sent and stored is unchanged.
- **Reviewed:** a native speaker approved the Turkish text on 2026-12-24.
- **Remaining:** the site code in **Website → Setup** shows pop-ups only, not the consent bar, so there was no banner snippet to extend.

## 2026-12-24 · WP 8D.9 · "Add website" and Setup screen
- **Why:** on the live site the Website tab said "No website installations yet." with no way to add one, so pop-ups, push and consent policies could not be opened by anyone. The admin API was complete; no screen called it.
- **Done:** an Add website form and a Setup area (`WebsiteSetup.tsx`): domain proof by DNS or file, the site code, turn on/off. Server: `GET /website/installations` also returns the server's `environment`; issuing a code also returns the DNS name, DNS value and file address; a verification file may end with a newline. No migration.
- **Verified:** a browser test goes from Add website to a pop-up on a shop page that carries the exact code the screen shows (`e2e-engage/website-setup.spec.ts`).
- **Needs on the server:** `ENGAGE_WEBSITE_ENVIRONMENT=production`. Without it the screen says adding websites is not switched on.
- **Found, not fixed (1 and 2 fixed in WP 8D.11, 3 in WP-8D.10):** (1) an installation's test mode does not hide pop-ups from visitors, so the screen has no test/live switch; (2) turning a website off does not stop push messages that are already queued; (3) domain proof lasts 30 days, nothing renews it or warns by email, and pop-ups stop when it lapses; (4) a pop-up form drops answers silently when the page has no visitor token.

## 2026-12-22 · Web push obeys the send switches
- **Done:** web push sent regardless of `SEND_MODE` and the tenant's sending switch. Both paths (campaign dispatch and test send) now ask `webPushHold` (ADR-004, "Web push under the gate's switches"). Held campaigns show why in the Push tab; sends more than 24 hours overdue are dropped as `expired`. No migration.
- **Behaviour change on deploy:** push campaigns go out only with `SEND_MODE=live` and the tenant's sending on.
- **Open (product choice):** should quiet hours and the frequency cap apply to push campaigns?

## 2026-12-22 · Website push notifications · Reconciliation + audience estimate (release candidate)

- **Reconciled against today's `main`, not the Dec-1 status report:** PR #111 (Phase 7.1) is merged at
  `1cfc5e49`. Re-ran all 76 push integration/unit tests plus the 117-test SDK suite (including the real
  built `push-sw.js` bundle) against a fresh local Postgres (`db:migrate:local`, not any shared scratch
  database) — all green. No unmerged push-specific branch or uncommitted push work exists anywhere else in
  the repo's worktrees; the only other active branches are Pop-up/Visual-Studio work, unrelated to this
  track. Full server suite 2873/2882 (9 pre-existing unrelated skips, 0 failures outside this track); full
  client suite 1223/1223. Two pre-existing, unrelated failures noted and left alone: a missing `exceljs`
  install from PR #160 (dependency, not code), and a known concurrent-request flake in
  `engageWebsiteConsentApi.integration.test.ts`.
- **A real gap found against the acceptance workflow, not in the 7a-7.1 log:** "customer selects an audience,
  sees an estimate" (step 6) didn't exist — `createPushCampaign` compiled the audience rule and queued real
  sends in the same call that created the campaign, so the only way to learn how many subscribers a rule
  matched was to already have committed to sending. Fixed: `estimatePushAudience` (`pushCampaigns.ts`) runs
  the identical join `queueSends` uses, as a `COUNT` instead of an `INSERT` — no row written, nothing queued,
  nothing created. New admin route `POST .../push-audience-estimate`; wired into the campaign builder
  (`WebsitePush.tsx`) as a debounced live count next to the audience picker. Deliberately does not require a
  published `website_marketing` policy or existing VAPID keys the way creating a campaign does — it's a
  read-only preview, not a precondition check.
- **Verified:** a new integration test proves the estimate returns the exact count `createPushCampaign` goes
  on to queue, for the same rule; tenant isolation (another tenant's installation gets 404 — covered both
  directly and by the generic cross-tenant route suite); malformed-rule rejection matches campaign creation's
  own; and that the estimate works even when the published policy lacks `website_marketing` (campaign
  creation itself still correctly refuses at that point). New client test confirms the UI shows a live count
  and recomputes it, debounced, as the audience selection changes. `tsc` clean in both workspaces.
- **Browser-support claims checked, not just logged:** read `detectPushSupport()` itself — the
  Chrome/Edge/Firefox-desktop-and-Android/Safari-macOS "supported" claim and the iOS/iPadOS
  Home-Screen-install requirement both match the code exactly, and the known gap (no iOS *version* check, so
  pre-16.4 Safari gets the same `needs_home_screen_install` status as 16.4+) is already honestly documented
  as an accepted, shrinking edge case rather than a defect — no change needed here.
- **Not done / genuinely open, same two items 7.1 already named honestly:** the real-browser/real-device
  walkthrough (needs an actual live installation — Push API calls reach real FCM/Mozilla/Apple
  infrastructure, which nothing in CI should contact) and the retention-window question (ties to WP-35).
  Neither blocks an independent release of this track.
- **This session's branch:** `feat/engage-website-push-audience-estimate`, cut from `main` at `f8e37b35`
  (nothing else pending there). PR opened as a release candidate; **not merged, no production migration run,
  no production deploy, no live pilot executed** — all of that needs separate, explicit authorization.
- **Next:** merge when reviewed; then the manual real-browser pilot walkthrough against the first actual
  Kitapyurdu/Lilyana installation, same recommendation 7.1 already made.

## 2026-12-06 · Engage · Email Studio persist + send

- **Done:** Worker syncs compiled HTML into `marketing_content` (Lucy drafts no longer vanish after generation). Lucy home keeps email children beside Instagram and shows an Emails strip for Studio drafts. Simpler revise chips (TR/EN) on Studio + content panel. `POST …/publish-template` creates/versions an Engage template and deep-links the campaign wizard (send gate / SES path).
- **Checks:** focused client + engage unit tests green; client/server `tsc` clean.
- **Next:** dogfood prepare-to-send on a live tenant with SEND_MODE on; optional Lucy list live-refresh on socket `completed`.

## 2026-12-05 · Engage · AI Email Studio (Phases 1–4 + E2E)

- **Implemented:** zero-touch React Email pipeline (Creative Director → Copywriter + Visual Director → Code
  Architect → QA Critic), BullMQ worker, Socket.io progress (`email-studio:join` / `email-studio:progress`),
  surgical revision with deterministic asset/CTA patches, campaign export bridge, and `/marketing/email-studio`
  client. Migration `161_engage_ai_email_studio.sql`. Architecture rules `01` / `02` under `.cursor/rules/`.
- **Verified (real, non-mocked):** v1 HTML 20,754 bytes, QA 100, 5 Supabase `marketing-images` assets; v2 hero
  regen + brushed-gold CTA, QA 100; export `{ generatorSource: 'ai-email-studio' }`. Server/client `tsc` clean.
- **Next:** live tenant dogfood in the browser; optional resume path already in `e2e-verify-studio.ts`.

## 2026-12-05 · Engage · EC-03 Lucy message drafts

- **Implemented:** tenant admins open Lucy Studio on the Engage section of `/marketing`. A brief and at most one
  clarification produce one campaign's editable email, SMS and WhatsApp drafts. AI revision replaces one channel's copy,
  leaving the other drafts and review marks intact. Drafts are kept in the open Studio tab and can be copied.
- **Checks:** all 1,221 client tests, workspace type-check and the production client build passed. Focused server tests
  cover the reply shape, personal data screening and single-channel revision. Local port binding and scratch Postgres
  blocked browser review and the full server run. The SDK hosting test hit the same port restriction.
- **Next:** EC-04, image and video production.

## 2026-12-05 · Public site · EC-02 Journeys and channels

- **Implemented:** the Turkish and English Experiment Center has cart recovery, win-back and launch examples. Segment,
  profile, first channel and optional fallback update the decision and preview for email, SMS, WhatsApp, web push and web
  pop-up. The address carries the choices through reload and back navigation. The homepage and film channel links lead in.
- **Verified:** all 1,220 client tests, workspace type-check and production client build passed. This environment denied
  local port binding and scratch Postgres, which blocked browser QA and the complete workspace integration run.
- **Next:** EC-03, the authenticated Lucy conversation and editable message drafts.

## 2026-12-05 · Public site · EC-01 Film to Lucy

- **Implemented:** the English and Turkish homepages open the Experiment Center from the film. A visitor can compare
  the original cart reminder with an earlier order and inspect the send decision. The same product opens a scripted
  Lucy brief with email, SMS, WhatsApp, image, short and long video storyboard, and social post previews.
- **Verification:** 1,216 client tests passed, including the new public entry-point test. Workspace type-check and the
  production client build passed. This session could not bind the local preview port or start scratch Postgres.
  Server loopback tests did not complete and the SDK hosting test failed on the bind restriction (116 SDK tests passed).
  The replay and Lucy content are browser-local examples.
- **Next:** EC-02 scenario navigation, segments and channel behavior. The creative and social rollout is in the
  [Experiment Center roadmap](../public-site/experiment-center-roadmap.md).

## 2026-12-05 · Social: the model behind Lucy's chat
- **Compared** on 12 sample Turkish and English briefs, twice each, through the real `draftLucyStudioTurn` (80 checks,
  no real data): fast tier as deployed (Groq gpt-oss-120b) 32/80, 1 unparsable reply; Claude Haiku 5.5 72/80, 1
  unparsable; GPT-6 Luna (low effort, JSON) 77/80, none. Estimated cost per 1000 conversations: $2.69 / $1.76 / $1.04.
  Median reply time 0.7 s / 2.5 s / 2.6 s. Gemini was not tested (the key answered 402, billing).
- **Changed:** only Lucy's chat turn (`POST /turn`) asks `gpt-6-luna` first and falls back to the fast tier on any
  failure or without `OPENAI_API_KEY`; `LUCY_CHAT_MODEL=off` rolls back. Drafts and other agents are unchanged.
  Price table corrected (gpt-oss-120b, claude-sonnet-5) and extended, so budgets count what is billed.
- **Open:** a small sample; replies are about 2 s slower than before. The chat text now goes to OpenAI rather than Groq.

## 2026-12-05 · Reel video: the platform Fal key is for the platform organization only
- **Rule restored** (`engage/reels/jobs.ts`, `platformReelKey`): only the organization named by `PLATFORM_ORG_SLUG`
  renders on the server's `FAL_KEY`. Every other organization needs its own saved key
  (`PUT /api/engage/reel-videos/settings`) or gets a clear "no video account" message and nothing is sent to Fal.
  PR #125 had first shipped this rule and a later commit in the same PR widened it to every organization.
- **Not done:** there is still no self-serve form for the key in the app. Image generation still uses the server key.

## 2026-12-05 · Social: Instagram publishing and the Lucy Reel journey
- **Publishing, one resumable flow** (`services/marketing/publishing/instagramShare.ts`, `POST /content/:id/publish-instagram`)
  for photo, story, carousel and Reel. The container id is kept on the draft (tags, no migration); a Reel that is still
  processing answers `processing` and the screen asks again; a lost publish answer never becomes a second post. Meta's
  error reason now reaches the screen and the server log. Fixed on the way: stories were sent as feed posts, carousels
  published only the first slide, the manual photo share left the draft unpublished (a second click posted again), and
  the calendar publisher ignored the workspace's saved connection and marked a mock as published in live mode.
- **Video cost:** the estimate and the monthly cap used the silent price while sound was on by default (up to 2x). Both
  prices are now reserved correctly; Fast is the default; 4K is gone (Instagram refuses frames wider than 1920).
- **Lucy Studio:** length, price and sound are chosen on the brief without another model turn; one Generate button
  (there were two, with different defaults); greetings and the opening menu cost no model call; the menu no longer
  offers analytics that Studio cannot do.
- **Not done here:** no live publish was performed from this session. `SEND_MODE=live` on the API server is the owner's
  decision (it is global: it also allows engage and legacy channel sends). Every organization still falls back to the
  platform `FAL_KEY` for video (PR #125), which should be revisited before a tenant can create Reels.

## 2026-12-01 · Phase 8D.1 (website pop-ups: Craft.js integration, editor architecture, schema adapters)
- **Done:** verified the 8A-8C branch/dependency chain was intact before starting (main unmoved, four prior
  commits linear). Evaluated Craft.js for real — React-version compatibility, license (MIT), actual npm
  download counts (95k/week, 422k/month, confirmed via npm's own API after a web search first returned an
  implausible, stale "13 weekly downloads" figure from a mismatched third-party index), and maintenance
  status (GitHub API: no code pushed in ~10 months, 226 open issues — a real, documented, moderate risk,
  not a blocker). Installed `@craftjs/core@0.2.12` pinned exactly, client-only. Found a real, pre-existing
  `lodash` CVE shared with `recharts` via Craft.js's dependency graph; fixed with a root `package.json`
  `overrides` entry, confirmed resolved via `npm audit`, left the larger pre-existing audit backlog alone
  (WP-31's territory). Built the bidirectional `PopupNode <-> Craft.js` adapter
  (`client/src/engage/popupEditor/craftSchema.ts`), importing the SDK's own schema types directly via a
  now-proven cross-workspace relative import — no third schema copy, a materially better answer than 8A/8B
  had to "investigate sharing schema contracts." Built real, mountable Craft.js components for all 18
  schema types the audit actually found (`craftComponents.tsx`) plus an `Unsupported` placeholder for
  forward compatibility.
- **Found and fixed:** the client's new schema-parity tests (SDK parser vs. server zod schema on the same
  documents, now possible because both import cleanly from `client`) caught a real gap within an hour of
  being written — the SDK's `parsePopupDesignDocument` accepted a `javascript:` URL on a button's
  `open_url` action that the server correctly rejects. Not exploitable in the shipped 8C runtime (the
  renderer and placement code already re-validate every URL independently at the point of use, proven by
  8C's own tests), but a real, undocumented inconsistency between the two "mirror" schemas the architecture
  always said would need watching. Fixed in `sdk/src/popupSchema.ts` (exported `isSafeHttpUrl`/
  `isSafeImageSrc`, checked on every node's `src`/`action.url` fields regardless of type); added
  `sdk/src/popupSchema.test.ts`, a file that never existed before this session despite the parser it tests
  being the thing 8C's whole security story rests on for malformed/forged responses.
- **Verified:** server, SDK and client `tsc --noEmit` all clean. New tests: 15 adapter/round-trip (every
  leaf and container type, nested structures, responsive overrides, id stability, forward-compat unknown
  types), 3 integration tests mounting the REAL Craft.js engine (not just this repo's own conversion
  functions) and confirming a full mount-then-reserialize round trip matches the original document exactly,
  12 new direct SDK-parser unit tests (client + SDK, all passing). Full pre-existing SDK suite (125 tests)
  re-run clean. Confirmed zero occurrences of "craft" or "react" in either built public SDK bundle file.
- **Not done (explicitly 8D.2 onward):** no editor shell UI, canvas, toolbar, layers panel, property
  panels, drag-and-drop polish, undo/redo, responsive/multi-step editing UI, autosave, asset picker, or the
  shared-renderer iframe preview (architecture decided in ADR-029 §6, not built yet). Nothing from this
  session is reachable from the dashboard — library code and tests only, so the data model is provably
  sound before a screen is built on it. No real-browser screenshot this session (nothing to show yet beyond
  jsdom-rendered component output); the first one belongs to 8D.2.
- **Branch:** `feat/engage-website-popups-8a` (continues carrying all of Phase 8). **Next:** 8D.2 — the
  three-panel editor shell, canvas and component library, built on `craftSchema.ts`/`craftComponents.tsx`.

## 2026-12-01 · Phase 8C (website pop-ups: rendering runtime, campaign formats, public API)
- **Done:** a framework-free rendering runtime (`sdk/src/popupSchema.ts`/`popupRender.ts`/`popupPlacement.ts`/
  `popup.ts`) covering all 16 Phase 8 components plus a new `step` type (+`previous_step` button action)
  added for the multi_step format — a documented, tested schema extension on both server and SDK, not an
  undocumented property. All 9 campaign formats have real placement: centered/fullscreen/multi_step modal
  with focus trap, Escape and focus restoration; slide-in, floating notification, top/bottom bars as
  non-modal regions; embedded_form mounts at a page-chosen slot; floating_button toggles open/closed.
  Shadow DOM isolation verified both directions in a real local Chromium browser (screenshot sent). The
  only new server endpoint is `GET /popup-campaigns` (`popupPublic.ts`) — impressions, clicks, dismissals,
  opens and step transitions all reuse the existing generic events pipeline, not a new analytics system.
  Consent is separated exactly as the spec asked: display needs no consent category at all (a newsletter
  pop-up must be showable before any decision exists), tracking needs `analytics`, confirmed by a test that
  shows the campaign rendering with zero consent decision on record while zero events are sent.
- **Bundle size (measured):** bundling the renderer directly into the main runtime cost +15.7KB raw /
  +4.5KB gzip (+26%/+29%) on every page load. Rebuilt as a lazy-loaded second chunk instead (ADR-028):
  `client/scripts/build-sdk.mjs` now builds the popup code as its own `messign-popups.<hash>.js`, fetched
  only when a page calls `Messign('popups')`. Net cost to everyone else: +2.3KB raw / +0.7KB gzip
  (+3.7%/+4.3%) for the dispatch glue that has to exist either way.
- **Verified:** server and SDK `tsc --noEmit` clean. 18 schema tests (server, incl. 2 new for multi_step),
  15 campaign-validator tests, 12 lifecycle + 9 public-fetch real-Postgres/HTTP integration tests (draft/
  paused/archived/out-of-window exclusion, `audienceRule` never in the public response, cross-tenant
  isolation, rate limiting), 8 SDK tests against the real built runtime + popup chunk in JSDOM (the same
  real-bundle-in-JSDOM technique `banner.test.ts` established), all passing, plus the full pre-existing SDK
  suite (125 tests) with no regressions. One real local browser check via the Browser pane: a
  centered_modal with every component type, live countdown, Escape-to-dismiss and consent-gated event
  reporting, rendered correctly inside Shadow DOM on a host page with a deliberately hostile global CSS
  reset — confirmed no leak either direction via computed-style inspection, not just a screenshot.
- **Not verified this session:** a live mobile-viewport render — the available browser tooling's viewport
  emulation did not take effect for this tab (`window.innerWidth` stayed at the desktop value after three
  attempts, confirmed a tooling limitation, not application behavior); the mobile media query itself is
  present and correct in the shipped CSS. Per-format live screenshots beyond centered_modal were not taken
  (the other formats are covered by the automated test suite, not a live render). Both are reasonable
  follow-ups for 8L's browser-testing pass, not blockers for 8D.
- **Security:** dedicated review against the 13-point list in the completion report (chat) — XSS, CSS
  injection, unsafe URLs, cross-tenant retrieval, forged interactions, consent bypass, draft/stale leakage,
  oversized trees, resource exhaustion and sensitive-data exposure (`audienceRule`) are each closed by
  construction or by an existing, already-adversarially-tested mechanism, not a new bespoke one. No
  findings requiring a fix.
- **Branch:** `feat/engage-website-popups-8a` (continues carrying all of Phase 8). **Next:** 8D — the
  Craft.js visual editor, rendering its preview through this exact same `popupRender.ts` contract.

## 2026-12-01 · Phase 8B (website pop-ups: database foundation and campaign lifecycle)
- **Done:** restated and confirmed the four 8A decisions (proceed now; full scope; architecture confirmed;
  AI deferred — unchanged, see the 8A entry below) before writing any code, per the instruction to surface
  them again. Migration `154_engage_website_popup_campaigns.sql`: `website_popup_campaigns` (the admin
  serving dial) and `website_popup_campaign_versions` (the versioned, immutable-once-published component
  schema document), RLS, two triggers (published-version immutability; archived-is-terminal), column grants.
  `server/src/engage/website/popupSchema.ts`: the canonical versioned component schema — zod, closed
  allow-list (heading/text/image/button/fields/checkbox/divider/spacer/container/columns/countdown/
  coupon/form/close/consent-checkbox), independent of Craft.js, no html/script node type or prop anywhere,
  so "no arbitrary JS" and "no unsanitized HTML" hold by construction rather than by sanitizing after the
  fact. `server/src/engage/website/popupCampaigns.ts`: create/list/get/listVersions/saveDraft (autosave)/
  publish (supersede + open a fresh draft, one transaction)/rollback (copies old content into the draft,
  never auto-publishes)/schedule/activate/pause/unschedule/archive, plus `isPopupCampaignEffectivelyActive`
  for 8C's future eligibility query. Decided and recorded in ADR-027: drafts need real autosave (unlike
  journeys' one-shot definitions), so immutability here is a database trigger, not an absent column grant —
  a deliberate, documented departure from ADR-011's mechanism. Audience targeting reuses `pushAudience.ts`'s
  `AudienceRule` unchanged, per the 8A decision. Admin routes wired under
  `/website/installations/:id/popup-campaigns*` (same `requireEngageUser, requireEngageAdmin` as push).
- **Verified:** server `tsc --noEmit` clean. New tests: `popupSchema.test.ts` (16, pure),
  `popupCampaignValidators.test.ts` (15, pure), `engageWebsitePopupCampaigns.integration.test.ts` (12, real
  Postgres + HTTP — autosave-in-place, publish/supersede/new-draft, DB-level immutability of a published
  version, rollback-without-publish, the full draft→active→paused→active→archived transition table,
  archived-is-terminal at the DB level, cross-tenant 404s on read/save/publish/archive, cross-tenant create
  refused and list scoped to nothing). Seeders added to `helpers/seeders.ts` for the generic per-table
  adversarial suite, which now covers both new tables cleanly.
- **Not done:** no SDK, no editor UI (8C/8D). Trigger/frequency-cap config store only the few real values
  named in 8A (`page_load`/`manual`; a handful of cap fields) — 8F/8G add more without a migration.
- **Known environment issue, not this branch's code:** the shared local scratch Postgres this session
  tested against currently grants `messign_engage` full `arwd` on `engage.consents` and a few other
  legacy-ish tables (confirmed via `\dp`), and has `engage.audit_log`/`audit_append` installed — both traced
  to `claude/wp-31-totp-2fa`, an unmerged branch from a different concurrent session on this machine, not to
  anything in this branch or migration 154. It made ~12 unrelated pre-existing test files fail locally (same
  class of problem the Phase 7.1 session already hit and documented: a concurrent session resets the
  fine-grained grants on the one shared dev database). This branch's own scope — migration 154, the two new
  tables' seeders, `popupSchema.ts`, `popupCampaigns.ts`, the three new test files — is green and repeatable
  in isolation. Did not attempt to fix the other session's tables; per the established precedent, CI's
  isolated ephemeral Postgres is the authoritative signal for the full suite.
- **Branch:** `feat/engage-website-popups-8a` (continues carrying all of Phase 8). **Next:** 8C — SDK
  rendering engine (Shadow DOM runtime, public eligibility/impression/interaction endpoints).

## 2026-12-01 · Phase 8A (website pop-ups: architecture audit and roadmap, docs only)
- **Done:** read-only audit of the website engage substrate (installations, visitors, consent, events, the
  `pushAudience.ts` audience DSL, push campaign lifecycle, SDK build/CORS pattern — all confirmed reusable
  as-is) and of the Unlayer-based email Visual Architect/VA2 pipeline (reusable *pattern* — versioned manifest
  schema, design tokens, `callLLM` AI contract, "apply to review" gate — but Unlayer's own HTML export is not
  safe to reuse directly for public, untrusted injection, since it isn't sanitized and allows custom
  HTML/script blocks). Wrote the architecture proposal and 8A–8L roadmap:
  `docs/roadmap/phase8-popups-plan.md`. Flagged, per the master-prompt scope filter, that WP-31/34/35 are
  still open P0 backlog items and no design partner has asked for pop-ups yet.
- **Decisions (Hamza, 2026-12-01):** proceed with Phase 8 now (WP-31/34/35 stay open, not displaced); build
  the full 8A–8L scope, not a narrow slice first; confirmed the proposed architecture — a new versioned
  component schema (no raw HTML/JS), Craft.js as the admin-only editor shell, a from-scratch Shadow-DOM SDK
  renderer, extending `pushAudience.ts` for targeting; defer AI campaign creation (8K) to the end.
- **Not done:** no application code, no migrations, no tests — 8A is planning only, as specified. No PR yet
  (nothing to review beyond the doc; will open one once 8B lands actual code, or sooner if asked).
- **Branch:** `feat/engage-website-popups-8a`. **Next:** 8B — migrations and lifecycle API only for
  `website_popup_campaigns` (no editor, no SDK yet), one work package per session.

## 2026-12-01 · Website push notifications, Phase 7.1 (production readiness) — closed the gaps 7f left open
- **Done, the six things asked for.** (1) **Click tracking**, end to end: a per-send HMAC token
  (`server/src/engage/website/pushClickToken.ts`, domain-separated from every other use of the master key) in
  the push payload, a new public endpoint (`server/src/engage/website/pushClick.ts`) that verifies it before
  any database access and then a compare-and-swap (`accepted` → `clicked`) that makes a duplicate click a safe
  no-op rather than a double count, a `clicked_action` column (migration 152) validated against the
  campaign's own action list, and a `push_clicked` website event alongside the existing `push_delivered`.
  (2) **Test notifications**: a new admin route that sends once, directly, to a chosen existing subscription
  (never a raw endpoint) through the exact same `sendOne`/`pushDispatchDeps` path real sends use, never
  writing a `website_push_sends` row — so it can never appear in a real campaign's analytics — titled
  `[Test] …` so it's visibly distinguishable, rate-limited per installation.
  (3) **Pause/resume**: the `paused` campaign status existed since migration 150 with nothing ever setting
  it; `claimDueSends` now excludes a paused campaign's sends entirely (locking only the send rows, never the
  campaign row, so an admin's pause/resume never contends with a dispatch tick), which is also what protects
  a crashed worker's stale `sending` lease from being reclaimed mid-pause.
  (4) **Delivery-metric audit**: decided to keep the `push_delivered` event name (renaming it would be
  exactly the breaking schema change this phase was told not to make) and instead fixed the label where an
  admin actually reads it — the Analytics tab's new `EVENT_LABEL` map. Added `clicks` metrics to every
  campaign (`totalClicks`, `uniqueClickedSends`, `clickThroughRate` over *accepted* sends specifically, and
  a per-action breakdown).
  (5) **Browser/service-worker validation**: a new test (`sdk/src/push-worker.test.ts`) bundles
  `push-worker.ts` the same way `build-sdk.mjs` builds the real `push-sw.js` artifact and runs that exact
  bundle in a bare `vm` (jsdom cannot host a service worker — it's not a Window) — proving the click-report
  and destination-open are independent (a reporting failure never blocks the destination), the action id is
  carried through, and cross-origin navigation is still refused. (6) A new
  `docs/engagement-platform/website-push-pilot-checklist.md` for the first live installation, explicit about
  exactly which parts of this feature nothing automated here can verify (a real browser's Push API, a real
  device notification, a real click) versus what's already covered and how.
- **A real bug found and fixed while testing, not scope creep — it's exactly the "worker restarts" case this
  phase asked for:** `website_push_dispatch_work` (migration 151, Phase 7c) only ever looked for `queued`
  rows, so an organization whose *only* due work was a stale `sending` lease (a worker that crashed mid-send)
  was never even discovered by `runPushDispatch()`, which iterates exactly the organizations that function
  returns — the lease sat forgotten until some unrelated new send for the same organization happened to
  revive discovery. Migration 153 redefines the function to also match a stale lease, the same window
  `claimDueSends` already uses to recover one. Found by a test that specifically resumed a paused campaign
  with no other queued work in the same organization; fixed, then that same test (and every pre-existing
  dispatch/campaign test) re-verified green.
- **Security review** (architecture doc §17) over the new surfaces: click-token forgery and cross-tenant
  attribution (not possible — proven by splicing one tenant's send id onto another's valid token), the click
  endpoint's one deliberate wildcard-CORS exception (re-examined as a risk: the only action a token permits is
  one bounded compare-and-swap, nothing is readable back, and it's accepted as a bounded risk rather than
  "fixed" with a check the available data can't actually support), test-send scoping (cannot reach another
  tenant's or another installation's subscription, never leaks into production analytics), and pause/resume
  concurrency (no race found; the one real gap was in discovery, covered above, not in locking). **No real
  vulnerability found.**
- **No production deployment, no production migration, no live customer notification, no merge** — everything
  above ran against local Postgres and the local test harness only, on a dedicated branch, per this phase's
  own release restrictions.
- **Tests:** 1 new unit test file (`pushClickToken.test.ts`, 13 tests, pure — no database), 1 new SDK test
  file against the real built service-worker bundle (`push-worker.test.ts`, 8 tests), 1 new integration test
  file against real Postgres + real HTTP (`engageWebsitePush71.integration.test.ts`, 15 tests: click
  attribution including forged/cross-tenant tokens, campaign click metrics, test sends, pause/resume
  including the worker-restart race), plus updates to the existing generic isolation test
  (`engageIsolation.integration.test.ts`, whitelisting the new public `/push/click` route the same way the
  other site-key-free push routes already were) and the existing campaign/dispatch tests' fixtures (a new
  `clicks` field) — all green, alongside every pre-existing push test (dispatch, campaigns, subscriptions,
  audience compiler), unchanged and still passing. Client (1020 tests) and SDK (117 tests) full suites ran
  clean. The server's full suite, on this machine's shared local Postgres, showed scattered, unrelated
  failures from another session's concurrent work on the same database (confirmed directly: `engage.
  audit_log`/`audit_append` — not part of this branch's migrations — exist on that instance right now, and a
  blanket grant I had to restore after an earlier environment repair kept getting narrowed/widened by that
  same contention); every one of those failures was in a file this branch never touches. The actually
  relevant, scoped slice — every website-push test file plus the import-lint allowlist test, 7 files, 84
  tests — ran clean, repeatedly, isolated from that noise. CI's own ephemeral Postgres container is the
  authoritative signal for the full suite; see the PR for its result.
- **Remaining, honestly, same three items §14f/§15 of the architecture doc name:** the retention-window
  question (ties to WP-35, not scheduled), the real-browser/real-device walkthrough (the new pilot checklist
  is what covers it, not yet run against a live installation), and the iOS-version blind spot in
  `detectPushSupport()` (unchanged from 7f, a shrinking edge case, not fixed here).
- **Next:** the manual pilot checklist, run for real once a live Kitapyurdu/Lilyana installation exists; or
  WP-31 (security hardening) per the backlog, unrelated to this track.

## 2026-12-01 · Website push notifications, Phase 7f (E2E testing + security review + browser-support docs) — track complete
- **Done:** the three things 7f's own definition of done named. (1) A new end-to-end test
  (`server/src/__tests__/engage/engageWebsitePushE2E.integration.test.ts`) that closes the one seam 7a-7e's
  own per-phase tests never crossed: it builds the real `sdk/src/runtime.ts` with esbuild (pointed at the
  test's own ephemeral server) and runs it inside jsdom, so the actual bundled `pushSubscribe` command issues
  its own real HTTP request against the real engage router and real Postgres — not a hand-rolled request
  shaped like the SDK's (every other test in this track), and not the SDK's real request against a faked
  server (`sdk/src/push.test.ts`). One test runs the full chain (subscribe → encrypted storage → real
  campaign → real dispatch → `push_delivered` event); a second proves the real bundle reports
  `consent_required` against a real server when consent was withheld. (2) A dedicated security review
  (architecture doc §16) over the five surfaces the spec named — SSRF allowlist, envelope encryption, tenant
  isolation, consent-recheck-at-dispatch, and the audience compiler's injection surface. **No real
  vulnerability found**; the one notable deviation from the architecture doc's own §3 proposal (the
  subscription-secret AAD binds three fields, not the four §3 proposed) was traced through to confirm it's
  non-exploitable — no reachable code path can trigger the scenario the fourth binding element would guard
  against — and corrected as documentation, not as a code change. (3) A browser-compatibility doc
  (`docs/engagement-platform/website-push-browser-support.md`), written for a Kitapyurdu/Lilyana integrator,
  checked line-by-line against `detectPushSupport()`'s actual logic rather than written from general Web
  Push knowledge.
- **A real, previously-undocumented gap named, not smoothed over:** cross-checking the browser-support doc
  against `detectPushSupport()`'s actual code (rather than assuming it from the spec) surfaced that the
  detector has no way to read the iOS version — it reports `needs_home_screen_install` for Safari on *any*
  pre-16.4 iPhone exactly as it does for a 16.4+ one, even though installing to the Home Screen won't
  actually enable push on the older OS. Written up honestly in the new doc and in architecture doc §14e/§15
  as a real precision gap on a shrinking edge case, not fixed in this phase (7f's scope is tests, review and
  docs, not SDK feature work).
- **The one gap this phase could not close, and said so rather than overstating coverage:** a genuine
  browser's Push API. jsdom has no `ServiceWorkerRegistration`/`PushManager`, so the new E2E test stubs
  `navigator.serviceWorker.register`/`pushManager.subscribe` exactly as `sdk/src/push.test.ts` already does,
  for the same reason this track's own testing strategy (§12) chose that over a real-browser harness: a
  genuine `PushManager.subscribe()` call reaches live push-service infrastructure (FCM, Mozilla, Apple),
  which CI must not depend on or contact. Architecture doc §14e writes up the manual walkthrough that covers
  this instead — not run this session, since no live tenant installation exists yet to run it against; it
  belongs to WP-34 (the business-start dry run) or the first real pilot onboarding.
- **Two real bugs in the test harness itself, fixed before the E2E test would run at all (not product bugs):**
  jsdom's `AbortController`/`AbortSignal` live in jsdom's own JS realm, and Node's real `fetch` rejects a
  signal that fails `instanceof` *its own* `AbortSignal` class — the harness strips the signal before
  forwarding to the real network call (the local request finishes well inside any real timeout regardless).
  And a real browser attaches an `Origin` header to a cross-origin fetch automatically; neither jsdom's
  (bypassed) networking stack nor Node's `fetch` does that on its own, so the harness attaches it by hand.
- **Tests:** 2 new integration tests, plus a one-file ambient `jsdom` type shim
  (`server/src/__tests__/engage/jsdom.d.ts`) since the server package has no "DOM" TypeScript lib (unlike
  `sdk/`, which has its own fuller one) — scoped to that one test file. All of 7a-7f's push test files pass
  together: 75 tests (the 73 from 7a-7e plus these 2). Full server suite: 2660/2668 (6 skipped) — the two
  failures are `engageOps`'s already-diagnosed restore-check timeout (passes in 51s run alone; a known
  full-suite-contention flake, documented in this file since 7c/7d) and one `engageSegments` scheduled-
  re-entry test, confirmed in this session to fail the same way run alone, with zero diff between this
  branch and `main` outside `docs/` and the two new test files — a pre-existing issue in an unrelated
  module, not caused by this phase. Full client suite: 882/882. Full sdk suite: 109/109. Server, client and
  sdk typecheck clean.
- **Not done:** nothing new — §15's three already-named open items (retention window, `push_clicked`, live
  test-send) are unchanged and still non-blocking, plus the manual real-browser walkthrough and the iOS
  detector gap named above, neither of which is a defect in what shipped.
- **No code changed outside `docs/` and the two new test files** — the security review found nothing that
  needed a fix, consistent with CLAUDE.md's "no scope creep."
- **Next:** 7a-7f are done; this is the last phase of the Website Push Notifications track by the spec's own
  definition of done. The manual real-browser walkthrough (architecture doc §14e) is the one item best run
  against a real pilot installation, not synthetically — recommend pairing it with WP-34 or the first
  Kitapyurdu/Lilyana onboarding rather than scheduling it as its own session.
- **Blockers:** none.

## 2026-11-30 · Website push notifications, Phase 7e (campaign builder + reporting UI)
- **Done:** "Push" is a fifth Website sub-area (`client/src/engage/WebsitePush.tsx`), alongside Visitors,
  Consent policies and Analytics — not the general "Campaigns" tab (WP-38's email/WhatsApp one-off
  campaigns), since a push audience has no connection to that tab's profile/segment data model, the same
  reason the backend keeps them apart. Mounted inline per installation, the same way Analytics (6d) is, not
  a slide-over panel. A campaign list with live status and send counts; a creation form (name, title, body,
  icon/image/destination URLs, up to two action buttons, a real notification preview, scheduling) with an
  audience editor covering every documented rule shape — new/returning visitors, viewed a page, performed/
  did-not-perform an event — composed with one all/any selector over a flat condition list, not a nested
  rule-tree builder. A campaign's send counts render as an animated breakdown (not a chart — a single
  snapshot isn't a time series), reusing 6d's visual language. Cancel, with the same confirm-then-act pattern
  used elsewhere in this codebase (`RevokeControl`), not pause/resume (not built server-side either).
- **A real product/API gap named, not quietly skipped:** the spec's test-send capability needs a backend
  endpoint sending outside the normal campaign/audience pipeline, plus an actual answer to "whose
  subscription does a test send go to" (an admin isn't a subscriber of the tenant's own site) — real design
  questions, not a UI-only feature. Shipped the notification preview (client-side, needed nothing new from
  the backend); left test-send as a named gap for later.
- **A real test-authoring bug caught while writing these tests:** the first two detail/cancel tests clicked a
  campaign row's outer container, which never reaches the nested `<button>`'s own handler (DOM clicks bubble
  up, not down) — fixed by targeting the actual button; the component was correct throughout.
- **Tests:** 9 new RTL tests against the real component tree with a faked API — installation picker, empty/
  populated states, default-audience creation (confirming `audienceRule`/`scheduledAt` are omitted rather
  than sent as `null`), a custom audience rule's exact posted shape, client-side validation blocking
  submission before any network call, a friendly message for a known server error code, expanding a campaign
  to see its breakdown, and the cancel confirm flow. Full client suite: 882/882. Client/server/sdk typecheck
  clean.
- **Not verified live in a browser this session** — the same local dev-login/session friction from Phase 6d
  recurred (no server running; re-provisioning a throwaway tenant was a long detour there for limited
  benefit). Confidence comes from the RTL suite driving the real component tree against real API shapes, the
  same bar 6d was held to.
- **Not done:** `push_clicked` reporting (nothing to report yet), a live test-send, pause/resume, and 7f
  (end-to-end testing, a security review, browser-compatibility docs for onboarding).
- **Local only:** no server or migration change this session — pure `client` addition.
- **Next:** 7f — the last phase of this track by the spec's own definition of done.
- **Blockers:** none.

## 2026-11-30 · Website push notifications, Phase 7d (campaigns + audience)
- **Done:** Campaign CRUD and the visitor/event audience compiler, no new migration. `server/src/engage/
  website/pushAudience.ts` compiles the architecture doc's §6 rule language (`all`, `new_visitors`,
  `returning_visitors`, `viewed_page`, `performed_event`, `did_not_perform_event`, `and`/`or`) directly
  against `engage.website_visitors`/`engage.website_events` — same discipline as `segments/compile.ts`
  (every value a bound parameter), different base relation, since a push audience has no connection to the
  profile data segments compile against. `server/src/engage/website/pushCampaigns.ts`: `POST`/`GET
  /website/installations/:id/push-campaigns`, `GET .../:campaignId`, `POST .../:campaignId/cancel` — direct
  create-and-schedule with no approval step (mirrors WP-38), a readiness check (published policy still lists
  `website_marketing`; VAPID pair exists), one idempotency key, and audience resolution as a single `INSERT
  ... SELECT` that writes `engage.website_push_sends` rows without ever materializing a visitor list in the
  API process.
- **A real nested-transaction smell fixed before it mattered:** the readiness check needs the same
  VAPID-ensure logic `/push/config` uses, but the exported function opened its own transaction — calling it
  from inside the campaign's own transaction would have let VAPID creation commit separately even if
  campaign creation then failed. Split into `ensureVapidKeysOn(client, ...)` (composes with a caller's
  transaction) and a thin wrapper, the same `...On(client, ...)` convention `campaigns.ts` already uses for
  this exact reason.
- **A real test-isolation bug found while writing these tests, not shipped:** several new tests, and two
  pre-existing ones in the 7c dispatch suite, asserted on `runPushDispatch()`'s aggregate stats — correct
  only when nothing else in the shared Postgres database has due work at that instant, which stops being
  true once two dispatch-touching test files run in the same process and each other's queued-but-undispatched
  leftovers get legitimately swept together. Every dispatch-related test now asserts its own row's status
  (or a mock's own call count) instead.
- **Deliberately not in this phase:** a consent pre-filter at audience-build time (dispatch's own
  revalidation is already authoritative — this just means a since-withdrawn subscriber's send is queued then
  correctly refused at send time, not skipped earlier); pause/resume (cancel only); timezone-aware scheduling
  math (`timezone` is stored for display, `scheduledAt` must be an absolute timestamp); `push_clicked` (still
  deferred from 7c, now paired with 7e where there's a dashboard to show its numbers on).
- **Tests:** 6 unit tests for the audience rule parser/compiler, 13 new integration tests
  (`engageWebsitePushCampaigns.integration.test.ts`) covering the default audience, every rule type's actual
  filtering against real seeded visitors/events, `and` composition, a refused cross-origin destination, a
  refused campaign when the policy no longer lists `website_marketing`, idempotent creation, list/detail with
  live send counts and tenant isolation, cancel leaving an accepted send alone, and a full create-then-dispatch
  round trip. All of 7a-7d's test files pass together (71 tests). Full server suite: 2659/2666 — the one
  failure is the already-diagnosed `engageOps` restore-check timeout, unrelated to this phase. Server
  typecheck clean.
- **Local only:** no migration this session — pure application code on top of 7a-7c's existing tables.
- **Next:** 7e (the campaign builder + reporting dashboard UI, reusing Phase 6d's chart/KPI patterns).
- **Blockers:** none.

## 2026-11-30 · Website push notifications, Phase 7c (delivery)
- **Done:** VAPID-signed delivery. Migration 151: `engage.website_push_campaigns` (full schema per the
  architecture doc, no CRUD API yet — that's 7d) and `engage.website_push_sends` (the per-recipient ledger),
  plus `engage.website_push_dispatch_work`, a work-list function in the same shape as
  `website_events_rollup_work`. `server/src/engage/website/pushDispatch.ts`: a pg-boss job, every minute,
  that claims due sends per organization with ordinary `FOR UPDATE SKIP LOCKED` (not messaging's
  cross-tenant `claim_message` — push has no send-gate concept to check against), decrypts the subscription,
  sends via `web-push`, classifies the result, and writes a `push_delivered` row into `engage.website_events`
  on acceptance (dedup-keyed through `website_event_keys` like every other events writer).
- **A real design gap in 7a, fixed here:** send-time consent revalidation needs the subscribing
  clientConsentId, which 7a's subscribe endpoint received but never stored on the row. Added
  `client_consent_id` to `website_push_subscriptions` and had `/push/subscribe` store it on every
  (re)subscribe, so dispatch always rereads live consent and subscription status, never a snapshot from
  queue time — the spec's own "revalidate eligibility at send time" requirement.
- **A real correctness bug caught before it shipped:** processing several sends for one organization inside
  a single transaction meant one throwing send would roll back every sibling already finished in that tick —
  including one whose push the external service had *already accepted*, which would have sent it again on
  retry. Fixed with a savepoint per send; a failure now only undoes that send's own writes, leaving it
  claimed for lease-expiry recovery (the same crash recovery `dispatch.ts` already relies on) instead of
  erasing a sibling's real outcome.
- **Error classification follows the Web Push protocol's own signals:** `404`/`410` invalidates the
  subscription immediately (no retry — the protocol's own "this will never work again"); `429`/`5xx` retry
  with doubling backoff, honoring a `Retry-After` header when given one; anything else, including a bug that
  isn't even a `WebPushError`, is normalized to a transient retry rather than an uncaught exception.
- **Scope cut, documented not dropped:** `push_clicked` was named for this phase in the session-split table,
  and a clean design exists (a per-send HMAC token in the notification payload, verified by a new
  site-key-free endpoint, since the server never holds a tenant's plaintext site key to give back to the
  service worker) — but it needs its own CORS exception and its own tests, and rushing new public auth
  surface in alongside the delivery engine was the wrong trade. See the architecture doc §14b/§15.
- **Tests:** 9 new integration tests (`engageWebsitePushDispatch.integration.test.ts`): a full accepted
  send with the exact VAPID/payload details asserted and the `push_delivered` event verified, consent
  withdrawn before send, subscription no longer active, a 410 invalidating the subscription, a 429 honoring
  `Retry-After`, a 500 retried then exhausted, an unexpected non-`WebPushError` failure normalized to a
  retry without blocking a sibling send, idempotent re-runs, and tenant isolation. `engageIsolation` and
  `engageImportLint` extended and green. Full server suite: 2639/2647 — the two failures are the
  already-diagnosed `engageOps` restore-check timeout and (newly checked this session, confirmed by an
  isolated re-run passing 7/7) a one-off contention-induced failure in `engageWebsiteEventsRollup`, neither
  touching anything this phase changed. Server typecheck clean.
- **Not done:** `push_clicked`, and all of 7d (campaign CRUD, scheduling, the audience compiler).
- **Local only:** migration 151 applied only to local `engage_scratch`. No SDK or client change this session.
- **Next:** 7d (campaign CRUD, scheduling, the visitor/event audience compiler, reusing this phase's own
  consent/subscription revalidation at send time).
- **Blockers:** none.

## 2026-11-30 · Website push notifications, Phase 7b (SDK + service worker)
- **Done:** The browser side of push, per the architecture doc's 7a-7f split. Three new, awaitable SDK
  commands — `Messign('pushSubscribe' | 'pushUnsubscribe' | 'pushStatus', { onResult })` — the first commands
  in this SDK whose result a host page can react to (a live callback carried through the in-memory command
  queue, not a new transport); every other command stays fire-and-forget. `pushSubscribe` reuses the exact
  cached-policy and consent/visitor storage reads `track`/`page` already use, so a subscription is exactly as
  consent-gated as an event, just against `website_marketing` specifically — and, like every other command,
  nothing in this SDK ever calls `Notification.requestPermission()` or registers the service worker on its
  own; only an explicit `pushSubscribe` call from the host page's own user action does (proven by a test, not
  assumed). A new standalone file, `sdk/src/push-worker.ts`, built as its own entry point
  (`client/public/sdk/v1/push-sw.js`, unhashed — unlike the main runtime, this one is downloaded and hosted
  on the *tenant's own* origin, a Web Push platform requirement, not a design choice): `install`/`activate`,
  `push` → `showNotification`, `notificationclick` → focus an existing tab or open one, same-origin
  destinations only. A new `sdk/src/pushSupport.ts` (browser/platform detection, unit-tested on its own):
  Chrome/Edge/Firefox/Safari-macOS get the standard Push API directly; Safari on iOS/iPadOS reports
  `needs_home_screen_install` until the site has actually been added to the Home Screen, matching Apple's own
  published behavior, checked against current sources rather than assumed from memory.
- **A real TypeScript/lib conflict, not a code bug:** a service worker's global scope (`ServiceWorkerGlobalScope`,
  `self.registration`, `self.clients`, …) and the DOM lib the rest of the SDK needs are mutually exclusive in
  one TypeScript program. Gave `push-worker.ts` its own `tsconfig.worker.json` (`lib: ["ES2020", "WebWorker"]`,
  excluded from the main `tsconfig.json`), and made the file a module (`export {}`) so its own `declare const
  self: ServiceWorkerGlobalScope` shadows the ambient global instead of conflicting with it. `sdk/package.json`'s
  `type-check` now runs both configs.
- **Two existing guard tests were deliberately loosened, not broken:** `loader.test.ts` and `visitor.test.ts`
  used to assert the built runtime bundle contained neither `requestPermission` nor `serviceWorker` at all —
  true before this phase, now obsolete by design. Replaced with the real property those checks were a proxy
  for: a dormant counter the harness already had (`probes.register`/`probes.permission`) is now asserted at
  zero after `init`/`enroll`/`visitor`, in `push.test.ts`'s first test, which is a stronger guarantee than a
  string search ever was.
- **Scope cut, written down rather than silently skipped:** `pushsubscriptionchange` renewal and
  click-analytics (`push_clicked` into `website_events`) both need the service worker to carry credentials it
  has no clean way to reach yet (IndexedDB caching from the main thread is the obvious answer) — building
  that now would be speculative with no real send pipeline to test it against. Not a correctness gap: 7c's
  planned delivery loop already treats a `410`/`404` from the push service as authoritative, so a missed
  proactive renewal just means the next send attempt cleans it up. See the architecture doc §14a.
- **Tests:** 9 new `pushSupport.test.ts` tests (Chrome/Firefox/Safari-macOS supported directly, iOS Safari
  needs-home-screen vs. already-standalone via both the legacy flag and the `display-mode` media query, Chrome
  on iOS still has no path to push, the VAPID key base64url decode). 13 new `push.test.ts` tests against the
  actual built bundle via jsdom (stubbed `navigator.serviceWorker`/`Notification`/`PushManager`): never fires
  permission/registration from boot, a full subscribe round trip with the exact posted body asserted, skips
  re-subscribing when already subscribed, refuses without marketing consent or without a visitor, denied
  permission never reaches the server, unsupported browsers, a thrown registration error still resolves to a
  clean `'error'` outcome (never an unhandled rejection), unsubscribe (idempotent-shaped, posts the right
  body) and its not-subscribed case, status with and without an existing subscription, and a build-artifact
  smoke test on `push-sw.js` itself. Full SDK suite: 108/108. `sdk`, `server`, `client` typecheck clean
  (`sdk`'s `type-check` now two `tsc` invocations). SDK runtime bundle: 60,148 bytes / 15,823 gzipped (up from
  52,656 before `pushSubscribe`/`pushUnsubscribe`/`pushStatus` existed); the new `push-sw.js`: 1,562 bytes /
  724 gzipped.
- **Not done:** no backend delivery, no campaign/audience code, no `pushsubscriptionchange` renewal, no
  click-analytics event — those are 7c/7d.
- **Local only:** no migration, no server change at all this session — pure `sdk`/`client` build addition.
- **Next:** 7c (VAPID-signed delivery via `web-push`, the claim-lease dispatch job, `push_delivered`/
  `push_clicked` events into `website_events`).
- **Blockers:** none.

## 2026-11-30 · Website push notifications, Phase 7a (subscription backend)
- **Done:** The subscription-lifecycle backend from the architecture doc's session split. Migration 150: `engage.website_push_vapid_keys` (one key pair per installation, generated lazily on first `GET /push/config` and stored via the existing channel-credential envelope (`encryptSecrets`/`decryptSecrets`, `crypto.ts`, ADR-006) — the installation id stands in for an account id, no new crypto needed there) and `engage.website_push_subscriptions` (one row per browser subscription, keyed to a visitor like the architecture doc specifies, not a profile). A new single-layer seal in `crypto.ts` (`encryptPushSubscription`/`decryptPushSubscription`), the same shape as the existing visitor-recovery binding, bound to `(organization, installation, visitor)` so a ciphertext moved to another row never opens. Four public endpoints under `/api/engage/website/v1/push/`: `GET config` (the installation's VAPID public key), `POST subscribe`, `POST unsubscribe`, `POST status` — all site-key + Origin authed, same machinery as `/events`. `web-push@4.0.0` added as a dependency (the established Node Web Push/VAPID library).
- **Enforced per the architecture doc:** a subscribe requires both a valid, non-revoked visitor *and* `categoryGranted(..., 'website_marketing')` — unlike `track`/`page`, a push subscription can't degrade to "no visitor," since the visitor is what makes it revocable later. The push endpoint itself is validated against an SSRF allowlist (only known push-service hostnames — `*.googleapis.com`, Mozilla's update host, `*.push.apple.com`, WNS) before the server ever stores it, let alone calls it (7c). Unsubscribe is the one endpoint that skips the installation-active/verification gate on purpose — stopping delivery has to keep working even while an installation is disabled, the same reasoning consent withdrawal already follows — and is idempotent and visitor-scoped (one visitor can never revoke another's subscription). `status` re-reads live consent rather than any cached eligibility flag.
- **A real bug caught by this session's own install script, not by review:** `import webpush from 'web-push'` type-checks clean (the package's types declare a default export) but is `undefined` at runtime under this project's `tsx`/ESM execution — confirmed by direct repro. Fixed by importing it as `import * as webpush from 'web-push'`, which is also what the production server would have hit the first time `/push/config` was ever called, since nothing in a type-check catches a CJS/ESM interop gap like this.
- **Tests:** 18 new integration tests (`engageWebsitePush.integration.test.ts`): VAPID key stability and per-installation uniqueness, a subscribe accepted and verified round-trip through the encryption (decrypt the stored row and compare), consent-denied, unknown-visitor, SSRF-rejected endpoint, stale policy version, re-subscribing the same endpoint upserting instead of duplicating, the daily quota, unsubscribe (idempotent, cross-visitor-safe, works while disabled), status (eligible vs. subscribed as independent facts, including after a withdrawal), tenant isolation, and bad site key/origin. Extended `engageIsolation.integration.test.ts` (seeders for the two new tables, the route-auth-walk allowlist for the four new public routes) and `helpers/seeders.ts`. Full server suite: 2630/2638 — the two failures are the already-diagnosed `engageOps` restore-check timeout (pre-existing, resource contention) and a one-off timeout on the unrelated 100k-profile import load test; neither touches anything this session changed. Server typecheck clean.
- **Not done:** no SDK, no service worker, no delivery (sending), no campaign or audience code — those are 7b-7f per the architecture doc's split, not started here.
- **Local only:** migration 150 applied only to local `engage_scratch`. Production untouched. Branch `feat/website-push-subscriptions` is committed locally but **not pushed** — `git push` is currently refused by this session's own permission classifier regardless of branch; pushing and opening the PR needs Hamza's action (or granting the permission).
- **Next:** 7b (SDK commands + service worker + browser-compatibility detection), once this is pushed, reviewed and merged.
- **Blockers:** `git push` is blocked for this session (see above) — nothing else.

## 2026-11-30 · Website push notifications, Phase 7 architecture audit
- **Done:** A full spec for Phase 7 (browser Web Push: subscriptions, campaigns, audience targeting, delivery, analytics) was given, with its own gate: "do not start implementation until the architecture is understood." Verified prerequisites first against the actual repo (not prior reports) — PR #95 and #96-#99 (Phases 1-5, 6a-6d) all merged to `main`. Audited the current SDK (zero push/service-worker code today), the consent/visitor contracts, the events pipeline, the messaging core (`ChannelAdapter`, the messages ledger, the send gate, the claim-lease dispatch loop), the campaign stack (WP-38), the job queue, the encryption binding pattern, and the dashboard UI conventions. Wrote `docs/engagement-platform/website-push-architecture.md` covering all 12 requested architecture areas plus a proposed 6-session split (7a-7f).
- **The central finding:** the existing campaign/messaging stack is profile-scoped (`CreateMessageInput.profileId` is required; the campaign audience compiler queries `engage.profiles`/order history). A push subscription belongs to an anonymous website visitor, not a profile — the same distinction Phase 6a already drew for events vs. the CRM events table. Phase 7 needs its own parallel system borrowing the messaging core's *patterns* (adapter boundary, ledger status machine, claim-lease dispatch), not its tables.
- **A direct correction to the spec:** it asked for "existing BullMQ infrastructure." BullMQ is not on `engageImportLint.test.ts`'s allowlist (ADR-002) and is used only by unrelated legacy Company-OS finance schedulers; every engage job (events rollup, visitor retention) already runs on pg-boss (`services/jobQueue.ts`), which is what Phase 7's delivery worker will use too.
- **Decisions made (recommendations, all accepted):** VAPID keys per installation, not platform-wide; no approval step for campaign creation (mirrors the WP-38 one-off campaign); the tenant hosting one extra static file (the service worker) at their own origin is an accepted onboarding requirement (a Web Push platform constraint, not a design choice); push delivery/click events feed into `engage.website_events` so they show up in the Phase 6d dashboard automatically, rather than a separate push-only analytics table. Still open, not blocking: the retention window for revoked subscriptions/completed campaign ledgers (ties to WP-35 once scheduled).
- **Not done:** no code, dependency, or migration for Phase 7 yet — this was the audit only, per the spec's own gate.
- **Local only:** nothing applied anywhere; this session wrote documentation only.
- **Next:** 7a (subscription data model + backend API: subscribe/unsubscribe/status, consent+permission enforcement, SSRF/endpoint validation, quotas).
- **Blockers:** none.

## 2026-11-30 · Website events, Phase 6d (dashboard UI)
- **Done:** The admin dashboard tab for one installation's events, closing out the Website Events track (6a-6d). `client/src/engage/WebsiteAnalytics.tsx`, a third area on the existing Website tab (`WebsiteView.tsx`, alongside Visitors and Consent policies — same per-installation selection pattern as Consent), reading only the Phase 6c stats endpoint. Explicitly asked for this one to be dynamic and polished, so it leans on the two animation/chart libraries already in `client`'s dependencies (`framer-motion`, `recharts` — no new dependency added): KPI cards (total events, visitor activity, active days, top event) with an animated count-up and a period-over-period delta badge (a second query for the equal-length prior period, computed client-side — no new endpoint); a date-range picker (7/14/30/90-day presets with a sliding-pill indicator, plus a custom range validated client-side against the server's own 92-day cap before it ever sends a request); a stacked multi-series chart (area/bar/line, toggleable) with gradient fills, a custom tooltip, and an interactive legend that toggles series visibility; a ranked top-events panel with animated share bars. Event types beyond the top 7 by volume collapse into an "Other" bucket so the legend and chart stay readable. Respects `prefers-reduced-motion` (skips the entrance/count-up animation, not just shortens it).
- **Honest framing on one KPI:** "Visitor activity" is a sum of each event type's own unique-visitor count for the day, not a true deduplicated unique-visitor figure (the rollup table doesn't carry a cross-event-type unique set) — labelled "Summed across event types" on the card itself rather than calling it "unique visitors."
- **Tests:** 8 new RTL tests (`WebsiteAnalytics.test.tsx`): the installation-picker prompt, KPI/top-events math against known fixture totals, preset-range refetching, custom-range validation (rejects an inverted range and one over 92 days before sending it, accepts a valid one), legend toggling down to the "all hidden" state, chart-type switching, the no-data empty state, and an error-then-retry. Existing `WebsiteVisitors.test.tsx` (11) and `ConsentPolicy.test.tsx` (16) still pass unchanged. Client typecheck clean.
- **Not verified live in a browser this session:** clicking through the real API in a running server hit a local dev-login mismatch unrelated to this feature (the already-running local client's session didn't authenticate against a freshly provisioned local-DB test tenant) — chose not to keep digging into unfamiliar legacy-schema internals to force it. Confidence instead comes from the component tests exercising the real API response shape end to end, plus Phase 6c's own real-Postgres integration tests for the endpoint this reads. Worth a real click-through next time someone has a working local login handy.
- **Local only:** no migration, no schema change — pure client addition against the existing 6c endpoint.
- **Next:** none proposed; this closes the Website Events track (6a-6d) unless real usage surfaces a gap.
- **Blockers:** none.

## 2026-11-30 · Website events, Phase 6c (rollup + stats API)
- **Done:** The backend half of 6c — the hourly analytics rollup and the admin stats API. Dashboard UI deliberately not started here; see below. A new table, `engage.website_event_daily_stats` (migration 149), one row per `(installation, day, event name)`, read by the dashboard and written only by the rollup job. The rollup (`server/src/engage/website/eventsRollup.ts`, `engage/website-events-rollup` cron, hourly) recomputes rather than increments: a `SECURITY DEFINER` work-list function (`website_events_rollup_work`, same shape as `visitor_retention_work`) finds which tenants have anything newly **received** in the last two hours, then for each one, finds which `(installation, day, name)` buckets that activity touched and fully recounts each one from every matching row, upserting it. Using `received_at` rather than `occurred_at` to detect "touched" matters: a late or retried submission dated for yesterday still needs its bucket recounted even though yesterday itself isn't "recent" — the original architecture doc's "finalize yesterday once" step turned out to be unnecessary once the detection is based on receipt time instead of event time; recomputing is naturally idempotent (a re-run with nothing newly received finds nothing to touch) and self-correcting (it can never miss a late arrival for lack of a separate finalize step). One organization's rollup failing doesn't stop the others — the loop finishes every tenant first, then raises, matching `runVisitorRetention`'s own contract exactly.
- **Admin API:** `GET /api/engage/website/installations/:id/events/stats?from=&to=`, admin-only, defaulting to the last 30 days and refusing a range over 92 days. Reads only the rollup table, never raw events.
- **A real, pre-existing-pattern bug found and fixed on the way:** the stats endpoint's first draft read a `DATE` column back with `.toISOString().slice(0, 10)`, which rolls the day backward by one whenever the server's local offset is positive (`node-pg` returns `DATE` as a JS `Date` at **local** midnight, not UTC) — confirmed by running the actual query against local Postgres (session time zone `Europe/Istanbul`): a row stored for the correct UTC day came back one day early. This exact bug, and its fix, already existed once in this codebase (`toDateOnly` in `dal/marketing/content.ts`, from the November 25 calendar-date fixes) but was never pulled out where a second caller could reuse it. Moved it to `server/src/utils/dateOnly.ts` (content.ts now imports and re-exports it, so nothing else changes) specifically so `eventsStats.ts` doesn't have to import the marketing DAL to get it — that import would have pulled in the legacy DB pool at module scope, which the engage integration suite can't tolerate before its fixture gets to redirect `DATABASE_URL` to the scratch database (confirmed: importing it that way broke every test in the file with "Legacy pool does not point at ENGAGE_TEST_ADMIN_URL").
- **Tests:** 7 new integration tests (`engageWebsiteEventsRollup.integration.test.ts`): correct per-day/per-name aggregation with a distinct-visitor count, idempotent re-runs, a backdated/late-arriving event still recounting its bucket, one tenant's rollup failure not blocking another's (and still being reported), tenant isolation on both the rollup and the read API, and the stats endpoint's date-range defaults/validation/cap. Plus the existing `toDateOnly` tests (`contentDates.test.ts`, 5/5, unaffected by the move). Full engage suite and server typecheck to follow before committing.
- **Not done:** the admin dashboard tab (charts, date picker, period-over-period comparison) — this turned out to be worth its own session rather than bundling it into 6c as originally proposed, consistent with how every other phase this track has been sized. Proposing it as 6d.
- **Local only:** migration 149 applied only to local `engage_scratch`. Production untouched.
- **Next:** 6d (the dashboard tab).
- **Blockers:** none.

## 2026-11-30 · Website events, Phase 6b (SDK)
- **Done:** `Messign('track', { name, properties? })` and `Messign('page', { properties? })` (`sdk/src/runtime.ts`), following the `visitor`/`consent`/`consentBanner` convention exactly: ignored before `init`, never fired automatically by `init`/`enroll`/the loader. `page` is sugar for `track` with `name: 'page_view'` and `url`/`referrer`/`title` filled in, merged with any caller-supplied properties. The consent check happens once, at enqueue time, against the same `fetchPolicy`/`readConsentSlot`/`alignConsent` the banner already uses (policy fetched once per page load and cached, not refetched per `track` call); an event whose category — or essential — isn't currently granted is dropped silently, client-side, as a courtesy that avoids a network call the server would refuse anyway, never as the actual authorization (`server/src/engage/website/events.ts`, Phase 6a, still re-checks both independently). Accepted events queue in memory and flush as a batch: debounced by a short timer so several `track` calls in the same tick become one request, and flushed immediately (bypassing the timer) on `pagehide` or when the tab becomes hidden, using `fetch`'s `keepalive` rather than a separate `sendBeacon` path (simpler, and `sendBeacon` can't carry a response to parse anyway). A batch only ever holds events sharing one `(clientConsentId, policyVersion)` pair — events enqueued after a consent change wait for their own, later flush. A transient failure (network, timeout, 429, 503) requeues the batch for the next flush, bounded by a max queue size; a `409 stale_policy` drops that batch and invalidates the cached policy so the next `track` call fetches the current one. `classifyEvent(name)` always returns `'analytics'` for the standard taxonomy (no per-name table to keep in sync with the server, since the server never infers category from name — see Phase 6a's own note on why that boundary is explicit-category, not inferred) — `personalization`/`website_marketing` are reached only by an explicit `category` on `Messign('track', ...)`, for a tenant's own custom events.
- **Quality follow-through:** extended `engageWebsiteCategoriesSync.test.ts` (the Phase 6a drift guard) to also check the event-name regex and the max-properties size stay identical between `sdk/src/schema.ts` and `server/src/engage/website/events.ts` — the same kind of independently-declared, cross-package constant Phase 6a already guarded, now with two more instances.
- **Tests:** 11 new SDK tests (`sdk/src/tracking.test.ts`, against the actual built bundle via jsdom): dropped with no consent decision, a granted event's exact wire shape, an explicitly-denied category, a malformed command ignored, batching multiple calls into one request, `page`'s merged properties, never calling the visitor endpoint, attaching a stored visitor token, stale-policy recovery, and an immediate flush on `pagehide`. Plus the 2 new sync-guard tests above. 87/87 SDK tests, clean typecheck across `sdk`/`server`/`client`.
- **SDK bundle:** 52,656 bytes / 14,187 bytes gzipped (production build), up from ~47.5 KB before `track`/`page` existed.
- **Not done:** the analytics rollup + dashboard (6c) is its own session, deliberately not started here.
- **Next:** 6c (hourly rollup job, `engage.website_event_daily_stats`, the admin dashboard tab).
- **Blockers:** none.

## 2026-11-29 · Website events, Phase 6a (ingestion)
- **Done:** Phase 6 ("Website Events & Analytics") had no written spec, and auditing the existing code showed it is really 2-3 session-sized pieces, not one (`docs/engagement-platform/website-events-architecture.md`, written and reviewed before any code). This session is the first slice: ingestion only. A new table, `engage.website_events` (partitioned by `occurred_at`, same monthly scheme and accepted window as `engage.events`, its own `ensure_website_event_partition` function, migration 148) — not a `profile_id` row in `engage.events`, which stays untouched: an anonymous website visitor is not a CRM profile. `POST /api/engage/website/v1/events` (`server/src/engage/website/events.ts`) accepts a batch of up to 20 events, reusing the exact site-key/Origin/CORS/rate-limit machinery `resolve`/`visitors`/`consent` already have. The wire format carries an explicit `category` per event rather than the server inferring one from `name`: a name-to-category taxonomy is a client-side convenience for a later SDK phase, not a server trust boundary, since a page that controls which `name` to send could equally pick whichever name a derived mapping would call "granted." The server re-checks consent itself regardless: a new `categoryGranted` check (`consent.ts`) requires **both** the submitted category **and** essential to currently be `granted` at the published policy version — essential must be checked too, because withdrawing it means "stop remembering anything about this browser for this site," and a category's own row in the consent ledger is a historical entry, not a live cache that withdrawal retroactively clears. Per-event outcomes (so a batch can partially succeed), idempotent dedup (`website_event_keys`, a savepoint-protected insert race like `visitors.ts` already uses), an all-or-nothing daily quota reservation per batch, and a visitor token that degrades to "no visitor" rather than failing the request when it's missing, unknown, or withdrawn (identity is attribution metadata here, not what authorizes the event). The partition-maintenance job now also keeps `website_events`'s next two days ready ahead of time.
- **Quality fix taken on along the way (your call: "choose the quality side"):** the four consent categories were already defined independently three times (`sdk/src/cache.ts`, `sdk/src/schema.ts`, `sdk/src/banner.ts`) before this session; a true shared module isn't possible without new cross-package build infrastructure (`server/tsconfig.json`'s `rootDir` would reject a cross-package import at `tsc` build time, and a new shared workspace for four strings would be more ceremony than it's worth at this scale). Added a guard test instead (`engageWebsiteCategoriesSync.test.ts`) that reads the SDK sources as plain text and fails if any copy drifts from the server's own list — real protection without new packaging.
- **Found by the project's own adversarial suites, fixed, not worked around:** the isolation suite's SECURITY DEFINER allowlist correctly flagged the new `ensure_website_event_partition` function until reviewed and added; its route-auth-middleware walk correctly flagged the new `/events` route until added to the explicit "authenticates itself with a site key" list; its generic per-table seeder check correctly required `website_events`/`website_event_keys` seeders before passing.
- **Tests:** 13 new integration tests (`engageWebsiteEvents.integration.test.ts`): accepted/denied/unset/withdrawn consent, a stale policy version, no published policy, independent per-event batch outcomes, idempotent replay, visitor attachment and graceful degradation, batch/name/timestamp validation, quota exhaustion, tenant isolation, and bad/missing site keys. Plus the 2 extended partition tests and the 4 category-sync tests above. `sdk`, `server`, and `client` typecheck clean. Full engage suite: 1447/1447 against real Postgres (`engage_scratch`).
- **Not done:** the SDK (`Messign('track')`/`Messign('page')`) and the analytics rollup + dashboard are their own sessions (6b, 6c in the architecture doc), deliberately not started here.
- **Local only:** migration 148 was applied only to local `engage_scratch`. Production was not touched.
- **Next:** 6b (SDK) or 6c (rollup + dashboard) — your call on order, since 6b has no downstream dependency on 6c.
- **Blockers:** none.

## 2026-11-29 · Website consent preferences, Phase 5 (public consent banner)
- **Done:** The Phase 1-4 work (database, backend API, SDK visitor/consent commands, admin UI) had accumulated uncommitted on `fix/messign-sharp-sign`, an unrelated branch, and was never committed. Recovered it onto a fresh branch, `feat/website-consent-banner`, cut from `main`. The recovery surfaced that `main` had independently gained an earlier SDK snapshot (loader + resolve only, no visitor or consent commands); the Cursor copy's `runtime.ts`, `ids.ts`, `cache.ts`, and `schema.ts` are the newer, complete versions and are what is now committed. The public consent banner and preferences center are built as plain DOM inside the SDK bundle (`sdk/src/banner.ts`), in a Shadow DOM root, with no second consent state: every read goes through the same `fetchPolicy`/`readConsentSlot`/`alignConsent` the runtime already had, and every write goes through the existing `consent` command (`runConsentCommand`, an awaitable wrapper around the same `consentTurn` the queue-driven command already used). A new explicit command, `Messign('consentBanner', options?)`, mounts it; `init`, `enroll`, and `visitor` still never touch it. The banner shows Accept all / Reject non-essential / Preferences when there is no valid decision for the current policy version, and collapses to a small persistent control (a floating button) once one exists, matching admin's own category wording (`ConsentPolicyView.tsx`). Essential is never silently granted or denied: "Accept all" and "Reject non-essential" both grant it (disclosed in the preferences copy — remembering anything requires it), and a separate, explicit "decline essential" path in Preferences persists nothing and sends no request, matching the backend's existing semantics exactly. Withdrawal, policy-version changes, and the storage-unavailable state all reuse the existing contract with no new backend code. Options: `placement`, `theme`, `accent` (validated hex), `compact`, `persistentControl`.
- **Found and fixed during live browser verification (not caught by the jsdom suite):** (1) the FAB icon used `innerHTML`, which the SDK's own build guard forbids — replaced with DOM `createElementNS` calls. (2) The preferences dialog's CSS custom properties (`--ms-bg`, `--ms-fg`, `--ms-accent`, etc.) were declared on `.ms-root`, but the dialog overlay is a sibling of `.ms-root` in the shadow tree, not a descendant, so the dialog rendered with a transparent background over live page content. Moved the variables to `:host`, which both branches inherit from. (3) The banner bar stayed visible, interactive, and in the accessibility tree behind the open preferences dialog; it is now hidden and `aria-hidden` while the dialog is open.
- **Verified live:** a local Postgres `engage_scratch` (already migrated to 147 from earlier Cursor sessions) with a fresh test tenant, installation, site key, and published policy, served through the real server (`PRODUCT_SURFACE=all` was required for `/api/engage` to mount at all — the project's default `workspace` surface does not mount engage routes, which is also why an earlier attempt 404'd). The built-in Claude browser pane could not reach a second loopback port from a page's own `fetch` (a sandbox limit, confirmed symmetric in both directions and unrelated to the server); the same flow in the user's real Chrome, through the actual loader and built runtime, round-tripped for real: resolve, the banner rendering, Accept all/Reject/Preferences, a save recorded in `website_consent_events`, an explicit `Messign('visitor')` issuing a real `website_visitors` row, a withdrawal that set `storage_withdrawn_at` and removed the local token (confirmed: the stored record carries no `visitorToken` or `creationId`), and a reload asking again afterward. Escape closed the dialog without a network call. Tenant policy text containing `<img onerror=...>` rendered as literal text (verified in the jsdom suite as well) and never executed.
- **SDK bundle:** 47,510 bytes / 12,863 bytes gzipped (production build), up from roughly 6.6 KB before visitor, consent, and the banner existed. No source maps, consistent with the existing build guard.
- **Tests:** 76 SDK tests (62 existing + 14 new, in `sdk/src/banner.test.ts`, against the actual built bundle via jsdom — initial states, accept/reject/save, essential denial persisting nothing, withdrawal, Escape-without-saving, and the hostile-markup check); `sdk`, `server`, and `client` typecheck clean. 1,428 of 1,429 server tests pass against real Postgres (`engage_scratch`); the one failure (`engageJourneyAnalytics.integration.test.ts`, a missing `engage.events` partition for the test's date range) is pre-existing and unrelated to website consent — a local partition-maintenance gap, not touched by this session.
- **Not done:** the full accessibility pass is semantic-markup-only (real `<button>`/`<input>`, `role="dialog"`, `aria-modal`, `aria-label`, Escape, a working focus trap and restore, all confirmed by hand and by Chrome's own focus/hit-testing) — no automated screen-reader pass, since this session's tools do not traverse open Shadow DOM for a screen-reader-equivalent check. No visual theme builder, matching the spec. Browser verification used a throwaway local tenant and installation with the installation's verification bypassed by direct SQL (the same convention `engageWebsiteConsentApi.integration.test.ts` already uses), not a completed DNS/file verification walkthrough.
- **Local only:** `engage_scratch` on `127.0.0.1:5432`. Production was not read, migrated, or deployed to. A new local-only `.claude/launch.json` entry (`messign-server-local-db`) points the server at this database and sets `PRODUCT_SURFACE=all`.
- **Next:** Phase 6 (Website Events & Analytics) waits for approval, as the Phase 5 spec requires. Within Phase 5 itself, worth a look next session: a full verification-walkthrough (DNS/file challenge, not the SQL bypass), and a real screen-reader pass.
- **Blockers:** none for this phase.

## 2026-11-27 · Public site logo
- **Done:** The public site mark is Dora's paper plane with the face left off. Header and the Engage sample use that mark. No server change and no migration.
- **Next:** Consent preferences are not started.
- **Blockers:** none.

## 2026-11-27 · Website consent preferences, Phase 4 (policy admin UI)
- **Done:** Tenant admins can draft, save, and publish a website consent policy from the existing Website section. Members do not see the controls. The policy API does not return a consent-subject count, so the screen says that instead of inventing one. No banner, no migration, no production change. Visitor issuance was not turned on.
- **Next:** Phase 5, the public consent banner and preferences center, waits for approval.
- **Blockers:** none for this admin UI. The open local marketing tab showed an internal server error and the company tour, and the local API was not running, so the Website screen was not clicked through in the browser.

## 2026-11-27 · Website consent preferences, Phase 3 receipt check
- **Done:** Visitor creation now requires the receipt's own essential grant, not only the subject's current state. An analytics receipt is `403 consent_required` and leaves no visitor, link, or quota. Checked on local `engage_scratch` only. Issuance stays off.
- **Next:** The consent banner and admin policy UI wait for approval.
- **Blockers:** none.

## 2026-11-27 · Website consent preferences, Phase 3 (SDK and visitor gate)
- **Done:** The website SDK can read a published policy, store a consent subject, and submit decisions. `Messign('visitor')` sends a receipt only when a policy is published. Essential withdrawal clears the local token first and sets `storage_withdrawn_at` in the same transaction as the consent event. Migration 147 was applied only to local `engage_scratch`. No banner, no admin UI, no production change. Visitor issuance stays off.
- **Next:** The consent banner and admin policy UI wait for approval.
- **Blockers:** none for this gate.

## 2026-11-27 · Website consent preferences, Phase 2 (backend API)
- **Done:** Public policy read and consent submission, plus tenant-admin draft and publish, on local `engage_scratch` only. Migration 146 stores the submission payload hash so a repeated request id returns the original receipt and a changed payload is rejected. No SDK, banner, or production change. Visitor issuance stays off.
- **Next:** SDK integration waits for approval.
- **Blockers:** none for the API.

## 2026-11-27 · Website consent preferences, Phase 1 hardening
- **Done:** Migration `145_engage_website_consent_hardening.sql` closes two gaps on local `engage_scratch` only. A published policy can be retired only by `publish_website_consent_policy`, and a consent link cannot be detached or rebound by the application role. Deleting the visitor still nulls `visitor_id`. No API, SDK, or production change.
- **Next:** Phase 2, the consent backend API, waits for approval.
- **Blockers:** none for this hardening.

## 2026-11-27 · Website consent preferences, Phase 1 (database)
- **Done:** Migration `144_engage_website_consent.sql` adds the four website consent tables and `storage_withdrawn_at` on `engage.website_visitors`. It was applied only to local `engage_scratch` on `127.0.0.1` through `npm run db:migrate:local`. No API, SDK, banner, or retention-code change. Production was not migrated. `WEBSITE_VISITOR_ISSUANCE` was not turned on.
- **Next:** Phase 2 waits for approval. It is not the public consent API yet.
- **Blockers:** none for the schema. Consent retention duration and banner copy stay open.

## 2026-11-27 · Public marketing site at `/`
- **Done:** `/` is the public Messign homepage. Login stays at `/login`. After sign-in, and from the admin “back” link, the workspace opens at `/dashboard` (engage sessions still continue to `/marketing`). SDK rewrite and `/sdk/` files were not changed. No migration, no deploy.
- **Next:** Consent preferences are not started.
- **Blockers:** none for this page. A local API was not running, so a signed-in workspace pass was not repeated in the browser.

## 2026-11-26 · Website visitors, Session 3.4 (local validation)
- **Done:** Local migration now requires `MESSIGN_MIGRATE_LOCAL=1` and a loopback `DATABASE_MIGRATE_URL`. It does not fall through to the production URLs. `npm run db:migrate` is unchanged. Migrations 142 and 143 were applied only to local `engage_scratch` on `127.0.0.1`. The visitor lifecycle, admin Website tab, and RLS checks ran against that database. Production was not contacted.
- **Next:** Consent preferences are not started. Staging still needs approval before any hosted environment is created.
- **Blockers:** none for local validation. No isolated staging environment.

## 2026-11-26 · Website visitors, Session 3.4 (staging audit)
- **Done:** Checked Railway, Vercel, GitHub, the SDK build, and the local env files. There is no isolated staging environment. The only hosted database wired in `server/.env` is the production Railway database. No migration was run, nothing was deployed, and visitor issuance was not turned on.
- **Next:** Staging setup needs approval before any database, service, or credential is created. Consent preferences are not started.
- **Blockers:** No staging project, database, API host, or frontend environment exists yet.

## 2026-11-26 · Website visitors, Session C phase 2 (admin UI)
- **Done:** Tenant admins have a Website tab on the engage hub. It lists installations, filters visitors, opens one visitor in the existing slide-over, and revokes that visitor after a two-step confirmation. Members do not see the tab. The screen does not show tokens, hashes, prefixes, creation ids, or recovery keys. Creates stay off unless the server flag is on. No backend change, no migration, no deploy.
- **Next:** Consent preferences are not started. Bulk revoke stays deferred.
- **Blockers:** none.

## 2026-11-26 · Website visitors, Session C phase 1 (admin API)
- **Done:** Tenant admins can list, open, and revoke one website visitor. The list uses keyset pages ordered `column DESC NULLS LAST, id DESC`. Revoke sets `revoked_at` and `revoked_by` only while the row is still active, so a second caller keeps the first actor and the retention clock. Responses omit the token, the hash, the prefix, the creation id, and the recovery key. Creates stay off unless `WEBSITE_VISITOR_ISSUANCE=on`. Migration `143_engage_visitor_admin.sql` is in the repo and was not applied to production. No admin UI, no deploy.
- **Next:** Phase 2, the Website tab, after review. Bulk revoke stays deferred.
- **Blockers:** none.

## 2026-11-26 · Website visitors, Session B (SDK command)
- **Done:** The website SDK now has an explicit `Messign('visitor')` command. `init`, `enroll`, and the loader do not create a visitor, and nothing creates one on page load. The command stores a pending creation id before the request, reuses it after timeout, and keeps the server's `mvi_` token only after a successful response. Two tabs share one Web Lock when the browser has one. A disabled, unknown, expired, or unrecoverable answer follows the Session A codes and does not loop. Creates stay off unless the server flag `WEBSITE_VISITOR_ISSUANCE=on`. No production migration, no deploy.
- **Next:** Session C is not started. Admin revoke stays for a later session.
- **Blockers:** none.

## 2026-11-26 · Website visitors, Session A (server only)
- **Done:** Anonymous visitor rows, server-issued `mvi_` tokens stored as SHA-256, one-hour recovery sealed with the existing AES-256-GCM helper, and an hourly pg-boss cleanup. Creates stay off unless `WEBSITE_VISITOR_ISSUANCE=on`. Expired recovery, a missing key, and a bad ciphertext are three different responses. No SDK, no production migration, no deploy.
- **Next:** Session B, the SDK command, after review. It must not run from `init`.
- **Blockers:** none.

## 2026-11-26 · Messign stills: sharp name and logo, not blank and not painted
- **Cause:** The still prompt told the model to paint no letters and no logo, so a Messign booth came back with empty signs. The model cannot paint a clean word; asking it to write Messign again makes the letters wobble.
- **Done:** After the photo is made, a sign is set in Inter on the lower part: the attached logo, the word Messign, and one short line (The engagement platform, or the product name). The model still does not paint type. A book or flower still only gets the corner logo, as before. Tests: the sign is dark type plus the logo color, and the top of the frame stays clear. Takes effect when the server is deployed. Press Make still again.
- **Next:** none from this change.
- **Blockers:** none.

## 2026-11-26 · Lucy: a WhatsApp brief next to Instagram and Email
- **Done:** Ask Lucy shows three tiles in one row: Instagram, Email, and WhatsApp. WhatsApp opens a short brief (audience, offer, notes). Lucy drafts one template body and does not send it. The tab bar still has one create button, New offer. Tests: composer tiles and the WhatsApp brief. Takes effect when the client is deployed.
- **Next:** none from this change.
- **Blockers:** none.

## 2026-11-26 · Still engines: blank signs, and live image models
- **Cause:** Fal rejected a Messign still with "Fal prompt dropped the product or the place" because the prompt no longer repeats the product name (so the model does not paint it) and the check still demanded that name back. "All connected" stopped on that Fal error. OpenAI and Gemini then failed on every still: the defaults were `dall-e-3` (shut down 12 May 2026) and `gemini-2.0-flash-preview-image-generation` (shut down 14 Nov 2025), and a chosen engine's real error was replaced with "Image generation failed on all configured backends".
- **Done:** Fal only requires a product or place that was actually in the prompt it was sent. A Messign still no longer fails the later package check for omitting Dora, Lucy, or Messign. OpenAI defaults to `gpt-image-2.6-flare` (no DALL·E `response_format` or `style`). Gemini defaults to `gemini-2.5-flash-image`, then `gemini-3.1-flash-lite-image`, then `gemini-nano-banana-2.1`. A retired id set in the environment is treated as unset. Choosing one engine shows that engine's error. Tests: Fal scene, feed package, image service. Takes effect when the server is deployed. The booth photo already made stays until you press Make still again.
- **Next:** none from this change.
- **Blockers:** none.

## 2026-11-26 · Messign shop products: Lucy and Messign
- **Done:** The Messign shop’s product list now includes Lucy (marketing assistant) and Messign (the engagement platform), after Dora. A florist or bookstore sheet still cannot use those names. A still for either product is treated as a Messign-brand still.
- **Next:** none from this change.
- **Blockers:** none.

## 2026-11-26 · Instagram stills: Messign is the brand, and a logo you attach
- **Cause:** A Messign booth still painted a letter M, slide-like wall copy, and treated Dora as the brand. Dora is a product. The image model cannot paint a logo or readable type.
- **Done:** A Messign still (Dora, Knowledge Hub, Work Management, or a brief that names Messign) tells the model the brand is Messign and not to paint either name. Screens and wall panels stay blank: a photograph, a solid color, or an empty surface, with no slide layout. On the post, **Attach logo** saves a file on that post (`brand_logo_url`, migration 140). New stills place that file top-right. A book or flower still is not called Messign. An attached logo on any shop is placed the same way. Tests: prompt (Dora names Messign, a book does not, an attached logo is named), stamp (logo color top-right). Takes effect when the server is deployed and the migration has run. The current booth photo stays until you attach the logo and press Make still.
- **Next:** none from this change.
- **Blockers:** none.

## 2026-11-26 · Live site: stale page chunk after a deploy, and missing pictures
- **Stale chunk:** "Failed to fetch dynamically imported module .../ContentCalendarTab-FLKiUsD5.js". A tab opened before a deploy still asks for the old page chunk, which the new deploy no longer has (Vercel answers with the app shell, not the file). Vite reports this as `vite:preloadError`; `lib/reloadOnStaleChunk.ts` now loads the new version once, with a 30-second guard so a chunk that is missing for good cannot reload forever. 4 tests; client typecheck clean, 738 client tests pass. Until this is deployed, a hard refresh of the tab fixes it.
- **Missing pictures (fixed, data only):** On the live site the blue paper-plane offers showed broken images. Their addresses were **relative** (`/uploads/marketing/...`): files on a server's own disk, saved when the upload to Supabase storage failed or was not configured (`storage.ts` falls back to local disk). Locally the dev proxy serves them; on `www.messign.com` the page asked Vercel for `/uploads/...`, which has none. 9 Instagram rows (of 116) were like this. After a dry run, the 9 files were uploaded to the Supabase bucket under the same keys, each new address was checked to answer 200 before any row changed, and the 9 `image_url` values were updated in one transaction. A second dry run finds 0 left, and the 7 pictures in the Messign offer list now load from Supabase. One of the nine (`0101ecce`) is a reference photo uploaded through Lucy, used as that post's picture; it is now in the same public bucket as the others. Nothing was deleted: the local files are still on the development machine.
- **Also worth checking on the live server:** if Supabase storage is not configured there, every new picture will be saved to the server's disk (ephemeral on redeploy) and break the same way.
- **Next:** check that Supabase storage is configured on the live server (below).
- **Blockers:** none.

## 2026-11-26 · "Too many requests" on the live site: limits that count people
- **Cause:** On the live site `/api` allowed **100 requests a minute per address**, and one page of the app makes about 25 to 40 background calls (notifications, chat, projects, tasks, badges, the marketing data), so three or four page changes ran it out. Everyone behind one office address shared the same 100. The `/api/dora` cap was worse: **10 a minute per address**, and the sidebar and the briefing popup read `/api/dora/insights/counts` and `/api/dora/daily` on every page, so a few page changes showed "AI rate limit reached". Local dev is ten times looser (1000 a minute), so it never showed there; my dev server was fresh (999 of 1000 left) and idle, and no page was looping.
- **Done:** `middleware/apiRateLimit.ts`. A **flood cap** of 2000 a minute per address stays in front of token verification. After the token is read and the tenant guard, a **signed-in person has their own bucket of 600 a minute** (keyed by user id), and an **anonymous request keeps 100 a minute per address**. The AI cap on `/api/dora` is **10 a minute per person** and **ignores plain reads** (a briefing refresh still counts, as does every POST). `optionalJwt` sets the user id only for a token whose signature, device fingerprint and session are valid, so a made-up token is counted as anonymous and cannot buy a bigger bucket. Login keeps its own stricter limit. Development and E2E are ten times each. The tenant-guard wiring test (the guard must follow the token read with nothing mounted between) still passes: the limiters sit after the guard. Tests: 14 for the limiters, run against a real small server (anonymous stops at its limit; a signed-in person gets more; two people on one address are counted apart; plain Dora reads are not counted; a POST and a refresh are; the flood cap stops a signed-in flood; the messages are unchanged). Server typecheck is clean and 894 middleware, marketing and DAL server tests pass. On the dev server: a signed-in request now reports a limit of 6000 (600 in production) and a Dora read passes.
- **Takes effect when the server is deployed** (the limits are server code); the Vercel front end alone does not change them. Until then a block clears itself after a minute.
- **Not done, worth knowing:** the app still makes about 40 calls per page, many of them repeated or answered with a 404 (`/api/reimbursements/counts`, `/api/approvals/counts`). The new limit gives room; fewer calls is the real fix and is a separate piece of work. The limiter counts in memory per server process, so more than one server instance would each count on their own.
- **Next:** none from this change.
- **Blockers:** none.

## 2026-11-26 · Marketing leftovers, finished together
- **Done:** Your calls: delete the second offer sheet, the second Looks good, the Draft and Scheduled buttons and the fake `@your_brand` header from the post panel; delete the dead campaign panel; I clean the dev data. Everything is in one PR. **New offer:** an email-only offer has four steps (no empty Picture step) and the field reads "Direction for the email". **The tone typed on the Words step was never saved**: `save` was a memoised callback whose dependency list lacked `tone`, so a value typed under the topic was dropped (found by the browser test; the unit test missed it because its mocked context was a new object every render, which rebuilt the callback each time; the mock is now stable). It is saved with the intent and the caption writer reads it. **Server parser:** an intent line containing a colon ("Sale: 20% off", "Tone: warm") was silently dropped; everything before the first known label is now the intent. **Paper everywhere (UX-D1):** New offer, the home's shop switcher, the slide-over chrome, the post panel with its preview, studio and status strip, the Instagram cockpit controls, the calendar, and the shared top bar and canvas that Calendar, Builder and Shop settings sit in. **Cuts:** the post panel lost the second offer sheet and "Prompt Fal returned" (the offer view keeps its one), the second Looks good, Draft, Scheduled, the fake account header and like-row, the internal id hash, the cockpit's unreachable copy of that fake preview with its code, **a poll that asked the server for the post every 4 seconds for up to 3 minutes** (it waited for a writer that no longer exists), and `CampaignDetailPanel`. **Draft was a real capability** (taking a post back from review), and my description of it when I asked you was wrong, so it moved to the offer's ⋯ menu as **Back to draft** instead of being lost. The shop switcher now says "Shop", not "Content tenant". **Dev data** (applied in one transaction after a dry run): the 3 placeholder posts in the calendar tray, my 2 throwaway rows, the Nov 27 post (unscheduled, back to approved) and the "Teachers Day" campaign. The dry run found 5 placeholder posts, not the 3 I had told you; I deleted only the 3 in the tray. Client typecheck is clean and 734 client tests pass; server typecheck is clean and 853 marketing and DAL server tests pass; the smoke suite (now 13 tests, in Istanbul time) passes twice.
- **Wrong earlier:** I logged the shop switcher as having no accessible label. It has one; the inspection tool names a select by its value.
- **Open (see `docs/ux/dogfood-mc16-cut-list.md`):** two more old placeholder posts, two unreachable panels (`LeadDetailPanel`, `EmailCampaignDetailPanel`), the format toggle and photo edit (no home yet), a generic "Dora tracks campaign ROI" strip on Builder, `scheduleContent` not atomic, the 404 noise from the Company-OS shell.
- **Next:** your pick from that list, or WP-31 and WP-35 from the Engage plan.
- **Blockers:** none.

## 2026-11-25 · Lucy's four email buttons become one
- **Done:** Opening Lucy showed five tiles: Instagram and **four** Email buttons (Email, Email · Newsletter depth, Email · Flash grid, Email · Event invite). They looked different but all opened the same form, and the form threw away which one you clicked, so each of the four gave the same request: the newsletter, flash-sale and event goals written on the tiles were never used. Now there are two tiles, **Instagram** and **Email**. The email form has a **Layout** choice (Standard, Newsletter, Flash sale, Event invite), each with a one-line plain hint, and the chosen layout adds its goal sentence to the request, so the choice changes what Lucy is asked to build. Standard adds nothing, as before. Also changed: the form is titled "Email brief" (it said "Email (VA2 brief)", an internal name), the Email tile's tooltip says what it does, and the Instagram tile's tooltip no longer says it opens a modal (it goes to New offer). Tests: tiles (one Email tile; none for the old layouts), builder (goal added, order kept, standard adds none), and a new modal test (layout list and hints, the chosen layout reaches the message, title). Client typecheck is clean and 718 client tests pass. Browser: Lucy shows Instagram and Email; the Email form opens with Layout. Nothing was sent to Lucy.
- **Next:** none from this change.
- **Blockers:** none.

## 2026-11-25 · Calendar tried on a real approved post: four date bugs fixed
- **Done:** With `SEND_MODE` set to `off` in the local `server/.env` (your yes) and the dev server restarted (the calendar showed `mock`, no live warning), the Lilyana post went the whole way: **Looks good** (the truth and brand-voice checks ran), **Approve** as the admin, then a drop on Friday Nov 27 on the calendar. It is `scheduled` for Nov 27 in mock mode; nothing was posted anywhere. Trying it on real data found four bugs, none visible to the mocked tests, all fixed and each tested in `Europe/Istanbul` time (the dev browser is in that zone, so these were live): (1) **a scheduled post never showed on its day.** The server turned the `date` column into a long string (`Fri Nov 27 2026 00:00:00 GMT+0300 (...)`) with `String()`, the calendar grouped days by it, and the grid looks days up as `2026-11-27`. The same string was printed in the List view and in the post panel, and it cannot go in the Reschedule date input. `toDateOnly()` in the content DAL now returns `YYYY-MM-DD`. (2) **The month grid was one day off east of UTC.** Day keys came from `toISOString()` of a local midnight, which is the previous day in Turkey: the grid started on Sunday Oct 25 under the **MON** header, so every date, including today, sat one column early, and a drop on "27" saved the 26th. They now come from local date parts (`localDateKey`). (3) **A month needing six rows lost its last days.** The grid was a fixed 35 cells, so Nov 30 could not be scheduled; it is now whole weeks (`monthGridLength`, 42 for Nov 2026). (4) **The last day of the month was left out of the queries**, on the server (`getCalendarView`) and in the List view, for the same `toISOString()` reason. Also from the earlier read-only look (in the stacked PR #81): the ready tray takes only Instagram posts with a caption and a still, and cards titled "AI draft" are labelled by caption. Tests: 5 server DAL tests in an Istanbul zone (they fail on the old code), 4 client calendar tests including a Nov 2026 grid test that fails on the old tab, and the smoke suite now runs in `Europe/Istanbul` and checks that a dropped post shows in its day cell. Client typecheck is clean and 719 client tests pass; server typecheck is clean and 852 marketing and DAL server tests pass; smoke passes 11 of 11, twice.
- **Local change you should know about:** `server/.env` now has `SEND_MODE=off` (it was `live`, with the `messign.global` Instagram account connected). It is git-ignored. Set it back to `live` only when you want posts to go out.
- **Left in the dev database:** the Lilyana post scheduled for Nov 27 (it will not post in mock mode), the approved state of that offer, and the throwaway rows from the MC-12 check.
- **Found, not fixed:** three of the four posts in the tray are old test rows whose captions start "[DRAFT — Pending Review] This has no…"; approved as they are they would be published as written. The calendar is still on the dark theme.
- **Next:** pick the next quarter from the cut list in `docs/ux/dogfood-mc16-cut-list.md`; before turning live sending back on, review the four old approved rows.
- **Blockers:** none.

## 2026-11-25 · Calendar check on real data: a stricter ready tray
- **Done:** I opened the calendar on the dev server to try it on a real approved post, and **stopped before scheduling anything**: the server is in **live** send mode and an Instagram account (`messign.global`) is **connected**, so a drop on a day would let the publisher post to that account. The calendar's own warning says so. Reading the data without writing found two problems, now fixed. (1) The tray took any approved post with no day: it held a **LinkedIn** post (the counter has no LinkedIn) and an **Instagram post with no picture**, neither of which can go out. The tray now takes only an Instagram post with a caption and a still (`readyToSchedule`). (2) Six tray cards were all titled "AI draft" and could not be told apart; a card with that title (or none) is now labelled by the start of its caption (`trayLabel`). Tests: two client unit tests, the existing calendar tests updated, and the smoke test checks that a LinkedIn post and a picture-less post stay out of the tray. Client typecheck is clean and 715 client tests pass; the smoke suite passes 11 of 11, twice.
- **Found, not fixed (data):** three of the four posts now in the tray are old test rows whose captions begin "[DRAFT — Pending Review] This has no…". Approved as they are, they would be published as written. The calendar is still on the dark theme (UX-D1 says paper everywhere).
- **Not done:** dropping a real post on a day. It needs `SEND_MODE` off (or sandbox) in `server/.env` and a server restart first, or an agreement that a real post to `messign.global` is wanted. The Lilyana offer is a draft with a caption and a still; it has not been sent to review or approved.
- **Next:** decide how to run the real drop (see above).
- **Blockers:** the decision about `SEND_MODE`.

## 2026-11-25 · Marketing counter MC-12: a campaign is a name on offers
- **Done:** There is still no create-campaign form or button on the counter (UX-01 and UX-08 removed them). A campaign is now what a shop types on an offer. **New offer** has an optional **Campaign** field (type a name, or pick one that exists). The **offer view** has the same field under the price: Enter or leaving the field saves it, and emptying it takes the offer out. A name that matches an existing campaign (ignoring case and spaces) joins it; a new name makes a campaign that is only a name (`channel: other`, draft, no budget or dates). The offer, its Instagram post and its journey email move together, so they share the campaign. The offer list shows the campaign name on each card and, once any offer is in a campaign, a **Campaign** filter beside the status chips (`?campaign=`). New `lib/offerCampaign.ts`; rows carry `campaignId` and `campaignName`. **Server:** the journey email now joins the offer's campaign when it is made after the offer. **A real bug found and fixed on the way:** `createCampaign` never wrote `tenant_id`, which `marketing_campaigns` requires and its row policy checks, so creating a campaign through the API always failed with a 400 on this schema; fixed, with a test that fails on the old SQL. Also fixed in the new field: Enter followed by leaving the field sent the save twice (it would have made two campaigns). Tests: 13 client tests across helper, rows, pair creation, New offer, list and detail; 1 server DAL test; 2 smoke tests (11 now), stable over 12 repeats. Client typecheck is clean and 713 client tests pass; server typecheck is clean and 847 marketing and DAL server tests pass. Browser on the dev server: Lilyana's Papatya buketi was named under "Teachers Day"; exactly one campaign was created, and the offer, the post and the email all carry it; the card shows the name and the filter narrows the list to it. A throwaway offer made through the API confirmed that a journey email drafted afterwards inherits the campaign.
- **Left in the dev database:** the campaign "Teachers Day", and two rows from the inheritance check ("MC-12 inheritance check (delete me)", an offer and its email, product Orkide, so they show on Lilyana's list). There is no content delete route.
- **Next:** the counter track is complete. Use the calendar on a real approved post (the dogfood could not reach it before MC-18), then pick the next quarter from the cut list in `docs/ux/dogfood-mc16-cut-list.md`.
- **Blockers:** none.

## 2026-11-25 · Marketing counter MC-18: the model writes the caption
- **Done:** Stacked on MC-16 (PR #78). Decision (yours): the model writes the caption. The offer now has **Write caption** (and **Rewrite caption**) next to its caption, while the post is a draft. `POST /api/marketing/content/:id/caption` loads the post and its offer sheet, asks the model once through the existing gateway (`buildCallLLM`, creative tier), and saves the text on the post. New `services/marketing/offerCaption.ts`: a pure prompt builder (the sheet's language, Turkish by default, product, price, claim, place, audience, intent; "use only these facts"; no customer data, no contact details, 3 to 5 hashtags, under 2,200 characters), a cleaner, and a drafter that refuses a sheet with no product or intent and discards an answer carrying an email address or phone number. Only a **draft** post is written or rewritten (409 otherwise), so text that went to review is not replaced after the product-truth and brand-voice checks ran on it. No schema change, nothing is sent or published. The post panel's "Lucy is writing the caption. This usually takes a minute." is now "No caption yet. Open the offer and press Write caption." and the first picture button reads **Make still** instead of Regenerate. Tests: 11 server (prompt, cleaning, the refusals, a model failure), 4 client (button, enable Looks good, no button once in review, Make still, honest strip text), and a smoke test (9 now). One client test waited for the offer's children now; it had passed alone and failed once under load. Client typecheck is clean and 700 client tests pass twice; server typecheck is clean and the 93 marketing server test files pass. Browser, real model on the dev server: the Lilyana offer from the dogfood got a Turkish caption in 12 s from its own facts (Lilyana, ₺450, daisies, Nişantaşı, Teachers' Day) with five hashtags, and Looks good became enabled. Not clicked.
- **Cost:** one model call on the dev server for that caption. A caption costs one call each time it is written.
- **Next:** MC-12 (a campaign is a name on a set of offers). Then use the calendar on a real approved post, which the dogfood could not reach before.
- **Blockers:** none.

## 2026-11-25 · Marketing counter MC-16 and MC-17: dogfood and cut list
- **Done:** One Kitapyurdu offer (Tutunamayanlar, cart reminder, email only) and one Lilyana offer (Papatya buketi, occasion with a post) were made from the new home in the browser, on the dev servers, drafts only, Lucy never opened. Kitapyurdu finishes: draft plus journey email, Looks good enabled (not clicked). Lilyana saves with a post and an email and the still can be made, but **Looks good stays disabled because nothing writes the post's caption** (new MC-18). Three bugs found and fixed, each with a test that fails on the old code: the offer panel stayed stale after Regenerate (the post was not reloaded); the list stayed stale after anything done in the panel (it now reloads when the panel closes); an email-only offer showed an empty still, "No caption yet." and "Scene sent to Fal". Open findings (caption, the "Lucy is writing the caption" line, the Regenerate label, an empty Picture step for email-only, dark controls on paper, the switcher's accessible name) and the cut list are in `docs/ux/dogfood-mc16-cut-list.md`. Calendar, Builder and Shop settings were not opened by hand, so they are kept. Client typecheck is clean and 696 client tests pass.
- **Real cost:** one Fal image (Lilyana, 14 s) and the journey-email draft for each offer, on the dev database. The two offers and the still are still in it.
- **Next:** MC-18 (a caption for the post), then MC-12 (campaign as a name on a set of offers).
- **Blockers:** MC-18 needs a decision: generate the caption with the creative model, or type it by hand first.

## 2026-11-25 · Marketing UX UX-09: Playwright smoke
- **Done:** PRs #72–#76 are merged, so this is on main. A browser smoke test clicks the primary action on every kept marketing screen, with the API mocked: `e2e-marketing/` (`marketing.smoke.spec.ts`, `mockApi.ts`) and `playwright.marketing.config.ts`. It needs only the Vite client on port 3300 (surface `workspace`): no server, database or login, because the mock answers every `/api` call and the session is seeded into storage. Run it with `npm run e2e:marketing`; it is a new CI job, **Marketing smoke (Playwright)**, which uploads `test-results/` when it fails. Eight tests: **Offers** (list, status filters, open an offer), **Offer detail** (Looks good sends the post to review, a manager approves it, the `⋯` menu lists the post and email, Escape closes only the menu), **New offer** (a product drop cannot leave step one without a product, Back keeps the words, Looks good saves a draft and makes no publish or schedule call), **Calendar** (an approved post waits in the tray and is scheduled by a drop on a day; the live-send warning appears only when the mode is live), **Builder** (designs listed, New email opens its form and refuses to create without a design, writing nothing, then closes), **Shop settings** (reached from More and from the tab bar, one card per shop, brand profiles, no Brands button). Each test also fails on a page error, and the page tests fail on a marketing API call nobody mocked: that guard caught the brand-profile stats call on its first run. 8 of 8 pass, twice in a row and with `CI=1`.
- **Not covered:** the Unlayer editor itself (it is third-party and loads from the network), sending or publishing (the mock has no live path), and the Engage tabs (their own suite, `playwright.engage.config.ts`). The older `e2e/` specs need the real server and were not run. `e2e/contentStudioDogfood.spec.ts` opens `/marketing` and clicks an "Instagram post" button; check it before relying on it, since New offer replaced that path.
- **Next:** UX roadmap is complete. Remaining marketing work is MC-12, MC-16 and MC-17 in the backlog.
- **Blockers:** none.

## 2026-11-25 · Marketing UX UX-08: leftover duplicates
- **Done:** Stacked on UX-05 (PR #75). Duplication groups 3 and 7 are closed; 9 was already closed in UX-06. **Create (group 3):** the tab bar's "New" menu (Campaign, Content, Instagram post, Email) is now one **New offer** button. Instagram post already went to New offer, and Email is the Builder tab. Content and Campaign opened forms whose drafts and campaigns nothing on these pages lists, and since UX-07 the calendar no longer opens the content form. `ContentCreatePanel` (with its Instagram preset), `CampaignCreatePanel`, their slide-overs and the create-panel state in `MarketingContext` are deleted, along with the unused `openInstagramContent` route-state handler. **Editor (group 7):** `UnlayerEmailEditor` is deleted, and Builder, the content email controls and `useEmailBuilderState` use `UnlayerEditor` with `displayMode="email"`. **Lucy channel forms:** the composer only ever opened the email brief, so `MarketingChannelAgentModal` and `marketingChannelAgentBuilders` keep only email (420 → 136 lines in the modal); LinkedIn, X, blog, ads and metrics are gone. Tests: one for the single New offer button; the builder tests now cover the email brief and its validation; `contentCreatePreset.test.ts` is deleted. Client typecheck is clean and 693 client tests pass. Browser: the tab bar shows only New offer; Builder → New email opens the editor's template picker; Ask Lucy → Email opens the brief with Audience, Offer / topic and Notes. Nothing was saved or sent.
- **Next:** UX-09 (Playwright smoke).
- **Blockers:** none. PRs #72–#75 are open and stacked; merge them in order.

## 2026-11-25 · Marketing UX UX-05: Shop settings page
- **Done:** Stacked on UX-04 (PR #74). The floating **Brands** button over every marketing screen and its slide-over are gone. Content setup and brand profiles now live on one page, **Shop settings** at `/marketing/shop` (`ROUTES.MARKETING_SHOP`), on paper (light theme, per UX-D1). It is reached from the tab bar (Offers · Calendar · Builder · Shop settings) and from More on the offer list. The old `/marketing/brand-social` URL lands there. `brandManagerOpen`/`openBrandManager`/`closeBrandManager` are removed from `MarketingContext` (MC-11). Two new tests in `LucyMarketingPage.test.tsx`: More opens Shop settings with no Brands button, and the old URL redirects. Client typecheck is clean and 699 client tests pass. Browser: `/marketing/shop` shows Content setup (Messign, Lilyana, Kitapyurdu) and Brand Profiles, with no errors once the dev server was up.
- **Next:** UX-08 (leftover duplicates).
- **Blockers:** none. PRs #72, #73 and #74 are green and need a merge; this one stacks on them.

## 2026-11-25 · Marketing UX UX-04: one offer list
- **Done:** Stacked on UX-07 (PR #73), which sits on UX-06 (PR #72). The Pipeline board is gone. The offer list has status filters (All, In progress, In review, Approved, Scheduled, Live; kept in `?status=`). `/marketing/pipeline` and `/marketing/content` land on it and keep `?contentId=`, so old links still open their item. `/marketing/approvals` lands on "In review". The tab bar is Offers · Calendar · Builder, and its "← Lucy" back link is gone because Offers is the same place. The list loads email children too, and each row's status comes from its post (or, for a cart offer, its email); it used to read the offer row, which is always a draft. **Approval had to move:** the board's Review lane was the only way to approve, and "Looks good" never created an approval-queue row, so offers made through New offer could never reach "approved" (and the calendar's Ready tray). The offer now shows **Approve** to a manager or admin when its post is in review. It uses the queue row if there is one, otherwise it sets the post to approved. The server now refuses `status → approved` on content create or update from anyone but a manager or admin (`services/marketing/approvalRole.ts`, with tests). Deleted: `MarketingPipelinePage`, `KanbanBoard`, `BoardCard`, `lib/boardMoves.ts` (added in UX-01, now unused), their tests, and the board handlers in `MarketingContext`. Client and server typechecks are clean, 697 client tests pass, and marketing server tests pass. Browser: the old Pipeline URL lands on Offers with the chips; rows show In review / Ready for review / Writing; the dev manager sees Approve on an in-review offer (not clicked).
- **Next:** UX-05 (Shop settings page replaces the Brands button).
- **Blockers:** none. PRs #72 and #73 are green or running and need a merge; this one stacks on them.

## 2026-11-25 · Marketing UX UX-07: calendar takes ready posts
- **Done:** Built on the UX-06 branch (PR #72, green, not merged yet). The calendar takes ready posts only (MC-10). A **Ready to schedule** tray lists approved posts with no day; drag one onto a day to schedule it. Dropping a draft or a post in review is refused with "Only approved posts go on the calendar."; a published post is not moved. When Instagram's send mode is live, the calendar says "Live sending is on: a scheduled Instagram post will be published on its day." Clicking an empty day no longer opens a create-content form: it created a draft on a day and was a duplicate way to create content. New `lib/calendarSchedule.ts`. Tests: `contentCalendarSchedule.test.tsx` covers the rule, the tray, a drop from the tray, a refused draft drop, the warning only in live mode, and no create form. Client typecheck is clean and 695 client tests pass. Browser: the warning shows (local `SEND_MODE` is live) and the tray lists 6 approved posts. Nothing was dragged on dev data.
- **Next:** UX-04 (one offer list: Pipeline becomes a status view of Offers).
- **Blockers:** none. Local `server/.env` has `SEND_MODE=live`; set it to off unless you are testing live sends.

## 2026-11-25 · Marketing UX UX-06: offer detail
- **Done:** PR #71 merged. The offer a shop opens from the counter now has one primary action. **Looks good** sends the Instagram post to review, or the email for a cart offer. It never schedules or posts, and it stays disabled with a one-line reason until the still and the caption exist (MC-08). Everything else is under `⋯`: open the Instagram post, open the email, and draft the journey email (only while none exists). The **journey email** block shows subject, product, price, window and whether the unsubscribe line is there, read from the drafted email; Unlayer is not opened (MC-07). The always-visible "Ultra keeps…" line became an InfoTip, shown only when a reference photo is attached. The post's own detail also stops offering "Draft journey email" once the email exists (duplication group 9). New: `components/ui/OverflowMenu.tsx` (ADR-026), `lib/offerReview.ts`, `lib/journeyEmailSummary.ts`. Fixed: Escape in an open menu or tooltip inside a slide-over closed the whole panel. Open layers now carry `data-escape-layer`, and `SlideOverPanel` waits for the next Escape. Client typecheck is clean and 689 client tests pass. Browser, bookstore offer: header shows Looks good + `⋯`; journey email shows "Kürk Mantolu Madonna", ₺189, Unsubscribe: Included; menu lists Open Instagram post / Open email; first Escape closes only the menu. Looks good was not clicked on dev data.
- **Next:** UX-07 (calendar takes ready offers; live-publish warning).
- **Blockers:** none.

## 2026-11-24 · Marketing UX UX-03: colour tokens
- **Done:** PR #70 merged. Marketing and engage no longer use any `app` colour class that generates no CSS. 100 `text-app` became `text-app-text`, 34 `border-app` (5 with an opacity suffix that never rendered either) became `border-app-border`, and 2 `divide-app` became `divide-app-border`. The 4 `bg-app` page backgrounds were removed rather than turned on, so the marketing shell, the surface gate and the public unsubscribe page look exactly as before. Unused `marketingShell.bgStack`/`bgTop` are gone. Visible change: borders that fell back to the browser's light grey now use the theme border colour. New test `__tests__/ui/appColorTokens.test.ts`. Client typecheck is clean and 675 client tests pass. Browser contrast check (text vs. its real background, threshold 2:1) found nothing low on Offers, Customers, Journeys, Settings, Pipeline (604 text elements), Calendar or Builder.
- **Next:** UX-06 (offer detail: one primary action, `⋯` menu, email readable without Unlayer).
- **Blockers:** none. The rest of the app still has 981 bare `app` colour classes (text, bg, border, divide; Company-OS screens); not in scope.

## 2026-11-24 · Marketing UX UX-02: help pattern
- **Done:** PR #69 merged. `InfoTooltip` is now a real button. It opens on hover, keyboard focus, or tap; a mouse click keeps it open; Escape closes it without reopening. It links its text by `aria-describedby`. With a `helpId` it shows the registry tip, and a "Learn more" link when the entry has a body. New: `lib/helpContent.ts` (six entries), `HelpDrawer` (mounted once on `/marketing`, light theme), `stores/helpDrawerStore.ts`. Copy moved to the registry: the email wizard's Apply AI draft / Use template paragraph, the diagnostics brand-lock note (now "Builder edits") and motion note, the builder's "HTML only" notice, and the shop content-setup line. Deleted: the Instagram-draft publishing note in the content form, Lucy's Messign pitch, and "VA2 design manifest JSON" in the email brief. The content form's Lucy button opened New offer while its text said Lucy; it now reads "Use New offer instead". Explanatory text visible by default is about 40 words, down from about 400. Tests: `helpContent.test.ts` (one sentence, ≤ 120 characters, title ≤ 4 words, every `helpId` in source exists) and `InfoTooltip.test.tsx` (keyboard, Escape, tap, mouse, Learn more, legacy `content`). Client typecheck is clean and 673 client tests pass. Browser: the Brands panel tip opens on click; Lucy greets "Ask me about an offer, a caption, or an email."
- **Next:** UX-03 (tokens: ban bare `text-app`/`bg-app` in marketing and engage).
- **Blockers:** none. The Brands slide-over is still dark; UX-05 replaces it with a Shop settings page.

## 2026-11-24 · Marketing UX UX-01b + Phase 2 docs
- **Done:** PR #68 merged. Hamza ran migrations 138 and 139 on production. On a new branch: the Lucy composer offers Instagram (to New offer) and four email templates; the LinkedIn, X, blog, ads and metrics templates and their helper paragraph are gone. The selected engage tab label is readable: `text-app` generates no CSS, so it now uses `text-app-text`. The Lucy drawer on `/marketing` has a real background (it used the same non-existent `bg-app`) and sits above the Brands button, which covered its send button. Phase 2 docs: `docs/ux/design-principles.md`, ADR-026 (one component set in `components/ui`, InfoTip + HelpDrawer + `helpContent.ts` registry, defined colour tokens only), `docs/ux/target-ia.md` (five top-level items, before/after nav, five wireframes), `docs/ux/ux-roadmap.md` (UX-02…09). The backlog moves MC-07…11 and MC-15 to the UX track and marks MC-13/14 done. UX-D1 and UX-D2 are added to decisions. Client typecheck is clean and 654 client tests pass.
- **Decisions applied (same day):** UX-D1: no dark panels. Engage tabs, sections, create actions and panels on `/marketing` render in the light theme on the paper. Engage tiles, the primary create button and tab pills use theme tokens, so they work in both themes. UX-D2: the Builder is email-only and `/marketing/documents` redirects to it. In the browser, no white-on-white text was found in any engage section or the journey editor panel. Client typecheck is clean and 654 client tests pass.
- **Next:** UX-02 (help pattern).
- **Blockers:** none.

## 2026-11-24 · Marketing work merged with origin/main
- **Done:** The marketing work that sat uncommitted on an old `main` (WP-01 copy, CS-01..15, CP-01..11, MC-01..06, UX-A, UX-01) is on branch `feat/marketing-counter-and-ux-01` and merged with `origin/main`, which was 133 commits ahead. The branch's own WP-01 is replaced by upstream's merged WP-01: legacy adapters, publisher cron, `verifyRls`, admin auth, channels, AI gateway defaults, and CI. The branch's duplicate WP-01 helpers and tests are removed. Instagram keeps per-organization credentials and public image hosting, and Graph now runs only when `SEND_MODE=live`, which closes the test-publish finding. `/marketing` is the shop counter with upstream's Engage tabs after Offers, create actions under More, and Engage panels (ADR-016). `LucyEngage.test.tsx` is rewritten for that layout. Upstream's `BentoCard` is restored because `EngageHub` uses it. The branch's migrations moved after upstream's last one: `138_marketing_content_offer_type.sql` (only the `offer` content type; `tenant_id` is already in the baseline) and `139_marketing_instagram_connection.sql`, both idempotent. Client typecheck is clean and 654 client tests pass. Server typecheck is clean.
- **Next:** PR review and CI. Then founder decisions on the Lucy composer tiles, and the UX Phase 2 docs.
- **Blockers:** none.

## 2026-11-24 · Marketing UX UX-01: delete and hide
- **Done:** The unreachable marketing files are deleted: the old cockpit panels (14 of 16; `InstagramPreview` and `Va2DiagnosticsPanel` stay), the approval-queue and leads pages, the Instagram prompt modal, `InstagramConnect`, the old Lucy drawer, the campaigns section, unused barrels, and the tests that only covered them. Eight of those files had uncommitted edits or were untracked. They are in `git stash` as "UX-01 backup: uncommitted edits in unreachable marketing files deleted 2026-11-24". Fake controls removed: email Send in the email panel and the builder, the Publish rocket, Auto-schedule on the detail and in the calendar list. The pipeline now runs only two real moves: draft→review submits a content card; review→ready approves an approval card. Any other drop shows one line, for example "Posts go live from the calendar, not by dragging.", and changes nothing (`lib/boardMoves.ts`, with a test). Campaign Edit (no handler) is gone. The duplicate "Build email layout" banner is gone; the same draft is still built automatically once per session, and the sparkle button stays. The Unlayer env-var intro is gone from every builder header. The missing-project-ID warning shows in dev only. Builder's image Generate was not a visible No-op; it is never registered without a callback, so it needed no change. The Kitapyurdu shop-switch test now waits up to 5 s for the lazy panel. Client typecheck is clean. 482 client tests pass, in two parallel runs and one serial run. In the browser: dragging a draft to Live shows the calendar message and the counts stay. A LinkedIn draft shows only Schedule. New Email shows no setup text. Calendar list view has no Auto. Not clicked: review→ready on real data, because it would approve dev content. Nothing is committed.
- **Next:** founder decisions (Lucy composer channel tiles; Instagram test publish versus `SEND_MODE`), then Phase 2 docs: design principles, ADR-010, target IA, UX roadmap.
- **Blockers:** none for docs. Main still holds uncommitted MC work mixed with these changes.

## 2026-11-24 · Marketing UX: frozen screens removed from the UI
- **Done:** The founder decided to remove the frozen marketing screens instead of hiding them. Intel, Brand & social, Funnel, Campaigns & lab, Lucy sandbox, and the CEO dashboard are gone from the client. Their old URLs redirect to `/marketing`. Builder offers Email and Documents only; `/marketing/pages` and `/marketing/popups` redirect to Builder. The offer detail no longer has Atomize to channels. The calendar no longer has the funnel strip. Marketing no longer fetches command-center or funnel data. The command palette's "Marketing > Campaigns" is gone and "New Campaign" became "New Offer". The two dashboard to-dos now point at offers and the calendar. All backend routes are unchanged (ADR-001: delete UI only). Client typecheck is clean. 515 client tests pass when run serially. In the parallel run, "closes Dora when the shop changes to Kitapyurdu" timed out after 1 s waiting for the lazy offer panel; it passes alone. In the browser, More and the tab bar show Pipeline, Calendar, and Builder. `/marketing/intelligence`, `/sandbox`, and `/campaigns` land on `/marketing`. Builder shows All, Email, and Documents. Offer and content detail open. Nothing is committed: `main` already holds uncommitted MC work in the same files.
- **Next:** UX-01 rest: delete the 38 unreachable files and remove the six Mock and three No-op controls (`docs/ux/control-audit.md`).
- **Blockers:** founder answers on the approval-queue page, the Lucy composer's LinkedIn/X/blog/ads tiles, and Instagram test publish versus `SEND_MODE`.

## 2026-11-24 · Marketing UX UX-A (reconnaissance, docs only)
- **Done:** `docs/ux/` has the master prompt, inventory, control audit, duplication map, and copy audit. 38 of 182 marketing files (≈ 6,900 LOC) are unreachable. Six controls are Mock: email Send, drag to Live, the Publish rocket, two Auto-schedule buttons, and builder Send. Three are No-op: campaign Edit, drag review→ready on a content card, and Generate image in the builder. The home's More menu and the workspace tab bar both link to five frozen screens. Reachable explanatory copy is about 535 words. The trace was static; nothing was click-tested. No application code changed.
- **Next:** decide how UX work relates to the marketing-counter track, then UX-01 (delete and hide). Phase 2 docs (design principles, ADR-010, target IA, UX roadmap) are not written.
- **Blockers:** founder answers on the approval queue page, the composer channel tiles, and Instagram test publish versus `SEND_MODE`.

## 2026-11-23 · WP-33 follow-ups: sandbox allow-list script, stale runbooks
- **Done:** `npm run engage:allowlist -- list|add|remove` (operator terminal; normalizes like the gate, repeatable `--value`, refuses invalid values with exit 1, adding a listed value is a no-op), closing finding 1 of WP-33 (the staff rehearsal and the WP-34 dry run needed it). The SES and send-a-campaign runbooks now point at the Settings screen (sender name, rate cards, budget cap, Turn sending on) instead of SQL and code, finding 2. The kit, checklist, demo script and WhatsApp runbook name the script.
- **Verified:** argument parser unit test (12); the script run on the scratch PostgreSQL 17 (add with a valid, a repeated and an invalid value, list, remove, remove again, SMS number, empty organization, exit codes 0, 1 and 2); server full suite and both `tsc` run before the PR.
- **Not done, on purpose:** the From name still changes only by rotating the account (it needs the secrets again, so a Settings field would be a design change: a config-only update). The kill-switch drill on the real environment and the Meta template approval are Hamza's. The legal items are still **[LC]**.
- **Next:** WP-34 (business-start dry run), WP-31 (security hardening).

## 2026-11-23 · WP-33 Onboarding kit, pilot runbook and kill-switch drill
- **Done:** the kit in `docs/onboarding/` (README with the timeline, what the tenant signs, DNS and email account, başlık and İYS, WhatsApp WABA, the demo script on the synthetic tenants, CSV templates for customers, consents with evidence and orders); the checklist `onboarding-checklist.md` (section A: the readiness items; section B: the setup codes, including `sender_identity_mismatch`; section C: the sequence); `docs/runbooks/pilot-runbook.md` (on call, the two switches and how fast, rollback, key rotation, incidents, pilot stops); the drill script `npm run engage:kill-switch-drill` (mock account on a drill tenant only, sandbox only, `--stopwatch global|tenant` for the Railway part) with a scratch result in `docs/quality/kill-switch-drill-wp33.md`.
- **Tests:** the checklist is compared with `REQUIRED_READINESS` item by item (unit, always runs); every setup code the readiness check can report is in the document and the document has no other (real Postgres); the checklist followed through the Settings API takes a bare tenant to a gate that allows in live mode, and each required item taken away is refused with `readiness_missing`; the CSV templates go through the real parsers; `engageSenderName` gains the matching, differing, spaces-only, case, fix-by-rotation and changed-later cases through the Settings and account APIs (matching sends, differing is `sender_identity_mismatch` with no adapter call); the drill has 6 tests (pass with real timings, restores the switch and `SEND_MODE`, refuses a live or non-mock account, refuses an unready tenant, fails with the gate code on a name mismatch). Broke the code two ways and the drill failed both times (gate ignoring the tenant switch; both global checks removed).
- **Verified:** server full suite 2360 passed, 9 skipped (208 files passed, 2 skipped; scratch PostgreSQL 17 on port 5499, stopped afterwards); client 728 passed (118 files); both `tsc` clean. Drill, five runs on the scratch database: global switch held the next message in 0.01 ms; tenant write 0.73 to 0.87 ms, next message held 1.73 to 2.07 ms from the start of the write; 0 messages reached the adapter after a flip; 16 of 16 went out once after switching back.
- **Not done, needs you:** the drill on the real environment. It was not run on Railway, the development database or any production database; the exact commands are in the runbook (section 6) and the table to fill is in `docs/quality/kill-switch-drill-wp33.md`. The Railway global switch is a variable change and a redeploy, so its time is unmeasured until you run `--stopwatch global`. Pilot gate 6 is evidenced for the mechanism only until then.
- **Found (not fixed here):** (1) there is no screen or script to put addresses on the sandbox allow-list (code only: `addAllowlistEntry`), which the Phase A rehearsal (checklist step 10) and the WP-34 dry run need; (2) the SES runbook still says `send_enabled` is set by SQL and the rate card by code (the Settings screen from WP-22 replaced both); (3) the From name can only be changed by rotating the account (no Settings field), so the sender-name fix needs an operator or the API. The legal items (agreement, hosting, classification, başlık documents) are listed as **[LC]**: nothing in the kit is a compliance claim.
- **Next:** WP-34 (business-start dry run: a fresh synthetic tenant from zero using only the kit; close finding 1 first), WP-31 (security hardening). WP-28 stays blocked on Alaris's documentation.

## 2026-11-23 · WP-30 Sandbox end to end across the test ladder
- **Done:** one scenario on real Postgres and the real HTTP stack (`server/src/__tests__/engage/engageSandboxE2E.integration.test.ts`, 18 checks, about 5 s, runs in CI; `npm run engage:e2e`): a synthetic bookstore tenant onboarded through the Settings API, the synthetic CSV imported, eight hand-made customers for the eight ways a message may or may not go out, a "WhatsApp, else email" journey with approval, duplicate triggers and concurrent executors, shuffled and duplicated delivery reports, an email and a WhatsApp campaign during which customers unsubscribe, revoke in İYS and reply STOP, 90 simulated carts, both kill switches timed in the middle of a batch, the audit trail of all 325 messages, results against SQL, a second tenant, the ops check and the scheduled path. Pilot gates 4 to 8 each have evidence. Report: `docs/quality/e2e-report-wp30.md`.
- **Verified:** server full suite 2339 passed, 9 skipped (205 files, scratch PostgreSQL 17); both `tsc` clean. Broke the code 8 ways: 6 caught at once (consent, suppression, allow-list, tenant switch, both global-switch checks, duplicate trigger), 2 equivalent for stated reasons (one of two global-switch checks; allow-list tenant scope, which row-level security repeats).
- **Ladder:** step 1 done; step 2 (Twilio) not built and not needed; step 3 blocked (Alaris docs); step 4 not eligible for SMS (no account, docs or notice) and already done for email (WP-12) and WhatsApp (WP-40) in sandbox; nothing live was sent.
- **Found:** a campaign counts customers who have consent but no usable address (7 of 72 here; the gate blocks them as `no_recipient`, so nothing wrong is sent, but the numbers are high); a revocation carries the customer's own time, so a message sent before we pull it shows as sent with a revoked consent "in force" (true timeline; the İYS pull interval matters). Neither fixed here.
- **Not shown:** anything real, a browser run (Playwright not run), load, live-mode rules, the pg-boss schedule itself (the WP-40 live check exercised it). Meta still has to approve `messign_live_check`.
- **Next:** WP-33 (onboarding kit; includes the kill-switch drill on Railway with a real timer), WP-31 (security hardening). WP-28 stays blocked on Alaris's documentation.

## 2026-11-23 · WP-40 follow-ups: rotation keeps the daily-limit count
- **Done:** the daily limit of new customers, the count and waiting messages on the Settings card, and the last delivery report now follow the number's rotation chain, not one account id (a token renewal used to restart the count; the new test fails on the old code). The template panel is titled "New template". "Card does not refresh after Check now" could not be reproduced on the live site; a regression test covers it. ADR-025 updated.
- **Remaining:** approve `messign_live_check` at Meta, then verify the template webhook and header and link-button values; operator steps from WP-29.
- **Next:** WP-30 (sandbox E2E).

## 2026-11-23 · WP-40 live check with the Meta test number
- **Done:** ran the live check on the production API and database (sandbox): the template listing, a send with its delivery report through the new account's webhook, and a campaign sent from the website (template, segment, campaign). Results are in ADR-025 ("Live check with the Meta test number"). Tools: `engage:whatsapp-check` gains `--rotate`, `--templates`, `--header-param`, `--button-param`, and reuses an existing customer that owns the number; the runbook has "Live check of templates (WP-40)".
- **Found:** the website hid the engage sections because the Vercel build had no `VITE_PRODUCT_SURFACE` (now `all`, with the platform organization enabled); the test number needs sandbox mode and a script-only allow-list; the Meta callback is one URL per app; the daily-limit count restarts after a token rotation (not fixed).
- **Remaining:** approve `messign_live_check` at Meta, then check the template webhook and the header and link-button values; fix the rotation gap and two small screen bugs; the operator steps from WP-29 (alert webhook, restore drill).
- **Next:** WP-30 (sandbox E2E).

## 2026-11-23 · WP-40c Operating WhatsApp: Settings card and alerts
- **Done:** ADR-025 addendum. Settings > WhatsApp (`GET /api/engage/whatsapp/setup`): checklist, webhook URL with Copy and the fields to subscribe, last delivery report and template update, the template check with Check now and failures in words, the daily limit against customers messaged and messages waiting, the templates in use with Meta's status, WhatsApp readiness. Alerts: `whatsapp_template_unhealthy` and `whatsapp_template_check_failing` (attention items, so Settings shows them at once), `whatsapp_frequency_limited` and `whatsapp_pacing_holding` (ops rules per account); operator text and plain-English Settings text for each. `engage:add-account --whatsapp` preset with warnings for missing ids. No migration.
- **Found:** `engage:add-account` turned every number-looking config value into a JavaScript number; a 16- or 17-digit Meta id (`waba_id`, `phone_number_id`) would have lost digits. Keys ending in `_id` now stay text.
- **Tests:** server 7 integration (setup view and its HTTP route, admin-only and secret-free; missing `waba_id`, public address, account; pacing counts and the day-old hold; paused and red templates in use; unused templates not alerted; check failing three times and clearing; 131049 counted), unit for the rules, operator text and the add-account preset; client 6 (card, copy, check, failures, no account, alert texts).
- **Remaining:** the live check with the Meta test number (needs you: the runbook's steps, then results into ADR-025). Operator: migration 137, `waba_id` on the account, subscribe `message_template_status_update`.
- **Next:** WP-30 (sandbox E2E).

## 2026-11-23 · WP-40b WhatsApp in journeys, campaigns, segments and customer entry
- **Done:** ADR-025 addendum. Journeys: message steps on email or WhatsApp (template of the step's channel, checked on save, approval and activation), the engine sends WhatsApp steps through the WhatsApp account; activation refuses a template Meta would not take, and a marketing template on a transactional step. Branches may read `consent.<channel>` and `reachable.<channel>`; the editor has a "WhatsApp, else email" preset. Segments: `consent.whatsapp`, `contact.email`, `contact.phone`. Campaigns follow the template's channel (WhatsApp consent and a number; readiness per channel; `template_not_sendable`; results show messages waiting for the daily limit). "Add customer" records WhatsApp consent with evidence. Templates: create and version WhatsApp templates in the app, filled in from what Meta lists. Copy drafts stay with email steps. No migration.
- **Tests:** server 11 integration (fallback journey end to end: WhatsApp to the reachable customer, email to the one without consent, without a number, or stopped, once each; channel mismatch; activation by Meta status and mode; segments; WhatsApp campaign once, without public links, refused when paused, paced past the daily limit; customer entry), 5 definition and evaluator unit; client 9 (campaign, customer form, editor channel and preset, WhatsApp template form, journey form).
- **Remaining:** 40c (Settings WhatsApp card, ops alerts for templates, the live check with a Meta test number).

## 2026-11-23 · WP-40a WhatsApp templates in the platform (foundation)
- **Why:** WP-27 could send a WhatsApp template, but no screen, journey, campaign or template in the product could use it; nothing owned that work. Plan for all of WP-40 in `docs/roadmap/wp-40-whatsapp-plan.md` (three PRs); this is the first.
- **Done:** ADR-025. Migration 137 (`templates.channel` allows whatsapp; `whatsapp_template_versions`, `whatsapp_template_status`, `whatsapp_template_events`, `whatsapp_template_checks`, `whatsapp_sync_work` ids only). Registration of how a Meta-approved template is filled (`/api/engage/templates` with `channel: whatsapp`; versions, preview with a real customer, health). Pure renderer. Template check (Meta's listing, all pages; hourly job and on demand) and the `message_template_status_update` webhook, both feeding a per-tenant mirror with history. Gate rules: `template_not_approved`, `template_status_unknown` (live), `template_mapping_mismatch`, `template_category_mismatch` (a marketing template is never transactional), `content_no_opt_out`; account pacing (`account_pacing` defers, `account_limit_reached` refuses what would expire). Adapter: header and URL-button values, template listing; mock Graph API extended. Client: WhatsApp templates labelled in the list, read-only detail with Meta status and value sources, kept out of the email pickers.
- **Found:** the 24-hour default message lifetime would have let every paced WhatsApp message expire as it became sendable; WhatsApp template messages now live 3 days and the gate refuses at once what would expire. Postgres caps regex repetition at 255, so Meta's 512-character template names are checked by length.
- **Tests:** 45 unit, 19 integration (registration API, check with paging and failures, status webhook signed, in order and idempotent, every gate rule end to end through the dispatcher, pacing, isolation), 2 client; isolation suite lists the four tables and `whatsapp_sync_work`.
- **Remaining:** 40b (journeys, campaigns, segments, consent capture), 40c (Settings card, ops alerts, live check). Operator: migration 137 with `npm run db:migrate`; `waba_id` on the WhatsApp account; subscribe `message_template_status_update` in Meta.

## 2026-11-23 · WP-29 Ops: provider health, alerts, error tracking, restore check
- **Done:** ADR-024 and `docs/runbooks/ops-monitoring.md`. Migration 136 (`engage.ops_alerts`, `engage.ops_work` ids only, indexes for the recent-history windows). `engage/ops/`: snapshot (measured per tenant under RLS), pure rules (failing provider, rejected credentials, delivery reports missing, bounce and complaint rates, gate-denial setup problems and spikes, stuck messages, stuck trigger outbox, the tenant attention items), alert lifecycle (open, escalate, remind, resolve), one digest per run to `ENGAGE_ALERT_WEBHOOK_URL`, optional heartbeat, dead-letter depth of the engage queues, in-process error tracking (engage job handlers and every engage `logError`), restore check. Job `engage/ops-check` every five minutes. Settings: open alerts under "Needs attention", a "Delivery health" card. Scripts `engage:ops-report`, `engage:ops-drill`, `engage:restore-check`.
- **Tests:** 17 unit and 14 integration (the drill on real Postgres and HTTP: credentials rejected, failing calls, no price, missing reports, stuck messages, a real HTTP webhook, a webhook that is down, isolation, Settings routes, restore check including tampering), 3 client; the isolation suite lists `ops_work` and `ops_alerts`.
- **Restore drill (local, 2026-11-23):** `pg_dump -Fc` of a 470 MB PostgreSQL 17 database took 30 s, `pg_restore` 1 min 50, all checks passed, counts identical to the live manifest.
- **Remaining:** set `ENGAGE_ALERT_WEBHOOK_URL` and `ENGAGE_OPS_HEARTBEAT_URL` on Railway and run `engage:ops-drill`; run the restore drill against Railway's backups (D-17); thresholds are first guesses to tune with real traffic. SMS health follows when WP-28 has an adapter.
- **Next:** WP-30 (sandbox E2E). WP-28 stays blocked on Alaris's API documentation.

## 2026-11-22 · Webhook URLs follow rotated accounts
- **Done:** a provider's callback URL contains the account id, and rotation creates a new id, so rotating credentials broke the URL Meta (and the SES SNS subscription) held. `engage/webhookAccount.ts` now resolves the URL's account to the active account of the same `supersedes_id` lineage; the handshake and signature use that account's secrets, so rotated-out secrets stop working. Tests: `engageWebhookRotation.integration.test.ts` (chain of rotations, changed number, revoked lineage, another provider, tenant isolation). ADR-023 addendum and both runbooks updated.
- **Remaining:** Meta's callback is one URL per app (several numbers or tenants under one app need a design); a real WhatsApp number; wording for a new template.
- **Next:** WP-33 (onboarding kit).

## 2026-11-22 · WP-27 live check with a Meta test number
- **Done:** the live check passed for sending, the webhook handshake and signature, delivery reports, a STOP reply (revoked, suppressed, recorded without text or number) and the gate blocking the next marketing send. Details in ADR-023. `npm run engage:whatsapp-check` (prepare, send, report, and `--webhooks --subscribe`); PR #56.
- **Found:** delivery reports needed the app subscribed to the WhatsApp Business Account itself, not only a callback and fields; now a runbook step and a script mode.
- **Remaining:** Meta's `user_preferences` stop and error 131050 need a marketing-category template; the sender name and logo (the test number's profile cannot be edited) need a real number registered to the account, with the display name approved by Meta (Dora logo prepared); the message wording needs a new template approved by Meta; a permanent system-user token before anything lasts longer than a day.

## 2026-11-22 · WP-27 WhatsApp Cloud API adapter
- **Done:**
  - ADR-023 and `docs/runbooks/whatsapp.md`. Built from Meta's **official** documentation (developers.facebook.com, read 2026-11-22). Migration `135_engage_inbound_events.sql` (`engage.inbound_events`: one row per customer message or preference change, by Meta's id; no text, no number; append-only).
  - `engage/whatsapp/`: the adapter (Messages API, approved templates with positional variables, text inside the 24-hour window; error codes read as `wa_<code>`, retried or final as in Meta's table; not idempotent, documented), the rules (`format.ts`: signature, handshake, webhook parsing, opt-out words, error classes), inbound handling, and a mock Graph API with Meta's webhook payload builders. Provider `whatsapp_cloud` registered with the other adapters; contract extended with `parseInbound`, `verifyWebhookChallenge` and an opt-out flag on errors and events.
  - Webhooks: `GET /api/engage/webhooks/:accountId` answers Meta's handshake; `POST` verifies `X-Hub-Signature-256` over the exact bytes, applies sent, delivered, read (as delivered) and failed reports once whatever Meta retries, and reads customers' messages and preference changes.
  - **Every way a customer says stop is honoured:** a STOP-like message (whole message, Turkish or English), Meta's `user_preferences` stop, and error 131050 (on the send or in a failed status) revoke WhatsApp consent (source `stop_keyword`) and suppress the number for WhatsApp; email and SMS are untouched; a `resume` is not a grant.
  - **A bug found on the way:** the server's JSON parser consumed `application/json` bodies before the webhook route, so every WhatsApp webhook would have been refused (SES worked because SNS posts `text/plain`). `engage/jsonBodyParser.ts` leaves `/api/engage/webhooks/` alone; the test app uses the same parser.
  - Gate: marketing needs a template (as before) and now `content_template_invalid` for a name WhatsApp could not have. Acceptance, with the real gate: a customer with email and SMS consent but no WhatsApp consent is blocked (`no_consent`), with it the template is sent to the mock. Breaking the gate's consent rule or the parser makes the tests fail.
  - Tests: 28 integration, 36 rules unit, 17 adapter-against-mock. Two existing tests changed on purpose: the route-guard check now expects the two `/webhooks/:accountId` routes (POST and the GET handshake), and the webhook test that expected a JSON body parsed upstream to be refused now expects it to be read as exact bytes. Server 2167 pass / 9 skipped (198 files), `tsc` clean; no client change.
- **Remaining:** **the mock follows Meta's documentation, not Meta: the first live check with a Meta test number is the first onboarding step** (runbook). Customers who use a WhatsApp username may reach us only with a business-scoped user id, so their STOP cannot be matched (recorded as unmatched). Not done: journeys that send WhatsApp (the message step is email only), template management from Messign, a Settings screen, media and interactive messages. Migration 135 needs `npm run db:migrate` on the development database.
- **Next:** WP-33 (onboarding kit), with the WhatsApp, İYS and email items in one checklist.

## 2026-11-22 · Engage screens: date-attribute journeys, İYS card, "needs attention"
- **Done:**
  - **Journey form:** a trigger "Around a date in the customer's record" with the attribute, the days from the date (negative is before) and the local time. Re-entry is fixed at "enter again" with the reason shown, and the saved definition always says `after_exit` (the server requires it). Opens existing date-attribute journeys instead of sending them to JSON.
  - **Settings > İYS:** the account (provider, mode, İYS and brand numbers; never credentials), health, opt-outs waiting for İYS (late, near the limit, past it), reported, skipped, refused, how fresh the pull is, and a Check connection button that shows İYS's own code. Without an account it says the credentials are added by the Messign contact and never typed in the browser.
  - **Needs attention:** `GET /api/engage/settings/attention` (admin) derives items from existing state, nothing stored: the email domain lost by the scheduled re-check (the domain and what failed) and the İYS sync late, at risk, refused or stale. Shown first on Settings, in words, and as a red or amber dot on the Settings tab; gone when the cause is. ADR-020 point 9.
  - Tests: 10 server integration (attention), 3 form, 1 editor flow, 8 Settings (İYS card, attention card, dot, not asked for non-admins, a refused request gives no dot). Server 2086 pass / 9 skipped, client 708 pass, both `tsc` clean. No migration.
- **Remaining:** no email or other message to the tenant (needs a Messign sender identity: a separate decision); the date runs and İYS pushes are not listed in the UI (only counted); the scheduled check clearing the email item because the account is gone is not an alert (the admin did that).
- **Next:** WP-27 (WhatsApp) then WP-33 (onboarding kit), so the checklist includes the WhatsApp items once.

## 2026-11-22 · WP-26 İYS client, mock İYS and sync
- **Done:**
  - ADR-022 and `docs/runbooks/iys-sync.md`. Built from İYS's **official** API documentation (apidocs.iys.org.tr, 3.2.4, read in the browser: the page is built client-side, so a plain fetch sees nothing). Migration `134_engage_iys_sync.sql`: channel `iys` for channel accounts (the tenant's own İYS number, brand number, API user and password, encrypted like every credential; one active per tenant; can carry no message), `engage.iys_outbox` (push queue, filled by a trigger on the consent ledger in the opt-out's own transaction), `engage.iys_changes` (each pulled movement once, no address), `engage.iys_sync_state`, `engage.iys_sync_work` (ids only, on the isolation allow-list).
  - `engage/iys/`: client (token and refresh, brands, the idempotent v2 add-consent, the movement listing with `after`; İYS's error codes, `X-Trace-Id`, per-second and hourly limits), `sync.ts` (push: every documented answer ends a report as sent, skipped or failed, with backoff and the three-business-day limit; pull: applied as source `iys`, newest decision wins, the marker moves with its page), `report.ts` (SLA monitor), `job.ts` (every ten minutes), `mock/mockIysServer.ts` (the same specification, with its validation and error codes), `npm run engage:iys-mock`.
  - `GET /api/engage/settings/iys` (connection and SLA report, never credentials) and `POST /api/engage/settings/iys/check`, admin only.
  - Acceptance, against the mock: a recipient revokes in İYS, the pull applies it, and the real send gate blocks the queued message (`no_consent`) while a bystander's is sent; an opt-out recorded locally is queued with its record and reaches İYS. Breaking the revocation mapping on purpose fails the acceptance test.
  - Tests: 45 integration, 19 client against the mock, 8 format and 5 report unit. Server 2085 tests, client 696, both `tsc` clean.
- **Remaining:** **the mock follows the documentation, not a real İYS: the first live check with a tenant's sandbox credentials is the first onboarding step** (runbook). The opt-out source values we report (`HS_EPOSTA`, `HS_MESAJ`, `HS_WEB`, `HS_EORTAM`) are a reading of the documented definitions and need confirming with İYS. Not done: pushing grants, the reconciliation file and the first import of what İYS holds, a gate rule while the pull is stale, a Settings screen, an alert beyond the report, a readiness item for the tenant's IP registration with İYS. İYS's limits are per IP, shared by all tenants on this server. Migration 134 needs `npm run db:migrate` on the development database.
- **Next:** WP-33 (onboarding kit), or WP-27 (WhatsApp).

## 2026-11-21 · WP-25 Date-attribute trigger and florist occasion reminder
- **Done:**
  - ADR-021. Migration `133_engage_date_attribute_runs.sql`: `engage.date_runs` (one claim row per journey and local day, counts, keyset cursor, guard against changing a finished run, forced RLS, no delete), enrollment trigger kind `date`, and `engage.due_date_work` (ids only, added to the isolation allow-list).
  - `engage/journeys/dateTrigger.ts`: a run once per local day at `at_local_time` of the tenant's zone; enrolls customers whose date attribute (month and day, any year) is `offset_days` away, with the key `date:<occasion day>:<customer>`, so once per occurrence and again next year. Latest due day only (missed days are not made up), first run after activation, 29 February celebrated on 28 February in a year without one, values matched as text (garbage never matches or errors), erased customers excluded. The tick and the tenant tick run it; summaries gain `dateRuns`.
  - A date-attribute definition must use `re_entry: after_exit` (otherwise next year's occasion would be refused silently).
  - `engage/journeys/occasionReminder.ts`: the florist reminder (template `occasion-reminder`, one marketing email, holdout 10%) installed as a draft journey `occasion-<attribute>`; `npm run engage:install-occasion`. `GET /api/engage/journeys/:id/date-runs`.
  - Tests: 17 integration (a whole year of 365 daily runs on 60 customers plus leap days, garbage values, an erased customer and a second year; repeats and two workers; lease takeover; offsets; local time and time zone; missed days; cap; tick filters; isolation; the installer; the template message; API; guards) and 10 unit. A deliberate break of the leap-day rule fails the year test. Seeder and foreign-key index added for the new table. Server 2000 pass / 9 skipped (190 files), client 696 pass (118 files), both `tsc` clean.
- **Remaining:** the journey form on the Lucy page cannot create a date-attribute journey (an admin needs the operator script or the API); nothing is shown for date runs in the UI; one journey per attribute. Migration 133 still needs `npm run db:migrate` on the development database.
- **Next:** WP-26 (İYS client and mock server), or WP-33 (onboarding kit).

## 2026-11-21 · WP-39 follow-up: scheduled email domain re-check
- **Done:**
  - Migration `132_engage_email_domain_recheck_work.sql`: `engage.email_domain_recheck_work(limit, orgs)`, a `SECURITY DEFINER` list of organization ids whose item is set and whose latest check is over 23 hours old (over 1 hour if it could not reach DNS). Added to the reviewed list in the isolation test.
  - `recheckEmailDomain` and `recheckDueEmailDomains` in `engage/settings/emailDomain.ts`, and an hourly pg-boss job (`engage/email-domain-recheck`, `emailDomainJob.ts`, registered in `index.ts`). A pass renews the item, a real failure removes it, and a check whose only failure is `lookup_failed` keeps it and is tried again within the hour. An account that is gone or doubled removes the item; an account moved to another domain is checked on that domain.
  - Evidence rows of the scheduled check have `checked_by` empty; the Settings card says "checked automatically". ADR-020 point 8, runbook and backlog updated.
  - 11 new integration tests; one existing test (isolation allow-list) updated. Server 1974 pass / 9 skipped (188 files), client 696 pass (118 files), both `tsc` clean.
- **Remaining:** an alert to the tenant when the item is removed (no email or in-app notice yet); trying the Email domain card in a browser (needs a tenant admin account). Migration 132 still needs `npm run db:migrate` on the development database.
- **Next:** WP-25.

## 2026-11-20 · WP-39 Email domain authentication check
- **Done:**
  - ADR-020. Migration `131_engage_email_domain_checks.sql`: `engage.email_domain_checks`, forced RLS, append-only (the engage role can read and insert, not update or delete).
  - `engage/settings/emailDomain.ts`: for the domain of the one active email account's From address, a read-only DNS lookup of SPF (exactly one `v=spf1` TXT), DKIM (a CNAME or a TXT with a key at each selector the admin names, 1 to 5) and DMARC (exactly one `v=DMARC1` TXT with a valid `p=`). A failed lookup (timeout, server error) is `lookup_failed`, never a pass. No named selector is a failure. The lookups run outside any transaction; a result for an account that was replaced meanwhile is discarded.
  - `GET /api/engage/settings/email-domain` and `POST /api/engage/settings/email-domain/check` (admin, one check per ten seconds per tenant). A pass sets the readiness item `email_domain_authenticated`; a failure removes it. `PUT .../readiness/email/email_domain_authenticated` is now refused (400): the item is no longer a statement.
  - A pass older than 30 days no longer counts in live mode (gate and campaign readiness); the other readiness items do not expire.
  - Settings: an Email domain card (sending domain, DKIM selectors, Check now, what was found and what is missing) and a read-only row for the item. `send-a-campaign.md` says how to get the item.
- **Verified:** `engageEmailDomainUnit.test.ts` (37): SPF, DMARC and DKIM rules, failed lookups, inputs, what is looked up. `engageEmailDomain.integration.test.ts` (13, real Postgres, HTTP, fake DNS): pass sets item and evidence with no record text logged; failure clears it; selectors reused; invalid input stores nothing; throttle; manual record refused; account problems; account replaced mid-check; timeout is a failure; tenant isolation; append-only; 30-day expiry. `engageGate.integration.test.ts` gained the live-mode expiry test; `engageSettings.integration.test.ts` now gets the item from a check. Client `EngageSettings.test.tsx` gained 7 tests. Mutations caught: allowing a manual record, and dropping the expiry in the campaign readiness and in the gate. Server suite 185 files, 1963 tests; client 118 files, 695 tests; both `tsc` clean.
- **Not done:** no scheduled re-check or alert (a dropped record is caught when the pass expires or on a re-check); SPF includes are not followed; a From domain whose DMARC lives only on the parent domain fails; no proof that the provider may send for the domain; SMS and WhatsApp have no equivalent. Not run against a real domain's DNS (tests use a fake resolver).
- **For you:** run `npm run db:migrate` to apply 131 (additive: one new table). Nothing else changes for a tenant that is not live.

## 2026-11-20 · Custom domain and email-auth follow-ups (docs only)
- **Done:**
  - `www.messign.com` now serves the app from Vercel. The `www` CNAME at GoDaddy points at Vercel's target. A first attempt left off the final `.com.` of the target, so Vercel stayed "Invalid Configuration" until the record was corrected. Vercel shows the domain valid with its certificate, and it loads over HTTPS.
  - `docs/VERCEL_FRONTEND_DEPLOYMENT.md` has a Custom domain section (records, what not to touch, the apex still open). `docs/runbooks/ses-sandbox-setup.md` now gives `https://www.messign.com` as the example for `ENGAGE_PUBLIC_APP_URL`, and a duplicated step 7 there is removed.
  - Backlog: WP-33's onboarding checklist now includes setting the sender name and matching the email account's From name. New WP-39 (email domain authentication check: SPF, DKIM, DMARC, set the readiness item from the DNS result).
  - Earlier in this session, migrations 129 and 130 were applied to the development database (the one in `server/.env`), and the sender identity check found no mismatch: the one tenant there has no sender name set.
- **Not done:** the apex `messign.com` still points at GoDaddy's site builder, so Vercel shows it invalid. Switching it takes the site builder page down, so it waits for a yes. `ENGAGE_PUBLIC_APP_URL` on Railway still needs changing to `https://www.messign.com` before any marketing email goes out. GoDaddy's DNS page 2 (SPF, DMARC, MX) was not read.
- **Next:** WP-39 is not started. WP-25 is next in the backlog.

## 2026-11-20 · Sender name (follow-up to WP-24; not a backlog WP)
- **Done:**
  - Migration `130_engage_sender_name.sql`: `engage.tenant_settings.sender_name` (1 to 80 characters, one line, no `< > { }`, trimmed; the database enforces it).
  - `{{sender_name}}` is a system variable, like `{{unsubscribe_url}}`. It is filled from the tenant's setting when a message is made and in previews. Without a name the render is refused (missing variable), so the send gate denies the message. No fallback is allowed.
  - `PUT /api/engage/settings/sender` (admin): trims, refuses markup, braces, line breaks and more than 80 characters, with the field named. Settings view shows `senderName`.
  - Copy drafts may use `{{sender_name}}` in a sign-off, for both purposes. The prompt tells the model to write that placeholder and nothing else.
  - Client: a Sender name card in Settings (with a "not set" warning), and the template form's hint mentions the placeholder.
  - One sender identity: the send gate denies an email (`sender_identity_mismatch`, rule `sender`) when the channel account's From display name (`from_name`) and the tenant's sender name are both set and differ. Quotes and whitespace do not count. Before this, a message could be signed with one name and sent from another. `sanitizeDisplayName` is shared by the adapter and the gate, so they compare the same text. The client decision text covers the new code.
- **Verified:** `engageSenderNameUnit.test.ts` (10): the placeholder renders, is refused when missing, cannot have a default; drafts may use it; input rules. `engageSenderName.integration.test.ts` (5, real Postgres, HTTP): admin only; another tenant has no name; refusals with the field named; the database refuses markup even when bypassed; a message carries the name, or a render error without one; the preview names the missing variable. A mutation that invents a fallback name is caught by the preview and message tests. Client: `EngageSettings.test.tsx` gained two tests (save, refusal). Identity: three unit tests in the same file. `engageGate.integration.test.ts` gained a real-Postgres test: a mismatch is denied, a match and an account with no From name are allowed. A mutation that disables the rule fails that test. Server and client `tsc` clean.
- **Not done:** the sender name is one name for the whole tenant; no per-template sender (it would add a second identity, the thing this closes). The sending domain is not checked: `email_domain_authenticated` is still a manual readiness attestation. Real SPF/DKIM/DMARC checks belong to the email verification work (its own WP, not started). A tenant without a name cannot send any message that uses the placeholder until it is set.
- **For you:** run `npm run db:migrate` against production to apply 130 (additive: one nullable column). Each tenant admin then sets the name in Settings. Check each email account's `from_name` matches the tenant's sender name, or the gate will deny those emails.

## 2026-11-20 · WP-24 follow-up (approval panel for AI copy drafts)
- **Done:** a copy drafts panel in the Lucy page's Templates section (`CopyDraftsView.tsx`): a count of drafts waiting, the queue by status (waiting, approved, rejected), each draft's subject and copy in a sandboxed frame with its brief, and approve or reject for tenant admins. Admins also ask for a draft: journey, one of its message steps (only the steps, from the latest version), language and brief, with the brief's length checked before sending. A refusal shows each reason in words (`copyDraftText.ts`), and nothing is saved. Approval reports the new template version; a step that pins a version is told so.
- **Verified:** `CopyDrafts.test.tsx` (11 tests): the reason texts, the message-step list, the brief rule, the queue for admins and for members (no decision buttons, no ask form), approve and reject calls, the request body, the refusal list, the count on the Templates entry. `tsc` clean.
- **Not done:** a real-model quality check. This environment has no model key (`server/.env` is absent), so no draft was produced by a real model. A message step in the journey editor does not link to drafting yet; drafting starts from the panel.
- **Next:** WP-25 (date-attribute trigger and florist occasion template).

## 2026-11-20 · WP-24 (AI copy drafting for message steps, gatekeepers, approval queue, no PII)
- **Done:**
  - Migration `129_engage_copy_drafts.sql`: `engage.copy_drafts` (one proposed template version per message step; forced RLS). Content is fixed at insert; the engage role can update only the decision columns, and cannot delete.
  - `engage/copy/copyDraft.ts`: `POST /api/engage/copy-drafts` (admin) takes a journey id, a message step id, a brief and a language (`tr` or `en`). It reads the step's template, purpose and pin and the trigger's event name, and no customer data. The brief is screened for personal data. The prompt is built from fixed text, the purpose, the event name and the brief, and is screened once more before the call. The call goes through the existing gateway (`generateText`, tier `complex`, metered by WP-23, budget checked first). The answer must be one JSON object and must pass the gatekeepers. What passes is queued as a pending draft.
  - Gatekeepers, all returning codes and never the copy: personal data in the output (by kind); the template renderer's rules (`checkTemplateContent`, now exported); a variable allowlist (`first_name` with a fallback, and `unsubscribe_url` for marketing only); the unsubscribe rule (marketing must have it, transactional must not).
  - `GET /api/engage/copy-drafts[/:id]` (any engage user, optional `status`), `POST .../:id/approve` (creates the next template version in the same transaction as the decision, through `addTemplateVersionOn`), `POST .../:id/reject`. Approval and rejection happen once (409 after that).
  - `gateway.ts` re-exports `AiBudgetExceededError`, so engage imports the error through the gateway, which the import lint allows.
  - ADR-019 records the decisions.
  - Second real-model run: no invented links and no repeated greeting, but the copy referred to a button and to links that do not exist, signed off with an invented team name, and made claims about demand and stock the brief did not give. Added the gatekeeper codes `link_reference` and `sender_name`, and prompt rules on sender names, links and claims. Still open: the sender's name is to be set by the tenant (a sender setting and template sign-off), which is a follow-up work package, not done here.
  - Real-model check (2026-11-20, five briefs, Claude through the gateway): all five passed the gatekeepers, but reading the copy showed two defects, now fixed with tests. The model wrote an invented shop address (`https://www.example.com/cart`) and a bare path (`/sepet`), and it repeated the greeting before the first-name placeholder ("Merhaba Merhaba"). Two new gatekeeper codes: `link_not_allowed` and `greeting_repeated`; the prompt now says where the greeting and links go. Re-run the check to see the effect; the gate now refuses these cases regardless of the model.
  - Deeper pass (same session): the detector now reads text after NFKC normalisation and with invisible characters removed (full-width digits, zero-width spaces); it catches spelled-out emails ("ayse [at] example [dot] com", "ayse at gmail dot com"), Turkish-domain emails, dotted phone groups and national ids typed in groups. A model-call failure logs the error's name and status only, because a provider's error text can echo the request.
- **Verified:**
  - **PII-in-prompt test** (`engageCopyDraftPii.integration.test.ts`, real Postgres 17 with pgvector, HTTP, model stubbed to record prompts): two customers with names, emails, phones and an address exist; no name, email, phone, address or profile id reaches the system or user prompt, and the brief and event name do. Plus: personal data in the brief refused before any model call; personal data in the reply refused by kind and nothing stored; marketing without the unsubscribe link and transactional with it refused; a non-JSON reply, a model error (502, the error text not echoed) and a budget refusal (402) store nothing; non-admins get 403; approval adds version 2 and the template's latest version carries the drafted subject; a second decision gets 409; a rejected draft never becomes a version; tenant B cannot read, approve or reject tenant A's draft; no message row is created.
  - **Mutations** on the real path, both caught: a profile's attributes added to the prompt (the PII test fails); the brief screen disabled (the brief test fails).
  - `engageCopyDraftGates.unit.test.ts` (43): detector shapes (email, TR phone forms, TR IBAN, 11-digit id, Luhn card), ordinary copy not flagged, the gatekeeper rules one by one, the output parser.
  - Isolation suite and schema-index suite cover `copy_drafts` (seeder registered).
  - Full server suite on a scratch Postgres 17 (port 5499, not the local messign database): 181 files passed, 2 skipped, 1885 tests passed, 9 skipped. Server `tsc` clean. Full client suite: 117 files, 675 passed. Client `tsc` clean.
- **Not done:**
  - Number words ("beş üç iki") and other spelled-out digits are not detected.
  - No UI. The API is the queue; a panel on the Lucy page would be a separate package.
  - Names and street addresses typed into the brief are not detected (no reliable shape). The design keeps profile data out of prompts, but the admin must not type customer names into a brief. The PR says so too.
  - Quality of drafted Turkish copy has not been judged; no real model call was made in tests (the model is stubbed).
  - A step that pins a template version keeps that version, so an approved draft reaches it only after the journey points at the new version. The draft response reports the pin.
  - Self-approval is allowed (D-13 open), as for journeys.
  - Copy is not checked for compliance claims beyond the system prompt's instruction; brand words and tone rules are not enforced.
- **For you:** run `npm run db:migrate` against production to apply 129 (additive: one table, its policy and grants; no data touched). No environment variable is needed; the AI budget applies as it does elsewhere.
- **Next:** WP-25 (date-attribute trigger and the florist occasion template). If you want drafting in the Lucy page, that is a new work package.

## 2026-11-14 · Marketing counter MC-06
- **Done:** The picture step keeps look, frame, and the Ultra reference warning. The scene line is the sentence Fal receives. Regenerating an offer uses the look saved on that offer, even when the request asks for another. Client and server tests passed. Dora’s offer was opened in the browser. Regenerate was not clicked.
- **Next:** MC-07. The journey email sits on the offer: subject, product, price, window, unsubscribe. The builder is only for layout.
- **Blockers:** none for MC-07. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Marketing counter MC-05
- **Done:** An empty shop is a card with New offer. A failed list shows the error and Try again. Switching shop clears a product that is not on that list, including the shot lines, and returns to Product. An open offer that is not on the new shop closes. Kitapyurdu shows Kürk Mantolu Madonna and not Dora. Client tests passed. The switch was checked in the browser without saving.
- **Next:** MC-06. Picture step keeps look, frame, reference, and regenerate. The scene line matches the Fal sentence.
- **Blockers:** none for MC-06. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Marketing counter MC-04
- **Done:** The home and the offer use one paper background and one white card. The still is the large part of the card. The home has no violet glow, paper-plane burst, or zeroed stats. Pipeline and the other rooms were left as they were. Client tests passed. The counter and Dora’s offer were checked in the browser.
- **Next:** MC-05. Empty, error, and tenant-switch states. Switching shop clears a product that is not on that list.
- **Blockers:** none for MC-05. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Marketing counter MC-03
- **Done:** Opening an offer from the counter shows the product, the still, and the caption. The score, hashtag tools, timing tools, and the Instagram access-token field are off that screen. Publish stays off, with no share button. Client tests passed. Dora’s offer was opened in the browser: the still and caption were on the panel.
- **Next:** MC-04. Shop-window theme on the home and the offer. One background, one card, the still large.
- **Blockers:** none for MC-04. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Marketing counter MC-02
- **Done:** New offer is five steps at `/marketing/offer/new`: product, picture, words, preview, Looks good. A product drop cannot leave Product without a product. Cart skips the picture. Looks good saves a draft and does not schedule, post, or ask Lucy. The Instagram create modal is no longer opened from the counter or from Lucy. Client tests passed. The page was walked in the browser through Looks good without saving.
- **Next:** MC-03. The content slide-over opens this same offer. Token, score, hashtags, and timing leave it.
- **Blockers:** none for MC-03. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Marketing counter MC-01
- **Done:** `/marketing` is the shop counter. It lists offers for the selected shop, with the still, price, and step. Lucy stays closed until Ask Lucy. More still opens pipeline, calendar, builder, intel, brand, funnel, campaigns, and sandbox, unchanged. New offer opens the existing form and was closed without sending. Kitapyurdu shows Kürk Mantolu Madonna. Lilyana shows Papatya buketi. Messign shows Dora and does not show the book. Client tests passed.
- **Next:** MC-02. New offer becomes five steps, and the create modal stops being the way in.
- **Blockers:** none for MC-02. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Marketing counter roadmap
- **Done:** The 120-day shop-counter plan is in `docs/roadmap/marketing-counter-120-day.md`. Every current marketing tab has a fate. Eighteen packages, MC-01 through MC-17, are on the backlog. The home becomes an offer list. Lucy becomes a drawer. The create modal and the content detail become one offer page. Calendar, builder, brand, campaigns, and intel are later rooms. Sandbox and the old redirects leave the nav. No screen was rebuilt in this session.
- **Next:** Engage WP-02. The first counter session, if this track is chosen, is MC-01.
- **Blockers:** none on the document. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Still look on the form
- **Done:** The create form has a Look menu with all ten image looks: photoreal, modern noir, vibrant lifestyle, minimal flat-lay, editorial, product spotlight, team culture, data visualization, seasonal, and phone camera. The scene sentence opens with the chosen look, and that look is the style sent with the still. An empty look stays photoreal. “AI” in a materials line stays capitalized. Regenerate offers the same ten looks. Sheet and scene tests passed. No new Fal call.
- **Next:** Engage WP-02.
- **Blockers:** none on this package. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Aim the still from the form
- **Done:** The offer sheet now keeps `materials`, `in_frame`, and `keep_out`. Those lines do not open the truth gate. The Fal scene leads with the physical object, names the product as the title, then the shop, then the shot lines. A price or a claim in those lines is dropped. An empty materials line still falls back to the truth-row prose. The create form is Offer, Picture, and Copy. The live scene line matches the sentence Fal receives. A picked book fills materials, place, and price, and the visual box becomes caption direction. Cart hides the picture block. A product drop with no product still does not start. Sheet, scene, modal, and detail tests passed. Client and server typechecks are clean. No new Fal call, schedule, or publish.
- **Next:** Engage WP-02.
- **Blockers:** none on this package. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Content production: two real drafts
- **Done:** CP-10. Bookstore offer `34c309d2-7dc9-425c-ab67-a7b8e90f4e51` is a square Flux Pro still of Kürk Mantolu Madonna at Karaköy kitapçı vitrini, with a Turkish caption, sheet price ₺189, and an unsubscribe line on the email. Florist offer `b6a42c85-2cc5-4b06-916d-f29e9db2cc10` is Papatya buketi at Nişantaşı çiçekçi tezgahı, window 2026-11-16..2026-11-22, email price ₺450. Ultra reference strengths 0.15, 0.4, and 0.7 were tried. **0.7 kept the bouquet.** No strength kept a shop counter, because the reference frame had none. The saved florist still is the 0.7 try. Both offers have a truth id. Stored Fal prompts name the product and the place and do not contain the price. Each still has a seed and a Fal request id. Nothing was scheduled or published. Awkward: the book still became a crowned woman among flowers; book spines had broken lettering; the daisy became a large pink flower; 0.15 painted a broken shop sign; 0.4 painted poster text. Remote storage was unreachable, so the files are local.
- **Next:** Engage WP-02. This content-production track is through CP-11.
- **Blockers:** none on this package. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Content production: studio sheet
- **Done:** CP-09. The create form picks a product from the content tenant. A picked row fills price and place. Price and claim stay read-only. A product drop with no product does not start, and the error names the product field. Occasion keeps the Instagram checkbox. Cart hides format and place. A reference photo is marked as the Ultra path. The detail panel shows the sheet, the scene sent to Fal, and the prompt Fal returned. The saved brief is the sheet. A matching fixture id passes the offer gate. Client tests passed. Server typecheck is clean.
- **Next:** CP-10 (two real drafts) if staying on this track; otherwise Engage WP-02.
- **Blockers:** none on this package. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Content production: email from the sheet
- **Done:** CP-08. The journey email is built from the parsed sheet. Subject is the offer title. Preview is the claim, or the intent when the claim is empty. Product and window are copied when they are set. A filled price writes one price line. An empty price writes none, even when the intent mentions ₺1. The Instagram caption is not in the body. A cart reminder still creates no Instagram row and keeps the opt-out line. Email and cart tests passed. Server typecheck is clean.
- **Next:** CP-09 (studio sheet) if staying on this track; otherwise Engage WP-02.
- **Blockers:** none on this package. Studio still saves a raw topic until CP-09. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Content production: story and reel
- **Done:** CP-07. A story saves 3 to 5 on-screen lines at 9:16. A reel pre-fills from the sheet: shot 1 names the product, the cover prompt names the product and the place, and a claim becomes the hook. The cover request is 9:16 at 1080x1920. Two shots do not save. Five shots round-trip. The export lists the cover URL, hook, shots, caption, and audio. No video file. Reel tests passed. Server typecheck is clean.
- **Next:** CP-08 (email from the sheet) if staying on this track; otherwise Engage WP-02.
- **Blockers:** none on this package. Studio still saves a raw topic until CP-09. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Content production: carousel roles
- **Done:** CP-06. Each carousel slide stores a role and a claim. The roles are cover, product, detail, proof, and close. Five role prompts each name the product and leave the price out. A sixth slide is rejected. Regenerating one slide leaves the other image URLs in place. Slides use the Pro still request. A returned prompt that omits the product does not replace the slide. Carousel tests passed. Server typecheck is clean.
- **Next:** CP-07 (story frames and reel shots) if staying on this track; otherwise Engage WP-02.
- **Blockers:** none on this package. Studio still saves a raw topic until CP-09. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-14 · Content production: feed package
- **Done:** CP-05. A labeled feed sheet is saved only when Fal’s returned prompt still names the product and the place, the frame is square, and the caption stays under 2,200 characters with “Link in bio”, no raw URL, and no second price. A dropped place does not save the image. Regen sends the sheet scene again. Alt text from `[ALT_TEXT]` stays on `visual_description`. A plain topic still saves. Story and reel skip this check. Package tests passed. Server typecheck is clean.
- **Next:** CP-06 (carousel roles) if staying on this track; otherwise Engage WP-02.
- **Blockers:** none on this package. Studio still saves a raw topic until CP-09. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-13 · Content production: Fal Pro and Ultra
- **Done:** CP-11. Flux Pro requests omit guidance, steps, and the negative prompt. Ultra requests use `aspect_ratio` and never `image_size`. A reference photo selects Ultra and sends `image_url`. A shop still sets `raw`. A product in the scene turns enhancement off. A returned prompt that drops the product or the place is retried once and then rejected. An unsafe flag does not attach an image. A Pro size error snaps onto a multiple of 64. Flux Dev keeps guidance and steps, with `acceleration: "none"`. Returned prompt, seed, size, and request flags are stored on the image metadata. Kontext remains the edit path. Fal tests passed. Server typecheck is clean. No live Fal call.
- **Next:** CP-05 (feed package checks the prompt Fal returned) if staying on this track; otherwise Engage WP-02.
- **Blockers:** none on this package. Studio still saves a raw topic until CP-09, so that create path has no product or place for the scene check. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-13 · Content production: scene from the sheet
- **Done:** CP-04. `buildDirectInstagramFalPrompt` builds the still from the product, the truth-row materials, and the place. A bland topic and the raw sheet are not the scene. The prompt has no price, claim, audience, or dates. A bookstore or florist place adds that shop line. Lucy’s system prompt gets the same facts, and the caption language follows the sheet. A brief with no product or place still uses the cleaned image prompt. Prompt-builder, feed, and strategist tests passed. Server typecheck is clean. No live Fal call.
- **Next:** CP-11 (Fal Pro and Ultra request bodies) if staying on this track; otherwise Engage WP-02.
- **Blockers:** none on this package. Studio still saves a raw topic until CP-09, so that create path has no product or place for the scene. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-13 · Content production: offer gate
- **Done:** CP-03. `offerProductionGate` runs in the content workflow and the marketing orchestrator before the generation loop, so a blocked sheet never calls copy or Fal. A sentence with no labels still generates. A product drop with no `truth_id`, a truth id whose passed row does not match, or “50% off” / “indirim” with an empty `claim_id` returns failed with attempts 0. A complete sheet with no discount generates once. Workflow tests: 6 passed. Server typecheck is clean.
- **Next:** CP-04 (scene from the sheet) if staying on this track; otherwise Engage WP-02.
- **Blockers:** none on this package. The studio still saves a raw topic until CP-09, so that create path is not gated yet. The caller must pass the truth row; this package does not load it. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-13 · Content production: merchant truth
- **Done:** CP-02. `listMerchantTruthProducts` reads one organization’s `marketing_product_truth` and approved claims. `internal_only` and `deprecated` stay hidden. `price:` and `place:` come out of the description; a row without a price label has an empty price. A claim tagged `truth:<id>` attaches only to that row. Kitapyurdu’s three rows are named titles. Lilyana’s bouquets now have a price and a place, and still do not name Dora.
- **Next:** CP-03 (gates before copy and Fal) if staying on this track; otherwise Engage WP-02.
- **Blockers:** none on this package. The picker UI is CP-09. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-13 · Content production: offer sheet
- **Done:** The roadmap is in `docs/roadmap/content-production-roadmap.md`, including the Fal Pro and Ultra request rules. CP-01 parses and writes the labeled sheet in `user_brief`. A sentence with no labels stays intent only. An unknown label is ignored. A phone number in the audience and a window that ends before it starts are parse errors.
- **Next:** CP-02 (merchant truth rows) if staying on this track; otherwise Engage WP-02.
- **Blockers:** none on this package. WP-03 still needs a schema-only dump before any new columns.

## 2026-11-13 · Engage: safety and CI baseline
- **Done:** WP-01. Server typecheck is clean. CI uses Node 22 and runs the client and server unit suites. Email, LinkedIn, X, and blog stay on mock unless `SEND_MODE` is exactly `live`. The publisher cron stays off unless `MARKETING_PUBLISHER_ENABLED=1`. The server no longer accepts `X-User-Id` as a login. `db:verify-rls` prints the connecting role’s bypass status, then checks rows as `messign_app` (or `RLS_VERIFY_ROLE`). A studio Instagram share with saved credentials still posts when `SEND_MODE` is unset.
- **Next:** WP-02 (repo cleanup, `PRODUCT_SURFACE`, CLAUDE.md, README).
- **Blockers:** WP-03 still needs a schema-only dump (`pg_dump -s`).

## 2026-11-12 · Content studio: buffer
- **Done:** The five dogfood annoyances. The Instagram modal keeps Send on screen. A fresh browser shows the login form while dev sign-in runs. The modal can draft as Messign, Lilyana, or Kitapyurdu. Mock image skips the provider. The email child sits beside the post, and Test publish stays hidden while publish is off.
- **Next:** Engage WP-01. This track has no further package.
- **Blockers:** none on this track.

## 2026-11-12 · Content studio: dogfood script
- **Done:** One Playwright spec runs the Messign product drop, the florist occasion, and the bookstore cart email. Image generation is mocked. The studio shows the caption and the regen control, and the cart creates no Instagram row. The five annoyances are written under CS-15.
- **Next:** CS-15 (only those five). Otherwise Engage WP-01.
- **Blockers:** none on this track.

## 2026-11-12 · Content studio: second-tenant checklist
- **Done:** Messign and the synthetic florist each have a brand, a language, an Instagram handle, three product-truth rows, and the three recipes. Publish stays off. A florist prompt that names Dora fails before the model runs.
- **Next:** CS-14 (dogfood script and one mocked Playwright path) if staying on this track; otherwise Engage WP-01.
- **Blockers:** none on this track.

## 2026-11-12 · Content studio: partial approval and reel storyboard
- **Done:** CS-D2 is approved. Approving an email child leaves the Instagram child in draft, and the queue opens that content id. The offer header shows each child’s state. CS-D3 is approved. A reel is a cover still plus a storyboard (hook, three to six shots, on-screen lines, caption, audio note). The studio shows that package after reload. Copy exports the text and image URL. No video API.
- **Next:** CS-13 (second-tenant brand checklist) if staying on this track; otherwise Engage WP-01.
- **Blockers:** none on this track. CS-01 and CS-03 checks are closed.

## 2026-11-12 · Content studio: close CS-01 and CS-03
- **Done:** Offer reads and updates include the caller’s organization, so another org cannot load the offer. A new offer returns an id and an empty child list. Lucy’s Instagram send opens the studio on the Instagram child of that offer.
- **Next:** CS-08 stays blocked on CS-D2. CS-11 stays blocked on CS-D3. CS-13 (second-tenant brand checklist) is the next package if staying on this track; otherwise Engage WP-01.
- **Blockers:** CS-D2 and CS-D3 still pending.

## 2026-11-12 · Content studio: schedule and test publish
- **Done:** Instagram calendar cells show a thumb and a format badge. The email child shows its subject and is not published to a network. Instagram controls are Draft, Scheduled, and Test publish. The button says mock or live. Unset `SEND_MODE` returns the adapter mock permalink and does not call Graph.
- **Next:** CS-08 stays blocked on CS-D2. CS-11 stays blocked on CS-D3. CS-13 (second-tenant brand checklist) is the next package if staying on this track; otherwise Engage WP-01.
- **Blockers:** CS-D2 and CS-D3 still pending. CS-01 org-isolation test and CS-03 mocked-agent acceptance are still open.

## 2026-11-12 · Content studio: journey binding
- **Done:** The journey email stores `journey_template_ref` as `{offerId}:email`. The email screen says Ready for journey and that this screen does not send. A draft prompt with an email address or a phone number is refused. No provider is called.
- **Next:** CS-11 stays blocked on CS-D3. CS-12 (schedule and publish modes) is the next unblocked package if staying on this track; otherwise Engage WP-01.
- **Blockers:** CS-D2 and CS-D3 still pending. CS-01 org-isolation test and CS-03 mocked-agent acceptance are still open.

## 2026-11-12 · Content studio: carousel slide regen
- **Done:** Regenerating a carousel slide updates that slide only. The hero stays slide 1 unless that slide is the one being regenerated. A sixth slide is rejected. Image variants sit in the shared studio, and choosing a caption variant still writes the post body.
- **Next:** CS-08 stays blocked on CS-D2. CS-10 (journey binding, no send) is the next unblocked critical-path package if staying on this track; otherwise Engage WP-01.
- **Blockers:** CS-D2 and CS-D3 still pending. CS-01 org-isolation test and CS-03 mocked-agent acceptance are still open.

## 2026-11-12 · Content studio: three recipes
- **Done:** Product drop creates one Instagram post and one journey email. Occasion creates the email and, by default, the post. Cart creates the email only and says a public post is a different recipe. Approval no longer queues five X posts and a LinkedIn post.
- **Next:** CS-08 is blocked on CS-D2 (partial approval). CS-09 (carousel per slide) is the next unblocked package if staying on this track; otherwise Engage WP-01.
- **Blockers:** CS-D2 and CS-D3 still pending. CS-01 org-isolation test and CS-03 mocked-agent acceptance are still open.

## 2026-11-12 · Content studio: journey email child
- **Done:** "Draft journey email" on an offer's Instagram post creates an email child of the offer. The draft uses the offer title and brief (product name and price when the brief states one) and an unsubscribe line. It does not copy the Instagram caption. Email review is blocked without an opt-out. Instagram review is not.
- **Next:** CS-07 (recipes: product drop, occasion, cart with no Instagram) if staying on this track; otherwise Engage WP-01.
- **Blockers:** CS-D2 and CS-D3 still pending. CS-01 org-isolation test and CS-03 mocked-agent acceptance are still open.

## 2026-11-12 · Content studio: e-commerce prompt pack
- **Done:** Bookstore and florist Instagram briefs select an addendum: name the product and the place, no generic office, no invented discount, link in bio, caption language from the brand profile. Ten fixtures pass. A "50% off" claim missing from product truth fails the truth gate before the model is called.
- **Next:** CS-06 (email child from the same offer) if staying on this track; otherwise Engage WP-01.
- **Blockers:** CS-D2 and CS-D3 still pending. CS-01 org-isolation test and CS-03 mocked-agent acceptance are still open.

## 2026-11-12 · Content studio: format on the first image
- **Done:** The `ig_format` tag written at create is the saved format. The first Instagram image uses it: story and reel cover are 9:16 (1080×1920), feed is 1:1 (1080×1080). Reloading the post restores that format. A later regenerate can still override it.
- **Next:** CS-05 (e-commerce prompt pack) if staying on this track; otherwise Engage WP-01.
- **Blockers:** CS-D2 and CS-D3 still pending.

## 2026-11-12 · Content studio: one Instagram studio
- **Done:** Pipeline slide-over and command center both render `InstagramStudio` (journey strip, carousel preview, regen / reference / photo edit). Carousel with more than one slide shows slide controls. Regen still goes through `regenerateContentImage`.
- **Next:** CS-04 (format drives the first image) if staying on this track; otherwise Engage WP-01.
- **Blockers:** CS-D2 and CS-D3 still pending.

## 2026-11-12 · Content studio: one Instagram path
- **Done:** Lucy home and the create menu both open the same Instagram brief. The visual note is optional. The content panel shows Writing → Image → Review → Ready, polls while Lucy is working, hides the email tools on Instagram, and offers labeled Looks good / Schedule / Publish actions.
- **Next:** CS-02 (one studio component) if staying on this track; otherwise Engage WP-01.
- **Blockers:** CS-D2 and CS-D3 still pending.

## 2026-11-12 · Content studio: pin Lucy to an existing Instagram draft
- **Done:** Guided Instagram send creates an offer (`content_type=offer`, hidden from the pipeline) and an Instagram child, then posts `marketingContentId` on `/api/v2/ai/answer`. The marketing flow passes that id into `executeContentWorkflow` so Lucy updates the same row. The content panel opens immediately and refetches when SSE metadata returns the id.
- **Not in this slice:** unified Instagram studio (CS-02), stored aspect ratio on first image (CS-04), email child.
- **Next:** CS-02 if staying on this track; otherwise Engage WP-01.
- **Blockers:** CS-D2 and CS-D3 still pending.

## 2026-11-12 · Content studio roadmap drafted
- **Done:** `docs/roadmap/content-studio-90-day.md` (CS-01…CS-15). Backlog section added. Engage WP rows unchanged. Pointer in `90-day-roadmap.md`. CS-D2 and CS-D3 left pending.
- **Defaults taken:** offer parent is `marketing_content` (`content_type=offer`); language from brand profile; Instagram publish follows `SEND_MODE`.
- **Next:** Engage WP-01 unless this track is chosen, in which case CS-01. Founder still needs to accept or reject CS-D2 and CS-D3 before CS-08 and CS-11.
- **Blockers:** none for the doc. CS-11 blocked on CS-D3 only when that package starts.

## 2026-11-11 · WP-23 (AI gateway metering and per-tenant monthly cap)
- **Done:**
  - Migration `128_ai_call_telemetry.sql`: `ai_call_telemetry` (one row per AI call: caller, tenant, kind, tier, provider, model, upstream calls, tokens in and out, latency, outcome, error class, cost estimate and whether it was estimated) and `ai_tenant_budgets` (monthly cap per tenant). No prompt, completion or error text is stored.
  - `services/ai/metering.ts`: `meterAiCall` and `meterAiStream` wrap every entry point. Nested entry points are passthroughs, so one call writes one row with the sum of its successful upstream responses. Budget check before any provider call; a refused call writes a `budget_exceeded` row and throws `AiBudgetExceededError`. Caller is the first source frame outside the gateway files (from the stack), so no call site had to change.
  - Entry points metered: `callModel`, `callModelSafe`, `streamModel`, `streamModelSafe`, `embedViaGateway` (gateway.ts), `generateResponse` (llmGateway.ts, JSON and tool path), the eight direct-fetch functions in `groqToolCalling.ts`, and the four image entry points (`generateImage`, Fal marketing generation, Fal Kontext edit, Fal Flux edit). `generateText` and `generateVision` go through `callModelSafe`.
  - `setAiTenantBudget(tenantId, usd)` sets a cap. No HTTP route or UI yet.
- **Verified:**
  - `aiMetering.unit.test.ts` (16): price estimates, caller naming, nesting, error and abort outcomes, telemetry write failure does not fail the call.
  - `aiMetering.integration.test.ts` (14, real Postgres 17 + pgvector, fake providers): a row on success, failover, every provider failing, stream, aborted stream, embedding, JSON path with a 400, direct-fetch tool path success and failure, budget refusal on the chat, JSON and stream paths, per-tenant isolation, cap raised again, DB down during write.
  - Mutation: disabling the budget comparison fails 3 of the budget tests; restored.
  - Migration runner fingerprint test updated: migration 128 adds two public tables and four indexes, which is the only public change after the baseline.
  - Full server suite on the scratch database: 179 files, 1822 passed, 9 skipped, and one failure (the migration fingerprint test above), which now passes on re-run. Server `tsc` clean. Full client suite: 117 files, 675 passed. Client `tsc` clean.
- **Not done:**
  - Budget check and telemetry insert each cost one DB round trip per AI call. Acceptable now; measure before scaling.
  - The cap can overshoot by the cost of calls in flight at the same moment. If the database cannot be read, the check fails open (logged). Refuse-on-error would stop calls when the database is down; a decision for the founder.
  - Prices are estimates in code (`PRICE_USD_PER_MTOK`), not read from the providers. Image costs are a flat per-image estimate. Streams and images have no token counts and are charged the per-tier estimate (marked estimated).
  - `services/ai/agents/*`, `v2/*` and other modules that reach the gateway are covered through the gateway, not tested one by one.
  - `ai_request_telemetry` (request-level, existing) is unchanged. It is not the same grain as this table.
- **For you:** run `npm run db:migrate` against production to apply 128 (additive: two new tables, no data touched). Then set a budget per tenant, for example with `setAiTenantBudget` from a script; no budget row means no cap, only metering.
- **Next:** review the PR stacked on #40 (`engage/settings-wp22`); then WP-24 (AI copy drafting, PII-in-prompt test).

## 2026-11-11 · WP-22 (settings: channel accounts, readiness, quiet hours, caps, send_enabled)
- **Done:**
  - **Settings tab** for tenant admins on the engage page (`SettingsView.tsx`, `settingsApi.ts`): sending switch with its reasons, readiness items (value and https evidence link), quiet hours, time zone and frequency cap, monthly budget caps, rate cards, and channel accounts (view and disable only; secrets stay in `npm run engage:add-account`).
  - **Server:** `/api/engage/settings` (admins only, `settingsRoutes.ts`, `settings/settings.ts`). `send_enabled` is turned on only if `readinessOn` (the campaign readiness, now exported) has no problems other than the flag itself. The check runs under a row lock; a refusal is 409 with the reasons. Turning it off is always allowed. Other writes reuse the gate's setters (`updateGateSettings`, `setBudgetCap`, `addRateCard`).
  - No migration: the tables already exist.
- **Verified:**
  - `engageSettings.integration.test.ts` (real Postgres 17 + pgvector, HTTP): 10 tests, including refused without readiness with the flag still off, live mode needing the legal items, admin-only, validation, and tenant isolation. A mutation that disables the readiness check makes 3 of them fail.
  - `EngageSettings.test.tsx`: 5 client tests (admin-only tab, refusal reasons shown, quiet-hours validation).
  - Full suites on the rebased branch: server 175 files, 1793 passed, 9 skipped (with `ENGAGE_TEST_ADMIN_URL`); client 117 files, 675 passed; `tsc` clean on both.
- **Not done:** SMS and WhatsApp readiness is recorded but not checked by `send_enabled` (no adapter exists yet). No audit table for settings changes; changes are logged with ids and codes only. `SEND_MODE` must be `sandbox` or `live` before sending can be switched on.
- **Next:** review PR (stacked on #39). Then the SMS/WhatsApp readiness rules once their adapters exist.

## 2026-11-10 · Local fixes after WP-38 (dev server, CORS, remount loop, customer add path)
- **Done:**
  - **Development CORS:** the local engage (3200) and merged (3300) previews are in the development allow-list (`server/src/config/corsOrigins.ts`), with a test. Before, their requests were refused and the session dropped to the login page.
  - **Remount loop (client):** on the shared (`all`) surface the engage answer gate hid the app on every refetch. A query that never succeeded goes back to `pending` on each fetch, so the app unmounted and remounted with every request it makes: hundreds per second, rate-limited (429), then logout. The answer now stands once it has arrived (`hasAnsweredEngageMe`, used by `SurfaceGate` and `useEngageAccess`). A test fails on the old condition.
  - **Add customer path:** `createCustomer` posted to `/api/api/engage/profiles` (`fetchAPI` adds `/api` itself) and got "Not found". The test matched the URL by substring and missed it; it now matches the exact path.
  - **Test setup:** `client/vitest.config.ts` pins the default surface to `workspace` for tests, so a developer's `client/.env.local` cannot change them (the login test failed on `all`).
- **Verified:** client `tsc` clean; engage client tests 81 passed (10 files); `corsOrigins` server test 5 passed. Full client suite 675 passed with the remount fix and the test default. The full server suite was not re-run on this branch.
- **Not verified:** the full server suite on this branch; the `all` surface on the dev server (blocked by the engage database configuration, see the next item).
- **Local setup, not in git:** `server/.env` and `client/.env.local` point the dev server at the `all` surface, `ENGAGE_DATABASE_URL` at `messign_local`, `SEND_MODE=sandbox`, and `ENGAGE_PUBLIC_*` at `https://messign.com` and the Railway API. Originals are in `/private/tmp/claude-501/`.
- **Open outside the repo:** the SES production access case (179435046400769) has our answer and a correction: bounce and complaint processing via SNS is not active yet and is due by the end of December. Until the SNS endpoint is set up, the code path is not live.
- **Next:** WP-22 (settings: channel accounts, readiness checks, send enabled), which replaces the manual SQL used in this session.

## 2026-11-10 · Add one customer by hand (Customers page)
- **Done:**
  - **Add customer** on the Customers section, admins only (`NewCustomerPanel`): customer ID (required), email, phone, and a "This customer agreed to receive marketing email" checkbox. Ticking it requires the email address and a note of where the customer agreed; the note is kept as the consent's evidence.
  - **Server:** `POST /api/engage/profiles` (admins; `requireEngageAdmin`), in `customerEntry.ts`. It reuses the ingestion API's profile and consent writes, so a hand-added customer behaves like one sent by a store. 201 on create; 400 with the reason or field issues; 409 when the customer ID or the email already belongs to another customer, with nothing written.
- **Verified:**
  - Server integration tests (real Postgres, HTTP): 8 tests (consent stored with the note as evidence; no consent stored without one; member refused with nothing written; consent without email or without a note refused; repeated ID and shared email refused; missing ID a field error). A mutation that removes the admin guard is caught.
  - Client: `NewCustomer.test.tsx` (6 tests: admin-only button, save rules, the posted body, opening the customer after save, server refusal shown). A mutation that removes the admin check on the button is caught.
  - Full suites: server 174 files, 1782 passed, 9 skipped (live services); client 116 files, 669 passed; `tsc` clean on both.
- **Honest caveats:**
  - The consent source is recorded as `import` with `evidence.method = manual_entry`; the admin attests the agreement by entering the note. The app does not verify the agreement.
  - The check for an existing customer ID and the write are two steps, not one transaction, so two admins adding the same ID at the same moment could both get through (the second write merges into the first). Rare; not fixed here.
  - Editing an existing customer's details is not in this change.
- **Next:** WP-22 (settings: channel accounts, readiness, quiet hours, caps, send enabled).

## 2026-11-10 · WP-38 (send one email to a segment now) and ADR-017 (tenants reach engage routes only)
- **Done:**
  - **Campaigns** (ADR-018, migration `127_engage_campaigns.sql`, `engage/campaigns/campaigns.ts`, `engage/campaignRoutes.ts`): a one-off send is a one-step `api` journey plus an `engage.campaigns` record, so every message still goes through the send gate, the holdout, the results and the customer trail. `POST /api/engage/campaigns` approves and activates the journey as the admin who pressed Send and enrols the audience in chunks (500; at most 100,000). `POST /campaigns/:id/resume` finishes an interrupted send with exact counts.
  - **Audience and safety:** only customers with email consent are enrolled. A refusal writes nothing and lists every reason (`GET /campaigns/readiness`, the preview and the 409 report the same facts): send mode off, tenant not enabled, no or two email accounts, account mode not matching the send mode, no rate card or budget cap, public https origins for the unsubscribe links missing, live readiness items missing. One idempotency key is one campaign (a double click or two simultaneous requests send nothing twice). The record's status and counts are the only columns the engage role can change.
  - **On the Lucy page:** a Campaigns tab, **Send an email now** at the top of the quick actions, a wizard in a panel (template, segment, optional holdout 0 to 50%, "Check who would receive it", confirmation, "Send now to N customers"), and a campaign panel that shows progress and what happened (delivered, blocked and why, held back) from the send gate's own decisions. Campaign journeys are not listed under Journeys.
  - **Tenants reach engage routes only** (ADR-017, `middleware/tenantGuard.ts`): an engage tenant's token is refused on every `/api` route except `/api/auth`, `/api/engage` and `/api/health`, on sockets, and on production `/uploads`. The client waits for `/api/engage/me` before showing anything and narrows the `all` surface to the engage surface for a tenant (menu, routes, socket). Any new route is closed to tenants by default.
  - **Dev sign-in:** the password stored for `client/.env.local` now matches the dev account in `messign_local` (only that one hash changed; no env file was touched).
- **Verified:**
  - **Server:** `tsc` clean; full suite 173 files, 1774 tests passed, 9 skipped (live services). New real-Postgres tests: 16 for campaigns (readiness reasons, consent-only audience, idempotent and concurrent repeats, chunked resume with exact counts, a stopped journey, outcome counts, forced RLS and column grants, no cross-tenant access) and the tenant guard (including the real routes). Mutation checks over the guard and the campaign rules; survivors (the query-string case, the skipped counter, a repeated key) each got a test.
  - **Client:** `tsc` clean; full Vitest 116 files, 668 passed, four runs in a row (16 new campaign tests; the hub, surface and gate tests cover the tenant path). Mutation checks over the wizard, the panel and the polling; the survivors (a tile not closing a panel, polling stopping too early or too late, a redundant Send condition) were turned into tests or simplified.
  - **Playwright (engage stack, 5 tests):** the new test checks the audience, confirms, sends, and opens the campaign; the four earlier tests pass again.
  - **Browser (a private copy of the dev database, merged surface, sandbox mode, mock account):** a campaign to a 30-customer segment (consent for 30, 25 allow-listed, 2 of those suppressed) ended with 23 sent and 7 blocked with their reasons, exactly the predicted counts. A tenant token on the same deployment got 403 on `/api/users` and the other Company-OS routes, and its engage page worked. Your dev database was not used for sending.
- **Found and fixed:**
  - **A tenant token could read Company-OS data** (`/api/users` and others) because only the pages, not the API, were closed to it. The deny-by-default guard (ADR-017) closes this, with its own tests; checked live.
  - A campaign without public unsubscribe origins queued messages that could not be created (30 tick errors in the first try). Readiness now refuses before anything is written.
  - The client suite failed at random under load: `findBy*` waits gave up after 1 s (one hub test, three runs in six). `asyncUtilTimeout` is now 5 s in the test setup, like `testTimeout`; four full runs passed afterwards.
- **Honest caveats:**
  - Nothing changes in production until an operator runs migration 126 and 127 (`npm run db:migrate`) and, for the platform organization, `npm run engage:platform`.
  - A campaign cannot be scheduled or cancelled once sent; there is no test send to oneself and no A/B variant (ADR-018, "Not in v1").
  - The readiness items are set by an operator (SQL and scripts, `docs/runbooks/send-a-campaign.md`) until the settings screen (WP-22).
  - With `ENABLE_PG_BOSS=false` the messages are not created until the scheduled tick runs.
  - The `all` surface still shows the other Company-OS pages to anyone of the platform organization; tenants can no longer reach them either way (ADR-017).
  - The engage browser tests are still not in CI.
- **Next:** WP-22 (settings: channel accounts, readiness checks, quiet hours, caps, send enabled).

## 2026-11-10 · WP-37 (one Lucy page for Company-OS and engage)
- **Done:**
  - **The platform organization may use engage:** migration `126_engage_org_product_all.sql` widens the product check to `workspace`, `engage` and `all`. `requireEngageUser` accepts `engage` and `all` and refuses everything else. `GET /api/engage/me` also reports the product. `npm run engage:platform` (`-- --off` to undo) sets `all` for the organization named by `PLATFORM_ORG_SLUG` and creates its engage settings row with sending off; it refuses a tenant and an organization that does not exist. Applying the migration changes no organization, so production is unchanged until the command is run.
  - **One `/marketing` page, chosen by organization** (`MarketingEntry`): the engage surface shows the engage page; the workspace surface shows the Lucy page as before and never asks the engage API; on the `all` surface the client asks `/api/engage/me` first. A tenant gets the engage page alone (never the Lucy chat or tools); the platform organization gets the Lucy page with engage on it; an organization the engage API refuses gets the Lucy page as before. Nothing is shown until the answer arrives, so a tenant never sees the Lucy page flash by.
  - **On the Lucy page:** tabs Lucy, Customers, Journeys, Segments, Templates; the engage "Go to" tiles under Lucy's own; New journey, segment and email template next to Lucy's quick actions; records and editors in panels over the page. The chat is hidden, not unmounted, while an engage tab is open, so it keeps its conversation.
  - **Shared parts** (`client/src/engage/engageWorkspace.tsx`): the engage hub for tenants and the Lucy page are thin hosts over the same tabs, tiles, quick actions and panels.
  - **Docs:** ADR-016, decision D-15, an ADR-002 note, the ADR-015 status, the `CLAUDE.md` rule (the Lucy page is the one frozen module that hosts engage), runbook `docs/runbooks/one-lucy-page.md` (local setup and production), backlog row WP-37.
- **Verified:**
  - **Server:** `tsc` clean; full suite 169 files, 1744 tests passed, 9 skipped (they need live services). Five new real-Postgres tests (the product values, the switch on and off, a tenant and a missing organization refused, the platform user passing the engage auth only while the switch is on, and the platform organization's engage data invisible to tenants and the other way round) and one unit test. Mutation check: 11 mutants (the product rule, the settings row, the tenant refusal, the changed flag, the off value, the platform slug), all caught.
  - **Client:** `tsc` clean; full Vitest 110 files, 629 tests passed. The real Lucy page is tested on each surface: workspace (exactly the Lucy page, the engage API never asked), `all` with the engage API refusing (unchanged), `all` with engage allowed (tabs, tiles, quick actions, panels, the chat kept mounted, a tile or tab closing the open panel, a member without the create actions). `MarketingEntry` is tested for each organization, including the wait for the answer. Mutation check: 22 mutants over the access rule, the tabs, the chat and the page choice; one survivor was a real gap (a tile did not close the open panel) and now has a test, one was a no-op mutation.
  - **Playwright (engage stack, 4 tests):** passed again on the refactored hub.
  - **Browser (a private copy of the dev database, `PRODUCT_SURFACE=all`):** migrations 120 to 126 applied cleanly; a Messign admin sees Lucy and the four engage tabs on one page, opens Customers (empty, from a real 200), creates an email template from the quick action (the row is in the `messign` tenant), and the Company-OS tiles and chat are all still there. A tenant signed in on the same deployment gets the engage page only: no Lucy chat, no Lucy greeting, no Company-OS tiles, and no Lucy API calls. Your dev database was not touched.
- **Found and fixed:**
  - A tenant on a shared deployment would have received the Company-OS Lucy chat and tools on the merged page. `/api/engage/me` now reports the product and `MarketingEntry` sends tenants to the engage page.
  - A tile or a tab did not close an open panel (caught by the mutation check).
- **Honest caveats:**
  - The `all` surface still shows the other Company-OS pages to anyone who signs in there; a tenant should sign in on an `engage` deployment (ADR-016).
  - `all` is meant for the platform organization only; the command is the only guard, the database cannot tell which organization is the platform one.
  - Engage still has no one-off "send now" action: email goes out as a step of an activated journey.
  - The password stored in `client/.env.local` for the dev auto sign-in does not match your dev database, so that sign-in fails (local only; not in this PR).
  - The engage browser tests are still not in CI.
- **Next:** run the runbook on your port 3000 (two lines in two env files, then `npm run db:migrate` and `npm run engage:platform`), then WP-22 (settings: channel accounts, readiness, quiet hours, caps, send enabled).

## 2026-11-10 · Engage inside the Lucy page (restructure of the WP-19 to WP-21 screens)
- **Done:**
  - **One page for engage:** on the engage surface `/marketing` is the Lucy page, rendered as the engage hub (`client/src/engage/EngageHub.tsx`). Customers, Journeys, Segments and Templates are tabs in the main column; the right column has the "Go to" tiles and quick actions (new journey, segment, template; tenant admins only). Lucy's chat is not offered on engage (ADR-009).
  - **Panels, not pages:** a customer, a journey (versions, results, scheduled runs), a new journey or version, a segment and a template open in a panel over the page. Nothing opens on its own route.
  - **Removed:** the separate engage sidebar entries and routes, `EngageHomePage` and `CustomersView`. On engage, `/customers`, `/journeys`, `/segments` and `/templates` redirect to `/marketing`. The engage sidebar is Marketing and Settings only.
  - **Header:** the search placeholder reads "Search..." on engage, not "Ask Lucy" or "Ask Dora". Unused `Page` and `LinkButton` helpers (only the separate pages used them) are gone.
  - **Docs:** ADR-015 records the decision. ADR-013, the WP-20 backlog row and the WP-19 to WP-21 entries now describe panels and sections, not screens and routes.
- **Verified:**
  - **Client:** `tsc` clean. Full Vitest run: 108 files, 616 tests passed. `EngageHub.test.tsx` (12 tests) drives the tabs, the admin-only quick actions, the journey, segment and template flows, and list freshness through the hub. `Customers.test.tsx` (8) drives the list and the customer panel. The surface and layout tests cover the new engage nav and the hub on `/marketing`.
  - **Playwright (engage stack, 4 tests, passed):** sign in and trace a sent and a blocked message; an old customer link lands on the Lucy page; create a template, a segment and a journey in the UI, then approve and activate; a refused save shows the server's reason on the same page. Run on spare ports 3202 and 3203 with a throwaway database, beside the running preview.
  - **Browser (engage preview):** `/marketing` shows the hub; `/customers` redirects to `/marketing`; the only API call on load is `/api/engage/profiles`, so no frozen Company-OS endpoint is called. The New journey panel opens and closes with Escape. Checked at phone width and desktop width; the sidebar lists Marketing and Settings only.
- **Found and fixed:**
  - The engage Playwright specs and the component tests drove the removed routes; they now drive the hub.
- **Honest caveats:**
  - A panel is not a deep link: a customer or a journey cannot be shared by URL yet (ADR-015 names `?panel=` as the follow-up).
  - The sidebar label stays "Marketing" on engage, although the page now holds the engage work.
  - The engage browser tests are still not in CI.
- **Next:** WP-22 (settings: channel accounts, readiness checks, quiet hours, caps, send enabled).

## 2026-11-10 · WP-21 (journey results: treatment versus holdout with a confidence interval)
- **Done:**
  - **Results** (`engage/analytics/journeyAnalytics.ts`, `GET /api/engage/journeys/:id/analytics?windowHours=`): enrolments by group and status, message counts (created, by status, held out), conversion (at least one order in the window after entry) and revenue per customer for treatment and holdout.
  - **Maturity:** only customers whose window has ended are counted in the rates.
  - **Statistics** (`engage/analytics/stats.ts`, pure): the difference treatment minus holdout, a 95% interval, "significant" when the interval excludes zero, and the relative uplift.
  - **Journey panel:** a Results section over the Lucy page with a 24 h / 72 h / 7 day window, the result in words, and a table for both groups.
  - ADR-014.
- **Verified:**
  - **Reconciliation:** an independent computation in the test (enrolments and orders read one by one, with the window and the evaluation moment) gives the same counts, conversions and revenue, for three windows, with orders exactly at the window edges and at entry, and orders after the evaluation moment.
  - **Statuses:** the completed counts are checked against the ledger.
  - **Statistics:** hand-computed values; the zero-interval case; empty groups.
  - **HTTP:** the window bounds, 401, and a tenant cannot read another's journey (404).
  - **Client:** 616 tests passed (4 results-panel tests); `tsc` clean.
  - **Server full suite:** 1741 passed, 6 skipped, twice in a row on fresh databases. The skipped tests need live services.
  - **Mutation check:** 13 mutants. 12 were caught. The one left (removing the order-side evaluation-moment bound) is equivalent: maturity already requires the window to have ended before the evaluation moment, so the bound never changes a result. It stays as a second line of defence.
- **Found and fixed:**
  - The reconciliation test did not cover window-edge orders, a completed enrolment, or the revenue difference sign; the mutants showed it, and the test now covers all three.
  - The results panel crashed on an unexpected answer; it now shows that results are not available.
- **Honest caveats:**
  - The interval is a normal approximation, rough for small groups. The pilot's groups are in the hundreds and up.
  - Results are computed per request. That is fine for one journey; a summary table is the next step at tens of millions of events.
  - Conversion counts any order in the window, not only one caused by the journey; the holdout is what separates the two.
  - The page does not show a per-step funnel chart (the counts exist in the ledger).
- **Next:** WP-22 (settings: channel accounts, readiness checks, quiet hours, caps, send enabled). This is also the screen that makes sending possible without commands.

## 2026-11-10 · WP-20 (journey builder UI: journeys, segments, templates)
- **Done (client only, over the existing APIs):**
  - **Lucy page (engage hub):** Journeys, Segments and Templates are sections of the engage hub on `/marketing`, next to Customers. (The first version shipped them as sidebar pages; the restructure entry above moved them onto the Lucy page.)
  - **Journeys:**
    - A list shows whether each journey runs and on which version.
    - A journey panel shows each version in words (trigger, stop-early events, holdout, re-entry, steps), with Approve / Activate for drafts and approved versions, and Stop with a confirmation. Admins only; members see why the buttons are missing. Segment journeys also show their scheduled runs.
    - The form editor covers the trigger (event with an optional filter, API, or a scheduled segment with a pinned version), stop-early events, re-entry, holdout and steps (wait, wait for an event with timeout and filter, branch rules, send email from a template list with an optional pinned version, end), with "then go to" targets and reordering.
    - A JSON tab handles anything the form cannot show. Combined conditions open there and are saved unchanged, never dropped.
    - "Check" asks the server without saving. A refused save shows the server's field issues next to the form and keeps what was typed.
  - **Segments:** conditions (all/any of field, operator, value) over order history, consent and attributes, with suggested fields and a JSON tab. "Count" shows how many customers match now, with a few examples, before saving. Versions and per-version counts are shown too.
  - **Templates:** create with a starter that already has the unsubscribe link, versions, and a rendered preview with a sample first name. The preview is in a sandboxed frame: no scripts, no access to the app.
  - **Pure form model** (`client/src/engage/journeyForm.ts`): form ↔ definition, round-trip tested.
  - **Smaller changes:** `fetchAPI` errors now carry the response body, so forms can show field issues. The engage hub links to its sections.
- **Verified:**
  - **Acceptance, in a browser (Playwright, engage stack):** a tenant admin creates a template (and previews it), creates and counts a segment, builds an event-triggered journey in the form (wait 30 minutes, then the email), checks it, saves it as a draft, approves and activates it, and the list shows it active. A second test shows a refused save with the server's reason. All four engage browser tests pass.
  - **Client:** 612 tests passed (11 builder component tests, 8 form-model tests, surface rules); `tsc` clean. Server full suite 1729 passed, 9 skipped (no server change).
  - **Clicked through in the browser:** editor, journey page, segment count, template preview. No console errors.
- **Found and fixed:**
  - **Journey list:** it stayed stale after creating, approving or activating, so a new journey did not show as running until a reload. Every change now refreshes the list. A test with a never-stale cache fails without the fix.
  - **Unreadable fields:** inputs and selects on the engage screens (WP-19's customer search too) used colours that are not theme tokens, so typed text was white on white. They now use the app's own `input-theme` / `select-theme`.
- **Honest caveats:**
  - Conditions in the form are single comparisons; combined trees are edited as JSON.
  - No drag-and-drop canvas (out of scope by design).
  - Templates are pasted HTML (no visual editor yet).
  - The engage browser tests are not in CI.
- **Next:** WP-21 (analytics: funnel, delivery, conversions vs holdout).

## 2026-11-10 · WP-36 (rule-based segments and the scheduled segment trigger)
- **Done:**
  - **Migration `124_engage_segments.sql`:** segments with immutable versions, and a run table with one row per (journey, slot). The migration also adds the segment enrollment kind and a fourth id-only definer list for the scheduler.
  - **Segment definition** (`engage/segments/`): one condition tree over `attributes.*`, order history (`orders.count`, 30/90/365-day counts, spend, days since the last and first order) and `consent.email`. Customers are never in a segment once erased.
  - **Compiler:** a pure compiler turns a definition into SQL. Every value and attribute name is a bound parameter.
  - **Journey trigger `segment`:** `{segment, segment_version, every_days, at_local_time}`. The journey pins a segment version, so changing the audience means a new, approved journey version.
  - **Schedule:** runs every N days at the tenant's local time, counted from activation. The first run is never at once, and only the latest due slot runs.
  - **Claim and resume:** a run is claimed once per slot and resumes from its cursor after a crash, with exact counts.
  - **Enrollment key:** `segment:<slot>:<customer>`, so each customer is enrolled once per run.
  - **Cap:** at most 100,000 customers per run.
  - **API:** `/api/engage/segments` (list, read, create, versions, preview, count) and `GET /api/engage/journeys/:id/segment-runs`.
  - **Refactor:** enrolling moved to `journeys/enroll.ts` and is shared by events, the API and runs.
  - ADR-013.
- **Verified:**
  - **Parity:** the SQL gives the same answers as the journey condition evaluator on 259 conditions over 32 customers with awkward values (wrong types, nulls, arrays, empty strings, `%`, quotes), with guards against a vacuous comparison.
  - **Acceptance, counts:** counts match independently written SQL for 22 definitions: order counts and windows, spend, recency, consent, attributes, erased customers, orders after the evaluation time.
  - **Acceptance, runs:**
    - A run enrolls exactly the members once.
    - The same run again, and 6 concurrent runs, change nothing.
    - An interrupted run resumes with exact counts.
    - The second slot enrolls again only under re-entry `after_exit`, and never while a customer is still in the journey.
    - The cap reports `truncated` only when more matched.
    - The schedule is exact, including a New York daylight-saving day.
    - A segment journey sends to the members only.
  - **Suite:** server full suite 1729 passed, 9 skipped, two runs in a row on fresh databases; `tsc` clean. Client unchanged.
  - **Mutation check:** 31 mutants. 24 were caught at once; 7 survived, 5 of them led to sharper tests (fractional days, window edges, spend, schedule edges, a journey stopped mid-run) and are caught. 2 remain, neither a behaviour difference: a chunk-level row lock that only matters once a claim outlives its ten-minute lease, and a cap check the next loop turn repeats.
- **Honest caveats:**
  - No UI (WP-20): segments and journeys are created through the API.
  - Evaluation scans the tenant's order events once per run and per count (fine for tens of thousands of customers; a per-customer order summary is the next step).
  - `product_ids` are stored but not queryable yet (no "bought a book by this author" segments).
  - Nothing was run on production data, and no mail was sent: the gate, consent and sandbox allow-list apply as for any journey.
  - **Found by the repeated suite runs (migration `125_engage_fk_indexes.sql`):** deleting the 100,000-customer test tenant took minutes once other tenants had enrollments, because the foreign keys to customers, messages and journey versions had no full index (only partial ones, which a foreign-key check cannot use), so each deleted row scanned the child table. The migration adds the indexes (`enrollments` by customer and by version, `enrollment_steps` by message, `segment_runs` by versions). The customer trail (WP-19) and the segment runs look enrollments up by customer, so they gain too. A schema guard test now fails if a foreign key to those parents lacks one. The 100k teardown also has a 240 s allowance.
- **For you:** after merging, run `npm run db:migrate` on production (migrations 124 and 125; the indexes build in moments on today's data).
- **Next:** WP-20 (journey builder UI, form-based; segments get a screen with it), then WP-21 (analytics vs holdout).

## 2026-11-09 · WP-19 (engage customers: list and audit trail)
- **Done:**
  - **Server** (`engage/profileTrail.ts`, read only, tenant context):
    - `GET /api/engage/profiles`: newest first; keyset cursor; `q` is an email (any address the customer ever had) or the start of a customer ID, with `%` and `_` taken literally.
    - `GET /api/engage/profiles/:id/trail`: messages with delivery events and every send-gate decision, each decision with the consent record in force when it was taken (the newest ledger row for that channel at or before the decision); journeys step by step, with cohort and how they ended; consent history; suppressions of every address the customer ever had; addresses with history; recent events.
  - **Client** (`client/src/engage/`): a **Customers** section of the engage hub on the Lucy page; a list (search, consent/suppressed/erased badges, load more) and a detail panel (messages with decisions in words and the consent in force, journeys, consent history, suppressions, addresses, events). On the Company-OS workspace the hub is not shown, because the engage API is not mounted there.
- **Verified:**
  - Server full suite: 1695 passed, 9 skipped, three runs in a row on fresh databases (121–135 s, down from 150–250 s).
  - Client: 591 tests passed; `tsc` clean on both.
  - New tests: 6 server end-to-end on real Postgres and HTTP. **Acceptance:** a sent message shows its allow decision with the grant in force; after a revocation, the next message shows its deny with the revocation in force; a decision taken before any consent shows none. Also tenant isolation, paging, search and wildcards, journey links, an old address's suppression. 7 client component tests and the surface rules.
  - Mutation check: 4 client mutants and 9 server mutants. All but one were caught at once. The survivor (consent taken from another customer would have gone unnoticed) led to a sharper test.
- **Also fixed (test reliability):**
  - The WP-18 simulator unit test had a quadratic duplicate check; it is now a lookup.
  - Test teardown now locks `engage.events` before deleting organizations, so it locks in the same order as partition creation and cannot deadlock with it. The WP-17 partition-lock approach made teardowns wait for each other and time out under load.
  - The WP-17 ingestion-deadlock test dropped a partition that another test file could be filling. It is replaced by a statement-order check (every partition is ensured before the first event is written), which fails without the fix and needs no missing partition.
  - The CSV order-import tests get 60 s.
  - **Root cause of the random timeouts:** creating an event partition needs an exclusive lock on `engage.events`. It waits for other files' long transactions, and every other query on events queues behind it.
  - The test fixture now creates every monthly partition of the window once, before any test runs. So the ingestion tests named "on demand" and "creation race" now find their partition already there. Partition creation itself still runs: in the fixture, and on any month that is missing.
  - **Follow-up (production):** the same queue can briefly stall event ingestion on the first event of a new month while a long transaction runs. A small scheduled job that creates next month's partition ahead of time would remove that.
- **Follow-ups done in the same PR (Hamza: "first do what was not done"):**
  - **Browser E2E (Playwright)** `e2e-engage/customer-trace.spec.ts` with `playwright.engage.config.ts`. It runs its own stack beside the usual dev servers (client 3200, API 3201, engage surface, sandbox, mock email) on a throwaway database. The database is seeded by `server/src/scripts/engageE2eSeed.ts`: a tenant with a generated password and the cart journey run over 30 simulated carts. The test signs in, opens Customers, then traces a sent message (allow, consent granted) and a blocked one (deny, no consent in force); a made-up customer id shows "does not exist". Run: `ENGAGE_E2E_ADMIN_URL=<local throwaway db> npx playwright test -c playwright.engage.config.ts`. Two passed. Not in CI yet (CI has no browser job).
  - **Clicked through in the browser** on the same stack, at mobile and desktop widths: list, search, detail pages for a blocked and a sent customer, journeys, consent history, addresses and events. No console errors; one API call per screen, no request loop. Found and fixed: the header breadcrumb showed the customer's UUID as words ("3d0aae44 B1cb …") and the root label in lowercase; it now reads "Customers › Details".
  - **Event partitions ahead of time:** an hourly pg-boss job (`engage/partition-maintenance`, also run once at boot) creates the next two days' partitions, so the first event of a month no longer has to create its partition (and take the exclusive lock) on the request path.
  - **Dev proxy target:** `client/vite.config.js` is the config Vite actually loads (it is tracked next to `vite.config.ts`, and Vite prefers `.js`), so the proxy change went into both. Worth tidying later: one config file instead of two.
- **Honest caveats:**
  - The engage browser test is not part of CI.
  - The UI stays English (decided: English only).
  - The trail shows at most the newest 100 messages and events, 50 journeys and 200 consent records.
- **Next:** WP-36 (rule-based segments and a scheduled segment trigger), then WP-20 (journey builder UI).

## 2026-11-09 · WP-18 (cart abandonment: journey template, event simulator, 10k load)
- **Done:**
  - **Ready-made journey** (`engage/journeys/cartAbandonment.ts`): cart_updated → 1 h → reminder 1 → 24 h → reminder 2 → end. An order (by when it happened) ends it; re-entry after exit; 10% holdout. It comes with two Turkish email templates that include the unsubscribe link. `installCartAbandonment` creates the templates and a **draft** journey; a tenant admin approves and activates it.
  - **Seeded event simulator** (`engage/simulator/cartSimulator.ts`, pure). It covers carts that are abandoned, bought before the reminder, bought between the reminders, or reported late; repeated cart updates; 10% duplicate deliveries; and 5% of customers without consent. It derives each customer's expected outcome from the scenario alone.
  - **Harness:** `runCartSimulation` drives the real path on a simulation clock: ingestion, executor (new tenant-only `runTenantTick`), dispatcher, gate and mock adapter. `verifyCartSimulation` compares the database with the expectation.
  - **Operator script:** `npm run engage:simulate-carts` (`--install`; `--dispatch` only with mock accounts, sandbox forced).
  - **Migration `123`:** the work lists take an optional tenant filter.
- **Verified:**
  - **10,000-cart acceptance run** (`ENGAGE_SIM_CARTS=10000`, 236 s): all 10,000 customers matched the expected outcome. Detail:
    - every customer enrolled once; 6,072 exited on an order, 3,928 completed;
    - 10,358 messages created, 9,865 sent and 493 blocked (no consent);
    - holdout 9.5%;
    - every send reached the adapter exactly once, and no message has two `sent` events.
  - The regular suite runs the same test at 1,000 carts (about 30–60 s). Server full suite: 1689 passed, 9 skipped, two runs in a row on fresh databases; `tsc` clean.
  - **Mutation check:** 13 mutants, all caught on the first run. They covered the tenant tick's clock, the template (exit, delay, holdout, auto-activation), the simulator's timings and duplicates, the verifier, the harness's consent and ingestion dedup.
- **Found and fixed:** the cross-tenant tick in one test file, run on that test's own clock, acted on the simulation tenant's enrollments (reminder 2 never came). This can't happen in production (one clock), but the work lists now take a tenant filter and every test that drives the tick names its tenants.
- **Honest caveats:**
  - An order that is recorded only after reminder 1 went out cannot undo that reminder. The simulator expects exactly that.
  - No UI yet (WP-19/20): installing, approving and watching happen through the API, the script and the database.
  - The 10,000-cart run is not part of every CI run (it takes about 4 minutes); it is one command.
  - Nothing was sent through SES.
- **For you:** after merging, run `npm run db:migrate` on production (migration 123).
- **Next:** WP-19 (engage UI shell and profile list/detail with an audit trail).

## 2026-11-09 · Decisions D-13 and D-14, production state after WP-15..17
- **Decided:** D-13: the approver of a journey version may be its author (Hamza). D-14: an unsubscribe keeps suppressing the address for every purpose, transactional mail included (decided by Claude on Hamza's delegation; no code change). Reasons: the compliance table says transactional never bypasses suppression for hard opt-outs, R-3 is instant and global per channel, the stricter rule is the one that cannot create a legal problem, and the pilot sends only marketing journeys. Cost: nothing in the app can lift a suppression (append-only ledger), so a customer who unsubscribes from marketing gets no order mail from Messign; revisit before a tenant sends transactional mail through Messign **[LC]**. Corrected ADR-004, which wrongly said the tenant could remove a suppression.
- **Production (Hamza ran the migrations):** migrations 120, 121 and 122 applied. demo-kitap had five active SES email accounts, which would make every journey message step fail (`email_account_ambiguous`); four old ones were disabled, the one that delivered the test mail (`63deec80`) stays. No queued messages. `SEND_MODE` set to sandbox on Railway.
- **Cleanup:** temporary migration worktree removed. The exposed AWS root key and the shared passwords were left to Hamza (not done by Claude).

## 2026-11-09 · WP-17 (branch, re-entry, holdout, message step, dispatcher)
- **Done:**
  - Migration `122_engage_journey_messages.sql`:
    - **Cohort:** each enrollment gets a cohort, treatment or holdout. It is drawn once and is part of the enrollment's identity.
    - **Message link:** a step row records the message it created; one message belongs to at most one step.
    - **Dispatcher work list:** a third id-only work list, `due_message_work`.
  - **Branch:** branches are tried in order on profile attributes and the payload; the first match wins, otherwise the fallback.
  - **Message step:** creates the templated message in the same transaction as the step, with key `journey:<enrollment>:<step>`. It uses the tenant's one active email account and fails closed with none or several.
  - **Re-entry:** `never` by default, or `after_exit`.
  - **Holdout:** `holdout_percent` (0–50, default 10, D-11). A holdout enrollment runs every step and records its message steps as `held_out`; no message is created.
  - **Dispatcher:** the journey tick now also sends due messages of every tenant, each through the send gate. With `SEND_MODE` off it does nothing.
  - **Refactor:** `createMessageOn` and `createTemplatedMessageOn` run inside the caller's transaction.
  - **Docs:** ADR-012 §8; notes in ADR-004 and ADR-011.
- **Verified:**
  - Server full suite: 1681 passed, 9 skipped, three runs in a row on fresh databases; `tsc` clean. 15 new end-to-end tests on real Postgres and the mock channel.
  - **Acceptance:**
    - Event → delay → message → dispatcher → gate → mock adapter sends once.
    - A run that crashes after creating the message leaves no message; the retry creates exactly one.
    - Concurrent and repeated runs create one message per enrollment.
    - An order after the cart, also out of order, leaves no message.
    - Re-entry `never` and `after_exit` hold.
    - Holdout is 10% ±2% over 10,000 real enrollments; at 0% nobody is held out.
    - Nobody, not even the database owner, can change a cohort.
  - **Mutation check:** broke the code 21 ways; all 21 were caught on the first run.
- **Also fixed (found by the heavier test load):**
  - **Ingestion deadlock (real):** a batch spanning two months wrote its first event, then waited to create the second month's partition, while another partition creation waited for it. Partitions are now created before anything is written. A test reproduces the deadlock without the fix.
  - **Test teardown (test-only):** deleting organizations could deadlock with a partition creation in a parallel test file; the delete now takes the partition lock first.
- **Honest caveats:**
  - **Dispatcher goes live on deploy:** any queued message in production will be dispatched once the deploy is up, if `SEND_MODE` on Railway is not off. Old test messages have expired and will be blocked, with no send.
  - **Account choice:** the email account is chosen only when the tenant has exactly one active email account. Disable the old SES accounts first, or journeys fail with `email_account_ambiguous`.
  - **Not done:** frequency cap overrides per journey, SMS/WhatsApp steps and webhook steps.
  - **Not verified:** a real send through SES from a journey.
- **For you:** after merging, run `npm run db:migrate` on production (migration 122).
- **Next:** WP-18 (cart-abandonment template, event simulator, 10k load).

## 2026-11-09 · WP-16 (journey executor: triggers, delay, wait-until, exits)
- **Done:** migration `121_engage_enrollments.sql`: enrollments (unique per journey and trigger key; one active per profile and journey) and a step ledger (one row per step); the database refuses changes to an ended enrollment, a finished step, an enrollment's identity or a step's deadline, and the engage role cannot delete. Two SECURITY DEFINER work lists (`pending_trigger_work`, `due_enrollment_work`) give the scheduler tenant and row ids only. Executor `engage/journeys/engine.ts`: events start the journeys whose filter they match and wake the profile's running enrollments; `POST /v1/journeys/:key/trigger` now enrolls (202), answers a repeat with the same enrollment (`duplicate`) and refuses a reused key with another request (409); delay, wait-until with timeout (continue or exit), exit conditions checked by event time before every run. A pg-boss tick runs every minute and right after accepted events or triggers. Pure condition evaluator (`conditions.ts`). New ADR-012; notes in ADR-007 and ADR-011.
- **Verified:** server full suite 1665 passed, 9 skipped; `tsc` clean. 31 engine tests on real Postgres and HTTP, 33 condition tests. Acceptance: concurrent, repeated and crashed runs (a simulated failure between two writes) leave one ledger row per step and act once; replayed and concurrent triggers enroll once; an order after the cart ends the enrollment and wakes it at once, also when the order is processed before the cart event. The isolation suite now lists every SECURITY DEFINER function the engage role can call. Broke the code 43 ways: 34 caught at once; 8 survivors led to sharper tests (concurrent runs now repeat five rounds because overlap depends on timing, a deterministic race for the trigger API, the database uniques tested directly, the tick with a batch of one); 1 was an equivalent mutant and that check was removed. All are now caught.
- **Honest caveats:** branch and message steps are not executed yet: an enrollment that reaches one ends `failed / step_not_supported_yet` and sends nothing (WP-17). Re-entry rules and holdout are WP-17, date-attribute triggers WP-25. Events older than 24 hours start nothing. An event recorded late, after a step already acted, cannot undo that step. Stacked on PR #26 (WP-15).
- **For you:** after merging #26 and this PR, run `npm run db:migrate` on production (migrations 120 and 121).
- **Next:** WP-17 (branch, re-entry, holdout, message-step integration).

## 2026-11-09 · WP-15 (journey definitions, versions, approval and activation)
- **Done:** migration `120_engage_journeys.sql` (journeys + immutable versions; the database refuses activation without approval, changing a definition, undoing a lifecycle step, retiring a version that never ran, and a second active version); strict v1 definition schema (event/api/date-attribute triggers; delay, wait-until, branch, email message, exit steps; acyclic graph, all targets exist, all steps reachable; template references checked against the tenant); service and API `/api/engage/journeys` (list, get, validate for tenant users; create, new version, approve, activate, stop for tenant admins), each step recorded with who and when. Approval stays inside engage instead of the Company-OS approval queue (no tenant isolation there). New ADR-011; open decision D-13 (two-person rule).
- **Verified:** server full suite 1602 passed, 9 skipped; `tsc` clean. 28 definition tests (cart abandonment, loops, dangling and unreachable steps, strict keys, condition depth); 15 end-to-end tests on real Postgres and HTTP. Acceptance shown three ways: the API refuses, the engage role's direct UPDATE is refused by the CHECK, and so is the database owner's. Broke the code 20 ways: 18 caught at once; the 2 survivors led to sharper tests, and one of those found a real bug: two activations at the same moment failed because the retired-at time came from the start of the waiting transaction (`now()`), earlier than the activation it retired. Lifecycle times now use `clock_timestamp()`; all 20 mutants are caught.
- **Honest caveats:** nothing runs yet (executor is WP-16; the trigger API still answers 501). The author may approve their own version (D-13). No webhook steps in v1. No UI (WP-20).
- **For you:** run `npm run db:migrate` on production after merging (migration 120). Decide D-13 when convenient.
- **Next:** WP-16 (executor: event/API triggers with idempotency key, delay, wait-until with timeout, exit conditions).

## 2026-11-09 · WP-14 (templates: safe variables, preview, no blank sends)
- **Done:** migration `119_engage_templates.sql` (templates + immutable versions, forced RLS, no UPDATE/DELETE for the engage role); a pure renderer for Unlayer HTML with a tiny variable language (`{{name}}`, `{{payload.name}}`, `{{unsubscribe_url}}`, `| default: "..."`) and context-aware escaping (text, attribute, URL start must be https, URL rest percent-encoded) with unsafe placements and dangerous HTML rejected at save time; `createTemplatedMessage` (records template and version; marketing gets the recipient's WP-13 links; idempotency on the request, not the rendered text); gate rule `render_<code>` so a failed render is denied with a decision row; API `/api/engage/templates` (list, get, create and version for admins, preview for any tenant user, placeholder unsubscribe link). Notes in ADR-004 (WP-14).
- **Verified:** server full suite 1544 passed, 9 skipped; `tsc` clean (client unchanged). 49 renderer tests, including a real-shaped Unlayer export rendered and compared byte for byte outside the variables; 16 end-to-end tests on real Postgres and HTTP (acceptance: a missing variable is created as a message, denied `render_missing_variable`, never reaches the adapter; roles; tenant isolation; immutability; concurrent version numbers; preview stores nothing; retry after profile/template change is the same message). An import-graph test proves nothing reachable from `engage/templates/` leads to the AI services. Broke the code 20 ways: the first run of the tests caught 18; the 2 survivors (inherited properties like `{{constructor}}`, and a variable in the middle of an unquoted attribute) each led to a sharper test; all 20 are now caught. Writing the tests also found a real hole before any commit: `<{{x}}>` would have let a value become a tag.
- **Honest caveats:** templates are created through the API only (no editor UI until WP-20) and nothing calls `createTemplatedMessage` yet (journeys, WP-16). No localisation or date/number formatting; values render as given. Stacked on PR #24 (WP-13).
- **Next:** WP-15 (journey definitions, versions, approval and activation).

## 2026-11-09 · WP-13 (unsubscribe: signed link, one-click, page)
- **Done:** HMAC-signed unsubscribe token (tenant, profile, channel; key id inside, so master-key rotation keeps old links working; no personal data, no expiry); public `GET`/`POST /api/engage/unsubscribe/:token` (GET never changes state; POST is the RFC 8058 one-click target and the page's button) writing consent ledger, state and address suppression in one transaction; per-profile advisory lock so repeats and simultaneous requests leave one ledger row; SES `List-Unsubscribe` + `List-Unsubscribe-Post` headers; gate rule `content_no_one_click_unsubscribe` for marketing email; public page `/u/:token` (Turkish/English, noindex, no-referrer); `buildUnsubscribeLinks` fails closed without `https` public origins. No migration. Notes in ADR-004 (WP-13), runbook step 2.7.
- **Verified:** server full suite 1479 passed, 9 skipped; client 572 passed; `tsc` clean on both. 26 token/link unit tests, 12 end-to-end tests on real Postgres and HTTP (acceptance: a click, then the next marketing **and** transactional message to that address are denied `suppressed`; forged, tampered, junk and crossed-tenant tokens are one 404 and change nothing; GET changes nothing; rotation; rate limit; nothing logged), 12 page tests. Broke the code 16 ways: 13 caught at once, 3 survived and each led to a stronger test (a hand-built signed token for another channel, an address already suppressed by a bounce, and a warmed-up pool so concurrent requests really overlap); all 16 are now caught.
- **Also fixed:** the quiet-hours gate test failed before 09:00 UTC (message expired after 24 h, same line as PR #22), and a pg import in the new file broke the engage import lint.
- **Honest caveats:** an opt-out suppresses the address for **every** purpose (WP-11 design, R-3), so someone who unsubscribes from marketing also stops receiving order mail at that address until the tenant removes the suppression; decide whether that is what Kitapyurdu wants. Nothing was sent to a real mailbox provider with these headers: Gmail/Yahoo's bulk-sender handling is unverified until a real marketing test to a Gmail inbox. The page cannot re-subscribe (a grant needs the tenant's own consent evidence). Nothing calls `buildUnsubscribeLinks` in production yet: the renderer (WP-14) will.
- **For you:** set `ENGAGE_PUBLIC_APP_URL` and `ENGAGE_PUBLIC_API_URL` on Railway before the first marketing send. Open PRs #20, #22 and #23 are still waiting for a merge.
- **Next:** WP-14 (template rendering from Unlayer HTML with safe variables and preview).

## 2026-11-09 · Engage shell: /marketing without Company-OS errors
- **Found:** after the first tenant sign-in, `/marketing` on the engage surface showed "Reimbursement access not set up for this user" (red banner, Funnel/Brands, approval-queue toast), Lucy failed with 404 on `/api/knowledge-hub/ai/answer`, and the shell called ~12 frozen Company-OS endpoints (projects, tasks, chat, badges, activities, leaderboard, reimbursement/approval counts, notifications, marketplace, Dora insight counts) that answer 404/403 on engage.
- **Decision (with Hamza):** the legacy marketing API stays closed to engage tenants. It is pinned to the `messign` organization in `reimbursementAuth`, and making it tenant-aware would expose other organizations' data: its queries rely on RLS through a bypassing role, and several of its tables have no RLS (current-state §3; confirmed `marketing_brand_profiles`, `marketing_approval_queue`, `marketing_email_campaigns`, `notifications` locally). Lucy/Dora stays frozen for tenants (ADR-009).
- **Done (client only):** on the engage surface `/marketing` shows a plain engage home (`client/src/engage/EngageHomePage.tsx`, no API calls) instead of the legacy hub; the shell no longer loads Company-OS data, the reimbursement provider, the notification bell, the marketplace query or Dora insight counts (`mountsFrozenModules()` in `lib/productSurface.ts`, mirroring the server); the default view is no longer the frozen dashboard. API errors now carry their HTTP status and queries never retry a 4xx.
- **Verified:** client 574 tests passed, `tsc` clean; new tests for the surface helper, the marketing view per surface, and the retry policy. Browser (local engage): `/marketing` renders the engage home with zero `/api` requests and no new console errors. Workspace surface covered by tests only (not clicked through).

## 2026-11-08 · Engage tenant sign-in (found while running Engage locally)
- **Found:** no engage tenant user could sign in. `POST /api/auth/login` (and the login form) accepted only `@messign.com`, and the user lookup after the password check was hard-wired to the default `messign` organization, so a tenant admin got "User not found" even with the right password. Same in production.
- **Done:** addresses outside `@messign.com` are accepted only where engage is mounted (`PRODUCT_SURFACE` engage/all) and only for accounts of an organization with `product = 'engage'`; such users are looked up in their own organization at login and in `/api/auth/me`. Anything else is refused exactly like a wrong password, after the password check (no account probing). The login form drops the domain rule on the engage/all surface. Company-OS sign-in unchanged. Note in ADR-002.
- **Verified:** new integration test on the real auth + engage routers and Postgres (tenant admin signs in, token carries their own organization, `/api/auth/me` and `/api/engage/me` work and show only their tenant; wrong password, unknown address and a right-password Company-OS account outside `@messign.com` get identical refusals; workspace surface still 403; `all` surface works); client schema test. Broke the change 9 ways, all caught. Full suites: server 1439 passed, 6 skipped; client 563 passed; `tsc` clean on both. In the browser (local engage dev setup): tenant admin signs in, is sent to the forced password change, then lands on `/marketing`.
- **Not done / found:** the engage shell still wraps pages in the Company-OS reimbursement provider, so `/marketing` shows "Reimbursement access not set up for this user" for tenant users (separate fix). Non-production builds still accept the demo password `test123` for any account (pre-existing dev self-heal).

## 2026-11-08 · WP-12 follow-up (first real SES send: delivery report lost to a race)
- **Found:** the first real send reached the inbox, but the `delivered` report never changed the message. Railway's HTTP log showed the webhook POST at the same second as the send (200). SES reported delivery before Messign had stored the SES message id, so the report was "unmatched", dropped, and answered 200, which stops SNS retrying.
- **Fixed:** the webhook answers 503 when any report is unmatched, so SNS retries (matched events are already stored; repeats are skipped). Regression test reproduces the race (id not stored yet → 503 → stored → retry applies `delivered`); mutation check: removing the fix fails it and the cross-tenant test. Full suite 1432 passed, 9 skipped; `tsc` clean.
- **Proof still pending:** deploy this, then send a new test message (`engage:send-test`); the old test message stays `sent`.

## 2026-11-08 · WP-12 (email adapter and signed webhooks)
- **Done:** Amazon SES (API v2) adapter with hand-written SigV4 signing; SES → SNS → `POST /api/engage/webhooks/:accountId` with SNS signature verification, topic pinning, certificate-host pinning and automatic subscription confirmation; hard bounces and complaints suppress the address in the same transaction; migration `118_engage_email_webhooks.sql` (`complained` event type, one-row pre-auth account lookup); setup runbook `docs/runbooks/ses-sandbox-setup.md`. Notes in ADR-004 (WP-12).
- **Verified:** `tsc` clean; full suite 1431 passed, 9 skipped. SigV4 reproduces AWS's published `get-vanilla` test vector; the SNS string-to-sign matches the AWS documentation example byte for byte. 41 SES unit tests and 11 end-to-end tests on the real HTTP stack and Postgres: dispatch → (faked) SES → signed Delivery/Bounce/Complaint notifications → status, suppression, and the gate denying the next send; forged, tampered, re-signed-for-another-topic and foreign-certificate notifications → 401 with nothing changed; unknown or disabled account → 404; certificate unavailable → 503; reports never cross tenants. Broke the adapter, signer, route and migration 45 ways: 44 caught, 1 equivalent (the route's own "account active" check, which the credential store repeats). Mutation testing found 5 test gaps; all closed. The isolation suite caught the new pre-auth policy and the unauthenticated route on the first run; both are now explicit, narrow exceptions.
- **Honest caveats:** **nothing has touched real AWS.** Acceptance item "delivery to a verified test inbox" needs your SES sandbox account (runbook steps 1–2). SES has no idempotency key, so a crash after SES accepted a message can send it twice. `List-Unsubscribe` comes with WP-13.
- **For you:** run `npm run db:migrate` on production (116, 117, 118). Then, when you want a real send: create the SES sandbox side and store the account as in the runbook, and tell me; I will help verify the first delivery.
- **Next:** WP-13 (unsubscribe token, one-click `List-Unsubscribe`, preference page).

## 2026-11-08 · WP-11 (send gate)
- **Done:** migration `117_engage_send_gate.sql` (`send_decisions`, `send_allowlist`, `rate_cards`, `budget_caps`, message expiry and cost reservation, quiet-hours function, `claim_message` now requires an allow decision); `server/src/engage/messaging/gate.ts` replaces the interim gate; `gateConfig.ts` for the allow-list, rate cards, budget caps, quiet hours and frequency cap. Design in ADR-004 and ADR-008 (WP-11 notes).
- **Kill switches:** `SEND_MODE` off and tenant `send_enabled` false both hold messages without writing anything, and are read again per message, so flipping either stops a running batch at the next message (tested: 3 sent, 17 held). A held message expires after 24 h by default instead of going out late.
- **Verified:** `tsc` clean; full suite 1379 passed, 9 skipped. 31 new real-Postgres gate tests plus 22 content-rule unit tests, covering every roadmap acceptance item: no consent → deny; consent revoked after creation or between retries → deny; sandbox + non-allow-listed → deny (also: removed entry, other channel, other tenant); suppressed address under a new profile → deny for every purpose; `SEND_MODE=off` → 0 adapter calls and no rows; budget exceeded → deny, exact at the cap, and 15 concurrent sends against a cap of 5 send exactly 5. Quiet hours checked against a reference implementation on 300 random instants in four time zones (two with daylight saving). The database refuses a claim with a missing, denied, stale, foreign-message or foreign-tenant decision. Broke the gate, its migration and config 65 ways: all 65 caught, after adding tests for 9 gaps the first run exposed.
- **Honest caveats:** content checks catch obvious omissions (no unsubscribe link, no `iptal`/`stop`, bad sender ID length); they do not make a message lawful. The readiness item list per channel is our reading of ADR-004, not legal advice. One cost unit per message (no SMS segments, no actual provider cost). The per-tenant-and-channel lock serialises gate decisions; fine at pilot volume, measure at WP-32. `send_enabled` still has no setter (WP-22); set it in SQL for now. If both delivered and failed reports arrive, the first still wins (WP-10).
- **For you:** run `npm run db:migrate` against production to apply 116 and 117. Nothing calls dispatch yet, so this changes no behaviour.
- **Next:** WP-12 (email adapter on a Messign-owned sandbox ESP, signed webhooks, bounce/complaint suppression). Needs the sandbox ESP account (D-05).

## 2026-11-08 · WP-10 (messaging core)
- **Done:** migration `116_engage_messages.sql` (`engage.messages`, append-only `engage.message_events`, `engage.claim_message`); `server/src/engage/messaging/` with the provider-neutral adapter contract and registry, the mock adapter (scriptable failures, signed delivery reports), the ledger functions (`createMessage` with idempotency, `getMessage`, `ingestProviderEvents`, `ingestWebhook`), `dispatchMessage`/`dispatchDue` (claim, retry with backoff, lease recovery), and a deterministic delivery-report simulator (shuffle, duplicates, missing reports). Design in ADR-004 and ADR-008 (implementation notes).
- **Interim gate:** until WP-11, `dispatchMessage` holds everything while `SEND_MODE` is off, allows only the mock adapter on a test account in sandbox, refuses live outright, requires consent for marketing, and blocks suppressed addresses and missing recipients. A test enforces that only `dispatch.ts` calls an adapter's `send`. There is no `send_decisions` table yet; the reason is on the `blocked` event.
- **Verified:** `tsc` clean; full suite 1326 passed, 9 skipped. 94 new tests on real Postgres through the non-bypass role: status machine for every order of delivered/failed/bounced/sent reports, 300 messages with shuffled and duplicated reports reach the expected status and a second pass changes nothing, 10 concurrent dispatches send once, 20 concurrent creates make one row, forged or tampered webhooks rejected, crash recovery by lease, no addresses in events or logs. Broke the migration and code 66 ways: 62 caught; 4 accepted (an attempt-limit guard that the dispatcher's own checks make unreachable, the SEND_MODE-off check that exists twice on purpose, and the loop that keeps `dispatchDue` going after an unexpected error, which no test can trigger). Mutation testing found 13 gaps in my first test set; all closed.
- **Found on the way:** the event trigger refuses an insert without a tenant context even from a connection that bypasses RLS. The isolation seeder had to set one. Any future admin tool that writes events must do the same.
- **Honest caveats:** nothing sends for real: no real adapter exists and live mode is refused. Two different final reports for one message (delivered vs failed) are decided by arrival, first wins; that is a choice, not a fact about providers. A crash between "provider accepted" and "recorded" re-sends with the same idempotency key, which only a provider that deduplicates on it will absorb. `message_events` is not partitioned; revisit at the WP-32 volumes. No public webhook route yet (WP-12). Cost columns exist but are empty (WP-11).
- **For you:** run `npm run db:migrate` against production to apply 116. It only adds tables and functions; nothing calls them until a later work package wires dispatch to a job.
- **Next:** WP-11 (full send gate, `send_decisions`, rate cards and budget caps, recipient allow-list, kill switch). It must replace the interim gate, not wrap it.

## 2026-11-08 · WP-09 (CSV import and synthetic tenants)
- **Done:** migration `115_engage_imports.sql`; CSV importer for profiles (with consent evidence columns) and orders, run as a pg-boss job with a value-free report, dry run, and operator CLI (`npm run engage:import`); `POST/GET /api/engage/imports` for tenant admins; synthetic tenant generator (bookstore and florist, Turkish names, deliberate mess) with `npm run engage:synthetic`; format guide `docs/onboarding/csv-import-format.md`. Details in ADR-005 (implementation notes).
- **Verified:** `tsc` clean; full suite 1246 passed (two consecutive runs). 28 unit tests and 23 real-Postgres tests (normalization, evidence rules, merge of duplicates within and across chunks, conflicts reported, erased profiles refused, idempotent re-run adds no rows, orders create events but no outbox rows, dry run writes nothing, job deletes the uploaded file, admin-only HTTP, tenant separation, no PII in reports or logs). **100,000 synthetic profiles round-trip** (about 30-45 s locally): the database ends with exactly the profile and order counts the generator states, no value has two active owners, and a re-run adds nothing. The generator's guards only allow `example.*` emails and the `+90 5000` test range. Broke the importer, job, routes, generator and migration 23 ways: 22 caught outright, 1 equivalent (BOM strip, because header trimming already removes it); one gap found and closed (nothing checked that shared emails are generated).
- **Flake fixed:** `ALTER ROLE messign_engage` in the test fixture could collide with the migration-runner tests (the role is cluster-wide; the advisory lock is per database), failing a suite with "tuple concurrently updated" now and then. The fixture retries it. It was already possible; more engage suites made it likelier.
- **Honest caveats:** the `+90 5000` range is our own choice, not an official reservation. Import speed was measured on a local database, not Railway. Orders older than 399 days are reported, not stored, so lifetime spend is not available to segments yet. An import stopped by a database error keeps rows already written; re-run the same file to continue.
- **For you:** run `npm run db:migrate` against production to apply 113, 114 and 115. The import handler registers itself at boot when engage is mounted and pg-boss is on.
- **Next:** WP-10 (messaging core: adapter interface, message ledger, idempotency, mock adapter, DLR simulator).

## 2026-11-08 · WP-08 (Ingestion API v1)
- **Done:** migration `114_engage_events.sql` (partitioned `events`, `event_keys` for dedup, `trigger_outbox`); `POST /api/engage/v1/profiles:upsert`, `events:track` (batch of 500), `journeys/:key/trigger` (validates, answers 501 until WP-16), `GET openapi.json`; API-key auth with scopes and a per-key rate limit; profile service can now run inside a caller's transaction. Details in ADR-007 (implementation notes).
- **Verified:** `tsc` clean; full suite 1195 passed. 45 new tests (unit and real-Postgres over HTTP): duplicate event gives one row and one outbox row, also when replayed with another timestamp, within one batch, and the same id in another tenant is separate; rejected events leave no trace and can be resent corrected; cross-tenant profile ids rejected; events immutable, partitions unreachable except through the parent; no PII or keys in logs; OpenAPI matches the routes; limiter sits between authentication and scope on every route. Broke the migration and code 21 ways: all caught after two test additions (a lock on partition creation and strict consent bodies had survived).
- **Bug found by the tests and fixed:** two requests creating the same new month's partition at once could fail (the existence re-check after taking the lock did not see the other transaction's commit). Fixed before it ever reached a database.
- **Not done:** the pg-boss drain and trigger evaluation (WP-16), retention scheduling, shared rate-limit counter, SDKs.
- **For you:** run `npm run db:migrate` against production to apply 113 and 114. Then an ingest key can be created with `POST /api/engage/admin/organizations/:orgId/api-keys` (scopes `ingest`, optionally `journeys:trigger`).
- **Next:** WP-09 (CSV import and synthetic tenant generator).

## 2026-11-08 · WP-07 (Profiles, identifiers, consents, suppressions)
- **Done:** migration `113_engage_profiles.sql` (five RLS-forced tables), `engage/profiles.ts` (normalization, upsert with identifier history, consent ledger, suppression, fail-closed checks), read-only `GET /api/engage/profiles/:id`. Details in ADR-005 (implementation notes).
- **Verified:** `tsc` clean; 29 unit tests; 35 real-Postgres tests as the non-bypass role (identifier uniqueness and normalization in the DB, cross-tenant child rows refused, append-only ledger and suppressions, state only via trigger, late-arriving older consent, opt-out atomicity, 404 for another tenant's id, no emails or phones in logs); the isolation suite now covers all five tables. Full suite 1150 passed. Broke the migration 14 ways on fresh databases: 12 caught outright; 2 survived because a second layer catches the same thing (purpose CHECK repeated on `consent_state`; composite foreign key repeated on `consent_state`), and removing both foreign-key layers together was caught.
- **Not done:** events (WP-08), CSV import (WP-09), erasure (WP-35), IYS (WP-26), gate wiring (WP-11), any UI (WP-19).
- **For you:** run `npm run db:migrate` against production to apply 113 (additive; engage code does not need it until WP-08 uses it).
- **Next:** WP-08 (ingestion API), then WP-09.

## 2026-11-08 · Release safety (not a WP)
- **Done (PR #12):** CI job **Production build** (production env, the real `railway.json` build command, server and client); **Post-deploy smoke** workflow (fails loudly on a failed Railway deploy, otherwise runs `scripts/smoke-production.sh`, 12 read-only checks, also runnable by hand); `docs/runbooks/release-and-rollback.md`. Branch protection on `main`: PR required (0 approvals), checks "Type-check & test" and "Production build" required, no force-push or deletion, enforced for admins too.
- **Verified:** the old build command under production env reproduces the TS2688 outage (so the job would have failed on it); both CI jobs green on the PR; after merge, the smoke workflow triggered on Railway's success status and passed.
- **Not done:** backup restore never drilled (runbook says so); `ENGAGE_MASTER_KEY` backup outside Railway is on you; 40 npm vulnerabilities, secret scanning and Dependabot are a separate session. Admin enforcement means even you must open a PR for `main`; to bypass in an emergency, temporarily untick it in Settings, Branches.
- **Next:** WP-07, then WP-08, then WP-09.

## 2026-11-08 · WP-06 (Credential store)
- **Done:** migration `112_engage_channel_accounts.sql` (RLS-forced table; the engage role can read and insert but cannot edit secrets or delete rows); AES-256-GCM envelope encryption with a versioned master key and tenant/row binding (`engage/crypto.ts`); store with create, rotate (new row, old disabled), disable and a server-only loader (`credentials.ts`); tenant-admin API under `/api/engage/channel-accounts`; redacting engage logger plus redaction rules; master-key rotation job (`npm run engage:rewrap-keys`); production refuses to mount engage without a valid `ENGAGE_MASTER_KEY`. Details in ADR-006 (implementation notes).
- **Verified:** `tsc` clean; 29 crypto/redaction/validation unit tests; real-Postgres HTTP tests for write-only responses, cross-tenant 404s, admin-only on every route, rotation history, fail-closed decryption (tamper, moved ciphertext, wrong key, no key), immutability under the engage role, master-key rotation, and no secret, key, ciphertext or hash in any log or response. The isolation suite now covers the new table and loops over the whole schema. Real server boots: valid key mounts; malformed key or production without a key does not mount; master key never in the log. Broke the code and migration 24 ways; all caught except one equivalent case (binding on the secret layer alone, see ADR). A first mutation run stacked mutations because of my script (zsh word splitting); I reversed them exactly, proved it with the suite, and redid the run from git-index backups.
- **Not done:** provider-specific secret schemas (arrive with the adapters, WP-10/12/27/28); an audit trail beyond logs (WP-31); the send gate's use of `loadAccountSecrets` (WP-11).
- **Production (2026-11-08):** Hamza ran `npm run db:migrate`; 112 applied (114 rows in `schema_migrations`). Verified read-only: `channel_accounts` exists with RLS enabled and forced, one tenant policy, 0 rows; the engage role holds only SELECT and INSERT plus UPDATE on `status`, `wrapped_data_key`, `key_id` (not on secrets, config, owner or fingerprint) and cannot DELETE; the active-label unique index exists; role still login-enabled, not superuser, no bypass.
- **For you, before engage works in production:** run `npm run db:migrate` again (applies 112), and set `ENGAGE_MASTER_KEY` (`openssl rand -hex 32`) on the Railway API service, and back that key up somewhere outside Railway. Without it engage does not mount.
- **Next:** WP-07 (profiles, identifiers, consents), then WP-08, then WP-09 as you asked.

## 2026-11-08 · WP-03 (Migration baseline and single runner)
- **Done:** captured the production schema read-only (`pg_dump --schema-only`, no row data, using the `DATABASE_PUBLIC_URL` in `server/.env` with Hamza's go-ahead) and committed it as `server/src/migrations/000_baseline.sql` (ADR-010). The runner (`npm run db:migrate`) is now the only way to change schema: empty database gets the baseline; an existing database adopts it only if all 230 baseline tables exist, otherwise it refuses and writes nothing; per-migration transactions; advisory lock. Deleted the 110 legacy migrations, `server/src/db/migrations/` (24 files), `schema.sql` and the scripts that only applied them (`db:fix`, `db:add-tags`, `db:opportunity-hub`, `db:knowledge-v12`, `db:ensure-marketing-approval-queue`, `db:migrate-runner`). A test blocks new runtime DDL in TypeScript (12 pre-existing files frozen). CI database is now `pgvector/pgvector:pg17`.
- **Verified:** a fresh database built from the baseline matches production: text diff of `pg_dump -s` differs only in 96 CHECK expressions printed differently by Postgres 17.8 (prod) vs 17.11 (mine), and all 15 structural counts (tables, columns, indexes, constraints, policies, RLS flags, functions, materialized views, triggers, enums, sequences) are identical. Read-only check of the real database: all 230 tables present, so on production the runner will adopt the baseline and apply only migration 111. Runner tests on real Postgres: empty database, second run no-op, adoption, refusal when behind, rollback, recording atomicity, two runners at once. Broke the baseline, runner and DDL freeze 8 ways; all caught. Full suite stable over 4 runs.
- **Bugs found and fixed:** (1) the first baseline included the live `schema_migrations` table, so a fresh database failed; now excluded. (2) **WP-04 provisioning would have failed on production**: the real `reimbursement_users.tenant_id` is `NOT NULL` with no default and my stub table hid it. Fixed in `provisionOrganization.ts`; the engage tests now build the database with the real runner, so WP-04 and WP-05 are finally tested against the real schema.
- **Production deploy (2026-11-08):** Hamza ran `npm run db:migrate` against production. It adopted the baseline without running it and applied migration 111; 113 rows now in `schema_migrations`. Verified read-only afterwards: structure equals the baseline plus exactly `organizations.product` and its CHECK; `engage` has 3 tables, all with RLS enabled and forced, 0 rows; `engage.lookup_user` exists. The `messign_engage` role was then given a login with a generated password (stored only in the local gitignored `server/.env` as `ENGAGE_DATABASE_URL`). Verified as that role on production: passes the boot check, sees no rows without a tenant, denied on `reimbursement_users` and `employee_auth`. No tenants or data were created. Remaining for you: set `ENGAGE_DATABASE_URL` (same password, host `postgres.railway.internal:5432`) and `PRODUCT_SURFACE=all` on the Railway API service after the code is merged and deployed.
- **Earlier note, now superseded:** production had not been touched when this work was written. Running `npm run db:migrate` there will record the baseline (no DDL) and apply migration 111 (creates schema `engage`, role `messign_engage`, adds `organizations.product`). The baseline needs pgvector, so the database tests skip on Postgres 16 without it. `db/migrations/00x` RLS scripts and `db/scripts` role scripts are still outside the runner. Local developer databases that are behind will be refused by the runner and need recreating.
- **Next:** WP-06 (credential store).

## 2026-11-08 · WP-05 (Tenant-isolation adversarial harness)
- **Done:** shared real-Postgres fixture (two tenants plus a platform admin, connected as `messign_engage`); generic per-table suite that enumerates the `engage` schema; import-lint test for `server/src/engage/**`. Covers target-state section A: test 1 (read, update, delete, move and cross-insert per table), 2 (no tenant context, empty setting), 3 (ENABLE + FORCE RLS, `organization_id NOT NULL`, every policy bound to the tenant, no privileges on legacy tables), 4 (HTTP: claim or key decides the org, spoofed headers ignored, tenant admins blocked from platform routes, every route starts with an auth middleware), 7 (plaintext key, one-time password, their hashes absent from logs and later responses), 8 (A, B, A on one connection, failed transaction leaves no tenant). Adding an engage table without a seeder in `helpers/seeders.ts` fails the suite.
- **Verified:** `tsc` clean; suite stable over 3 consecutive runs on one scratch DB and leaves no rows. Broke the database 9 ways (permissive policy, bypass role, open key lookup, no insert guard, extra permissive SELECT policy, FORCE RLS dropped, new table without RLS, legacy grant, nullable `organization_id`) and the import lint 4 ways; each was caught, for the right reason. The fixture refuses to run if the legacy pool does not point at the scratch DB (it caught my own import-order mistake).
- **Not done:** target-state tests 5 (webhooks) and 6 (job payloads) need webhooks and the executor (WP-10, WP-16). Test 4's "user of A requesting B's id returns 404" has no tenant-owned id routes to hit yet; it applies from WP-07 on, and the route-guard check already forces authentication on any new route. Test 7's `channel_accounts` part lands with WP-06. CI Postgres runs as a superuser role; the engage role is what is tested, as intended.
- **Next:** WP-06 (credential store). WP-03 still waits for the schema dump.

## 2026-11-07 · WP-04 (Engage schema and tenancy foundation)
- **Done:** migration `111_engage_tenancy.sql` (schema `engage`, `organizations.product`, `tenant_settings`, `tenant_readiness`, `api_keys`, role `messign_engage` without login, FORCE RLS on all three tables). Engage pool and boot check (`engage/db.ts`), `requireEngageUser`, `requireApiKey`, `requirePlatformAdmin`, org provisioning and API key creation under `/api/engage`. Mounts only on surface `engage`/`all` and only if the role cannot bypass RLS. Design deviations are listed in ADR-002 (implementation notes).
- **Verified:** `tsc` clean; 23 unit tests; 13 real-Postgres tests (role boot check, schema guard, cross-tenant read/insert/update/delete, no-context reads, org switching on one connection, API key lookup, auth paths). I broke the migration 6 ways (permissive policy, BYPASSRLS role, open key lookup, missing WITH CHECK, extra grant, missing RLS) and the tests failed each time. A booted server and signed test tokens exercised 21 HTTP cases: two orgs provisioned, wrong or missing org claim rejected, key org taken from the key, revoked key rejected, no key or password in the log. Boot refuses to mount with a superuser role or no URL. CI now runs a Postgres 16 service for the real-Postgres tests.
- **Not done:** `channel_accounts` and envelope encryption (WP-06); the import-lint test and HTTP-level adversarial suite (WP-05, which also covers target-state tests 4 to 8 properly); per-key rate limiting (WP-08); `send_enabled` readiness constraint (WP-11/22). Not tested against a database built from the real legacy schema, because WP-03 (baseline) is blocked on the schema-only dump; the migration only needs `organizations`, `reimbursement_users` and `employee_auth`, which I checked against the repo's definitions. The CI Postgres service is untested until the PR runs. No real engage database role exists yet outside my scratch databases: you need to run `db/scripts/create_engage_role.sql` and set `ENGAGE_DATABASE_URL` per environment.
- **Next:** WP-05 (adversarial harness) then WP-06 (credential store); WP-03 when the dump arrives.

## 2026-11-07 · WP-02 (Repo cleanup + product surface)
- **Done:** removed `knowledge-hub/`, `knowledge-hub.zip/`, all `*.dump`, root ComfyUI/Python scripts and `server/db/` RLS-unblock SQL. `/api/seed` no longer mounts in production. Added `PRODUCT_SURFACE` and `VITE_PRODUCT_SURFACE` (default `workspace`, so current deploys are unchanged). On `engage`: frozen routers, modules and the budget and publisher jobs do not start; frozen nav, command items, mobile tabs and Company-OS widgets are hidden; frozen client paths redirect to `/marketing`. README and CLAUDE.md updated.
- **Verified:** `tsc` clean in both workspaces; server 955 passed / 9 skipped and client 560 passed with Postgres and Redis unreachable. Booted real servers: frozen API routes return 404 on `engage` and 401 on `workspace`; kept routes match on both; an invalid value stops boot. Browser check of the client on `engage` at desktop and mobile widths, using a fake local session.
- **Not done:** `dal/time` kept, because the Executive timesheet feature uses it (see decisions-pending). `organizations.product` is WP-04. BullMQ workers, pg-boss jobs and event subscribers still start on `engage`. Frozen features inside the marketing module (social publishing, competitor intelligence) are not split out. `/api/seed` production behaviour is unit-tested only, not boot-tested. Legacy client code still sends the ignored `X-User-Id` header, so CORS still allows it. A stray `.claude/worktrees/amazing-elion` gitlink remains tracked.
- **Blocker for you:** the repo is public and the removed dumps, which contain table data, remain in git history (see decisions-pending).
- **Next:** WP-03, blocked on the schema-only dump (`pg_dump -s`); otherwise WP-04.

## 2026-11-07 · WP-01 (Safety & CI baseline)
- **Done:** server `tsc` fixed (`gateway.ts:83` — `Anthropic.ContentBlockParam` no longer exported by installed SDK 0.32.1; retyped to `Array<TextBlockParam | ToolUseBlockParam>`, the two block kinds actually pushed). CI (`.github/workflows/ci.yml`) now runs on Node 22 (matches `.nvmrc`) and adds a `npm test` step (root → both workspaces) after type-check. `SEND_MODE` (ADR-004: `off` default/unset/invalid, `sandbox`, `live`) now gates every legacy marketing adapter (email, LinkedIn, X, Instagram, blog webhook) via `isSendModeLive()` in `adapterUtils.ts` — replaces the inconsistent per-adapter flags (`EMAIL_FORCE_REAL`, `X_FORCE_REAL`, `LINKEDIN_FORCE_MOCK`, bare token/webhook presence). `MARKETING_PUBLISHER_ENABLED` cron now defaults OFF (was default-on, opt-out). Removed the `x-user-id` header auth bypass entirely — `requireAuth`, `reimbursementAuth`, `adminAuth` (NODE_ENV-gated, so a non-production env was an open door — R10) and the always-on fallback in `routes/channels.ts` / `routes/chat.ts` (not even NODE_ENV-gated). `db:verify-rls` (`scripts/verifyRls.ts`) rewritten: requires a dedicated `RLS_VERIFY_DATABASE_URL` (never the app's superuser `DATABASE_URL`/`pool`), asserts the connected role has neither `BYPASSRLS` nor `SUPERUSER` before running the RLS check — fails closed with a clear message otherwise (D-07). Also fixed one pre-existing broken test (`marketingContentWorkflow.test.ts` — relied on the default `maxTruthRetries` before commit `d1e2d110` lowered it; made explicit in the test).
- **Verified:** server `tsc --noEmit` clean; server tests 933 passed / 9 skipped; client tests 556 passed, run with Postgres and Redis unreachable to match CI. `sendModeGate.test.ts` covers all 5 adapters. CI went red on the first push (3 tests needed a live Postgres/Redis, the A1 env-dependent failures); those tests now mock the dependency. The first local "green" only held because local Postgres and Redis were running.
- **Not done (explicitly out of scope — later WPs):** the `messign_engage` non-bypass role + pool itself (WP-04); the full send gate with `send_decisions`/consent/suppression (WP-11); `db:diagnose-rls` left as-is (diagnostic tool, not a pass/fail check).
- **Next:** WP-02 (repo cleanup + `PRODUCT_SURFACE` flag + CLAUDE.md refresh + README).

## 2026-11-07 · Founder decisions recorded
- **Approved:** D-01, D-02, D-09, D-10, D-11 (10%), D-12. **Pending:** D-03 (entity), D-04 (hosting). D-05 = sandbox testing only. D-08 = default pilot design added to the roadmap. Kitapyurdu/Lilyana are prospects only.
- **D-07 finding:** the production app connects as `postgres` SUPERUSER/BYPASSRLS, so RLS is ignored at runtime (R1 confirmed). `reimbursement_requests` RLS was enabled on Railway (no runtime effect under superuser). ADR-002 amended: engage gets a dedicated non-bypass role and its own pool. ADRs 001–009 accepted.
- **Still needed:** a schema-only dump (`pg_dump -s`) for WP-03; D-06 clarification (Related Digital).
- **Next:** WP-01.

## 2026-11-07 · Session A2 addendum (founder answers)
- **Answers:** Kitapyurdu has no CEP (greenfield). Neither Kitapyurdu nor Lilyana will take any action until the business officially starts; build on mock data and a test setup. The Alaris platform supports a domestic TR route.
- **Plan changed to v2:** 90-day goal = pilot-ready on business start day (synthetic tenants, allow-listed test recipients only, no real personal data). Added WP-35 (erasure/export, moved out of WP-09), WP-36 (segments + scheduled trigger, P0). WP-09 now includes the synthetic generator. WP-33/34 became onboarding kit + business-start dry run. Tenant-side dependencies moved to a business-start list (B1–B8).
- **Next:** WP-01 after D-01 approval.

## 2026-11-07 · Session A2 (strategy & plan, docs only)
- **Done:** web-verified competitive matrix; strategy answers (product-vision, market-positioning); TR obligations doc; target architecture; ADR-001…009; 90-day roadmap; backlog; decisions-pending; CLAUDE.md pointer.
- **Key findings:** Turkish operators block A2P SMS with links from abroad, so SMS needs a domestic route. Local incumbents (Related Digital, Netmera) already cover İYS, and Netmera offers TR hosting, so compliance is table stakes. Related Digital's references include idefix and D&R, Kitapyurdu's closest competitors.
- **Remaining:** founder decisions D-01…D-12.
- **Next:** WP-01 (Week 1, S1) after D-01 approval.
- **Blockers:** D-07 (live DB dump) for WP-03.

## 2026-11-07 · Session A1 (reconnaissance, read-only)
- **Done:** current-state.md, feature-maturity-matrix.md, risk-register.md, technical-debt.md; master prompt saved to `docs/strategy/master-prompt.md`.
- **Test baseline:** server 906 pass / 3 env-dependent fail / 9 skipped (123 files); client 557 pass (98 files); server `tsc` 1 error (`services/ai/gateway.ts:83`); client `tsc` clean.
- **Next:** Session A2.
