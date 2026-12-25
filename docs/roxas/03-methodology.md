# Chapter 3: Methodology

## Approach
Two sprints on the branch `fix/safe-records`. Sprint 1 fixes the app. Sprint 2 fixes Android and the release. Nothing merges to `main` until both are accepted, because every push to `main` publishes a new APK, and today each new APK can force an uninstall.

Each fault is reproduced with a failing test first, then fixed.

## Stack and why
React 19, TypeScript and Vite stay as they are. New packages, all at fixed versions:

| Package | Used for | Ships in the app? |
| --- | --- | --- |
| `fake-indexeddb` | Testing storage failures | No |
| `jsdom`, `@testing-library/react`, `@testing-library/user-event` | Testing buttons, dialogs and Undo | No |
| `@capacitor/core`, `@capacitor/filesystem` | Saving a backup file on Android | Yes |
| `@capacitor/cli`, `@capacitor/android` | Building the APK. The release installs whatever is newest today. | No |

## Architecture
![How Pondo opens and saves records](img/safe-storage.svg)

| Part | Job |
| --- | --- |
| `src/storage/db.ts` | Loads and saves. Answers `data`, `empty`, `failed` or `conflict`. Keeps the undo copy. |
| `src/domain/ledgerActions.ts` (new) | Start Fresh, sample data, and currency rules, without any screen code |
| `src/domain/backup.ts` (new) | Checks a whole backup file before it is used |
| `src/platform/saveFile.ts` (new) | Browser download, or the Documents folder on Android |
| `src/components/ConfirmDialog.tsx`, `UndoToast.tsx`, `StorageProblem.tsx` (new) | The question, the 10-second Undo, and the Retry screen |
| `src/App.tsx` | Connects the parts. No large rewrite. |

## Data
The database name, store and keys do not change, so v1.0 data opens as it is.

- Each saved record gains a save number, `rev`, and a time. A v1.0 record counts as number 0.
- **Saving** happens in one transaction: check that the stored number is the one we loaded, write the records with the next number, and write the undo copy if there is one. "Saved" means the transaction completed, with `strict` durability.
- **If the number does not match,** another tab saved first. Pondo saves nothing and asks for a reload.
- **Fallback copy:** it also carries a number, and the higher one wins. If two different copies have no number to compare, Pondo asks which one to open and keeps the other as the undo copy.
- **Undo copy:** one previous state, kept until the next big action. Undo swaps the two, so an Undo can itself be undone. If entries were added since, the question says how many will be replaced.
- **Sample entries** are the built-in ones, known by their fixed ids. Everything else is real.

## Rules for money
- **Currency** can change only when there are no real entries. The rule sits in the domain code, not only in the menu. Limits, bills and sample amounts keep the same number. Going to yen rounds centavos.
- **CSV columns** match whole words. "In" counts only when it is the entire column name. Import stops, and says why, when:
  - there is no date column,
  - there is neither an amount column nor both a money-in and a money-out column,
  - two columns fit the same job equally well, or
  - there is one amount column and no negative values, because money in and money out cannot be told apart.

### Update after the Sprint 1 review: pesos only
This replaces the currency rule above. It was the user's decision on 2026-12-24.

- The currency menus and the lock are removed. Pondo reads, shows and saves pesos.
- **Old ledgers set to another currency** open as pesos. In v1.0, changing the currency changed only the label, so entries marked PHP already hold the right amount.
- **Entries that were typed in another currency** keep the number the person saw: ¥5,000 becomes ₱5,000.00, and $10.00 becomes ₱10.00. Pondo says so once and offers the old records as a file. There is no Undo, because it would only convert the same records again. If an older Undo already exists, it stays and the old records are not kept separately. Nothing is converted by exchange rate.
- **Bucket limits and bills** have no currency of their own, so they stay as stored. The message asks the person to check them, also when a peso ledger was left on yen.
- The same rules apply when restoring an old backup.
- Commas must separate thousands. "1,234.50" is fine, and "12,50" is refused instead of being read as 1,250.
- **CSV:** description and account columns are chosen exactly as in v1.0, so nothing is lost and old imports are still recognised as duplicates. Files in another currency, and files with a debit/credit word column, are refused with a reason. Account and reference numbers are never amounts.

**After the second review:**
- **Duplicates:** only rows that match an entry Pondo already has are skipped, and each entry can match one row. Equal rows inside one file are all imported, because a statement can list two equal purchases.
- **Descriptions:** common names such as "Remarks" and "Memo" are known. Rows are also compared the way v1.0 would have saved them, so old imports are still recognised.
- **Words for money in and out:** a file is refused if a column holds nothing but such words, or if one word contradicts the sign beside it. A category such as "Income" beside a positive amount is fine.
- **After the third review**, the rule above about words is replaced. A file with one amount column shows each row as money in or money out and asks: Yes, Swap in and out, or Cancel. The user approved this on 2026-12-24. Files without minus signs are no longer refused either.
- **Logged bills:** an entry marked JPY that matches a bill's title, type and amount is already in centavos, and is not multiplied.
- **Fallback copies** record which main copy they were based on. If the main copy changed since, Pondo asks which one to open.

## How we test it
| Test point | What it catches | What it misses |
| --- | --- | --- |
| `db.ts` load and save, with a fake database | Failed reads, failed saves, two tabs, old v1.0 data, undo | Real disk and browser faults |
| `ledgerActions.ts`, `backup.ts`, `csvImport.ts` | Wrong amounts, bad files, unclear columns | Screen mistakes |
| The app screen, with Testing Library | Missing questions, Undo, Retry | Looks and layout |
| A real browser and a real Android phone | Everything above working together | Other phone models |

`npm test`, the type check and `npm run build` must pass after every task.

## Android release
1. The user creates one permanent signing key on their own computer and stores it, with its passwords, as GitHub secrets. A second copy stays somewhere safe offline. Claude never sees the key or passwords.
2. The workflow builds a release APK, raises the version code, signs it, and checks the certificate. If the key is missing, the build **fails** instead of using a throwaway key.
3. Running the workflow by hand on a branch produces a test APK only. Publishing happens only from `main`.
4. The app id (`dev.mjbaltasar.pondo`) and the `https` address never change.

## Decisions
| Decision | Why | What would change our mind |
| --- | --- | --- |
| Lock the currency instead of converting | A wrong guess changes real amounts | Someone needs two currencies |
| Ask when copies cannot be compared | Guessing could hide newer entries | None |
| Save Android backups to Documents | The file survives uninstalling, with an official plugin | The phone test fails |
| No offline cache inside the Android app | Files are already in the APK, and the cache could keep showing the old version after an update | None |
| Always fetch the newest page when online, and raise the cache version | Pondo's offline cache serves the old app first, so browser users could miss these fixes | None |

The last row is **fault 9**, found while planning. It joins the scope with this chapter.

## Risks and unknowns
- **Riskiest: Android.** Saving to Documents, restoring after an uninstall, and updating in place are known only from documentation. A small test APK can settle it before Sprint 2.
- Save a Copy without permission is expected on Android 11 and later. Older phones will show a clear error unless we add more.
- The Philippine CSV presets have never been checked against real files. A real export with private details removed would help.
- Losing the signing key brings the uninstall problem back.
- Android developer verification may reach the Philippines during 2027. It does not block this work. The user decides later whether to open the free limited account.

## Sprint plan
| Sprint | Tasks | Result |
| --- | --- | --- |
| 1: Safe app | 01 to 06 | Faults 1 to 7 fixed on the branch |
| 1b: Fixes after the reviews | 10 to 13 | The findings in Chapter 5 fixed, pesos only |
| 2: Safe releases | 07 to 09 | Faults 8 and 9 fixed, then one release |

# Part 2: Plain wording (planned 2026-12-24)

Status: approved by the user on 2026-12-24. Everything above is the plan for 1.0.1.

## Approach
Change only what people read, on the branch `fix/plain-wording`. Amounts, saved records, ids and file formats stay as they are. No new packages. The findings come from `docs/look-and-feel-review.md` and a reading of every screen file.

## Rules
1. **Sentence case** everywhere: "Save a copy", not "Save a Copy". Names keep their capitals: Pondo, GCash, CSV, and the page names Home, Calendar, Charts, Buckets, History, Helper. No all-capital labels.
2. **One word per thing**, from the first table below.
3. **Charts say what they show.** The small label above a chart title goes, because it is a second name.
4. **Dates** read "Dec 24, 2026" and months "December 2026". Date and month pickers keep the look the device gives them.
5. **Every control has a name.** Text boxes and lists get a visible label that stays while typing. Icon buttons get a name for screen readers.

### Words
| Thing | Use | Replaces |
| --- | --- | --- |
| Money received | Money in | Income, Expected Income |
| Money spent | Money out | Expense, Money Spent |
| One record | Entry | Transaction, Money or Expense, Quick Entry |
| Spending group | Bucket | Envelope |
| Where money is held | Account | Wallet |
| Must-pay spending | Needs | Essential, Daily Need, Daily Needs, monthly needs |
| Money in minus money out | Left | Saved, Saved & Safe, kept safe |
| Repeating item | Bill, or Payday | Bill Due, Scheduled Bill Due, Expected payday |
| Turning a bill into an entry | Add to history | Log |

"Left" replaces "Saved" because the app only knows the money was not spent, not that it was put in savings.

### Chart names
| Now | New | Note |
| --- | --- | --- |
| Money River / How Your Money Moves | Money in and out | Parts: Needs, Other spending, Left |
| Spending Mix / Where It Went | Spending by bucket | |
| Daily Money Pulse | Money by day | |
| Safety Cushion / Rainy-Day Battery | How long your money would last | "∞" becomes a sentence saying there is nothing to compare with yet |
| Wallet Activity / Where You Pay From | Spending by account | Add "All time": it counts every month, while the others count one |

### Also removed
"Powered by BrannyGoose local-first DNA", "BrannyGoose Local Companion", "Smart Quick Parser", "Visual Clarity" and "/app Mobile Preview".

## Architecture
| Part | Job |
| --- | --- |
| `src/domain/dates.ts` (new) | Turns a stored date, month or save time into readable text. Splits the text itself, so the time zone cannot move an entry to another day. Shows an unreadable date as it is. |
| Screen files in `src/App.tsx` and `src/components/` | New words, in place. No list of all texts in one file, because there is one language. |
| `src/domain/localHelper.ts` | The same words and dates in the helper's answers |
| `src/index.css` | One visible keyboard outline for all controls |

## Data
Nothing saved is rewritten. Bucket names, bill names and sample entries are records, so "Food & Groceries" stays. Dates stay `YYYY-MM-DD` in storage, backup files and file names.

## How we test it
| Test point | What it catches | What it misses |
| --- | --- | --- |
| `dates.ts` | Wrong day, month ends, unreadable dates | |
| Every page rendered, searched for the old words and for `YYYY-MM-DD` | Forgotten places | Awkward sentences |
| Every control on every page and form has a name | Missing labels | Unclear labels |
| Existing tests, updated only where they name a changed text | Broken behaviour | |
| Real browser at 390 and 1280 pixels, light and dark, keyboard only | Cut-off text, hidden outline | Real phones |

## Decisions
| Decision | Why | What would change our mind |
| --- | --- | --- |
| Money in / Money out | The CSV import already asks this way, and Monzo uses it. Other apps differ, so this is a choice, not a standard. | The user or family prefer Income / Expense |
| Keep "Bucket" and the page names | The family knows them. "Category" is more common in other apps. | New users do not understand it |
| Keep the friendly greeting | The review found no evidence against a warm tone | The friend's answer |
| Download page changes in the same release | It names "Save a Copy" | None |

**After the review (approved by the user on 2026-12-24):** a month of needs is what was spent on needs this month, or the limits of the Needs buckets, whichever is larger. This changes a number, not only words.

## Risks and unknowns
- **Riskiest:** a changed word hides a changed behaviour. Each task therefore changes text only, and a test may change only its text.
- Family members know the old names. The release notes list old and new.
- We still do not know what the friend meant by "not widely acceptable in finance". The answer could change the word table.
- No prototype is needed.

## Out of scope
A simpler Home (next plan), layout, colours, the logo, other languages, and renaming code such as `envelopeId`.

## Sprint plan
| Task | Result | Blocked by |
| --- | --- | --- |
| 15 | Readable dates | none |
| 16 | One word per thing, sentence case on the working screens | none |
| 17 | Plain charts, Home, tour and helper | 16 |
| 18 | Named controls and a visible keyboard outline | 16 |
| 19 | Whole-app check, download page, brand guide, release notes | 15 to 18 |

# Part 3: A simpler Home (planned 2026-12-25)

Status: approved by the user on 2026-12-25. The clickable trial was done the same day, and the user kept the three blocks. Rules 10 and 12 come from the trial. Parts 1 and 2 are the plans for 1.0.1 and 1.0.2.

## Problem and goal
Home spends most of its space on five cards that repeat the menu. A friend said there were "too many things all at once". The Calendar card is also wrong: it shows the earliest bill of the month, even after its day has passed. On December 25 it showed the bill of day 20.

| Goal | Measure |
| --- | --- |
| Home shows money, not menus | No card repeats the menu. At most three blocks, plus a warning only when needed. |
| The important part needs no scrolling | On a 390x844 phone with sample data, what you have and what is coming up are fully visible |
| Coming up is true | Tests for passed days, month and year ends, day 31, and bills already in History |
| Adding an entry stays easy | "Add entry" is visible on every page at every window width |
| It feels simpler | The user and one family member try it and accept it |

## The new Home
```
 Good evening
 What you have
 ₱41,519.75
 December 2026: in ₱52,000.00, out ₱10,480.25, left ₱41,519.75

 (only when needed)  2 buckets are over their limit  >

 Coming up                              Open calendar
 Today    Fiber internet               -₱1,699.00
 Jan 15   Mid-month payday            +₱26,000.00
 Jan 20   Meralco electric bill        -₱3,500.00

 Latest entries                               See all
 Dec 24   Grab                           -₱280.00
 ... three in total
                                                 ( + )
 Home  Calendar  Charts  Buckets  History  Helper
```
The amounts are examples.

## Rules
1. **What you have** counts every entry, as now. The line below it follows the month chosen at the top, and says when more went out than came in.
2. **Coming up** always starts from today, whatever month is chosen. It shows the next three bills and paydays by date. A bill due today stays all day.
3. **A bill already in History is skipped** and its next month is used. "Already" means an entry with the same name, the same type and the same due date, which is what "Add to history" makes.
4. **Home never says a bill is unpaid, late or paid.** Pondo cannot know: someone may have typed the entry with another name.
5. Day 31 in a shorter month means its last day, as in the Calendar.
6. **Latest entries** are the first three in History's order.
7. **Buckets** appear only when at least one is over its limit in the chosen month.
8. **No entries yet:** one sentence and an "Add entry" button in place of the month line and the empty list. Coming up still shows if there are bills.
9. The greeting stays as one short line. The sentence below it goes, because it talks about tapping cards.
10. On phones and narrow windows, a + button sits beside the menu, in the same row, on every page. It never covers the page. "Add entry" leaves Home's top card, except when there are no entries.
11. Long names go on to a second line instead of being cut, on Home, in History and in the chart list. A minus sign stays with its amount.
12. **Light and dark:** one button with an icon and words, "Dark mode" or "Light mode", always in the header: on phones, in the installed app and on computers. The choice is remembered, as before.

## Architecture
| Part | Job |
| --- | --- |
| `src/domain/upcoming.ts` (new) | Finds the next dates. Gets today's date from outside, so it can be tested. |
| `src/components/HomeView.tsx` (new) | The new Home. Takes over that part of `src/App.tsx`. |
| `src/App.tsx` | Passes the data in, and shows the + button |
| `src/index.css` | New layout. The styles of the old cards go. |

No new packages. Nothing saved changes, and nothing is written when Home opens.

## How we test it
| Test point | What it catches | What it misses |
| --- | --- | --- |
| `upcoming.ts` on every day of two years, one of them a leap year | Wrong or passed dates | |
| Home on the screen: sample data, no entries, no bills, overspent, over a limit, another month | Missing blocks, false sentences | Looks |
| "Add entry" on every page, in both layouts | A lost button | Styles |
| Real browser at 360, 390, 800 and 1280 pixels, light and dark, keyboard | Hidden or covered controls | Real phones |
| Real phone, installed over the live version | Everything together | Other phones |

## Decisions
| Decision | Why | What would change our mind |
| --- | --- | --- |
| Remove all five cards | The menu is always visible | People cannot find Helper or "Save a copy" |
| Three bills and three entries | Fits a phone. No guideline was found. | Family members ask for more |
| Say nothing about missed bills | A wrong "unpaid" is worse than none | Bills and entries get linked one day |
| Keep all six menu items | Removing a page is a bigger change | The family test |

## Risks and unknowns
- **Riskiest:** we did not know that this feels simpler. The user tried it and kept it. A family member still has to try it.
- Home no longer mentions "Save a copy" or explains the Helper. The guided tour still does both.
- A passed bill leaves Home the next day. It stays in the Calendar.

## Out of scope
The other pages (except long names), choosing your own blocks, reminders, marking bills as paid, the colours and the logo.

## Sprint plan
| Task | Result | Blocked by |
| --- | --- | --- |
| 20 | Home shows the bill that is really next | none |
| 21 | + button everywhere | none |
| 22 | The new Home | 20, 21 |
| 23 | Long names are readable | 22 |
| 25 | Light and dark button on phones (asked by the user on 2026-12-25) | none |
| 24 | Whole check, tour, pictures and release text | 20 to 23, 25 |

# Part 4: Accounts, a cleaner menu and an opening animation (planned 2026-12-25)

Status: approved by the user on 2026-12-25, including moving money and opening Accounts from Home. The user added rules 20 to 22. Parts 1 to 3 are the plans for 1.0.1 to 1.0.3.

## Problem and goal
- The phone menu holds six pages plus the + button, with labels of 9.5 pixels. The user wants Calendar as an icon at the top right.
- Pondo does not know where money is held. "What you have" is only money in minus money out. The five account names are fixed, and none has a balance.
- Pondo opens with plain text or an empty screen.

| Goal | Measure |
| --- | --- |
| A roomier menu | Five items on phones. Calendar is one tap away on every page. |
| Accounts show real balances | The accounts, plus "Not in an account", always add up to "What you have" |
| Nothing changes by itself | After the update, "What you have" is the same until someone enters an account amount |
| Opening feels alive but not slow | The animation takes at most 1.2 seconds, and a tap skips it |

## Rules: Calendar and menu
1. Wherever the bottom menu shows, it has Home, Charts, Buckets, History and Helper. Calendar is an icon at the right, in the same row as Guided tour and the light and dark switch, named "Calendar" for screen readers, and marked when it is open.
2. The side menu on wide windows has room, so it keeps Calendar and gains Accounts.
3. The light and dark button becomes a switch with a sun and a moon, without words, on phones and computers. Screen readers hear "Dark mode, on" or "off". This replaces the words in Part 3, rule 12. (Asked by the user.)
    **The month button leaves the header** on phones and computers, as the user asked. It was the only way to change the month, so Calendar, Charts and Buckets each show the month with an arrow on both sides, and "Back to this month" when it is another one. The three pages share the chosen month. Home and the Helper always use this month, which replaces "the month chosen at the top" in Part 3, rules 1 and 7. Pondo always opens on this month.

## Rules: Accounts
4. **Where it is:** the Total card on Home has an "All accounts" button that opens the page. It does not take the free place in the menu, which would make six again.
5. **Choices:** GCash, Maya, MariBank, BPI, BDO, Metrobank, Cash on hand, or a name typed by the person. Each can be added once, ignoring capitals. "Cash on hand" is only the label: the stored name stays `Cash`, so old entries still match.
6. **The amount** is what is in the account now. Zero is allowed. Below zero is refused.
7. **Balance** = the amount entered, plus and minus what happened after it was entered. That means entries with a later date, or with the same date but added later. Older entries added afterwards, such as an imported statement, do not change it, because the amount already included them.
8. **Correcting:** "Update amount" enters a new amount. It creates no entry, so Money in and Money out do not change.
9. **Not in an account:** entries whose account was not added count here, as they do today. The row is hidden when there are none.
10. **Move money** between two accounts, such as BDO to GCash or a cash withdrawal, changes both balances but not Money in, Money out or any bucket. A fee is a normal entry. A move can be removed, with Undo.
11. **Removing an account** asks first and says how "What you have" will change. Its entries stay in History. An account with moves cannot be removed until those moves are removed.
12. **Start fresh** also removes accounts and moves, and its question says so. **Try sample data** replaces them. Both can be undone.
13. **Lists of accounts** in the entry form, bills and the History filter show added accounts, then names already used, then the other choices. The Helper also understands MariBank and Metrobank.
14. Pondo does not connect to any bank or to GCash. The page says so in one sentence, and never asks for account numbers.
15. **Changed on 2026-12-25:** a tile with the first letter replaces the logo, because no permission to use the logos was found. The rest stays. Before: Each account shows the real logo of its bank or wallet, on its card and in the list. Its card is Pondo's normal card with only a light tint of the brand color; text and buttons keep Pondo's colors. Total is tinted green, Cash gold, and other names gray. Full brand colors were tried, and the user found them too strong. The name is always written too. Logos are not redrawn or recolored, and they are stored in the app so they work offline. They only show where the money is: Pondo is not connected to these companies. (Changed by the user after the second trial.)

## Rules: choosing what "What you have" shows (added by the user)
20. "What you have" is a row of cards to swipe: Total first, then one card for each added account. The cards go around in a loop, so swiping either way from Total shows an account. The card in view is centered on the screen, also when a computer shows a scroll bar, with an equal edge of its neighbors on both sides, with dots and arrow buttons below for people who do not swipe. Side cards are smaller and paler, and grow smoothly as they reach the center, following the finger. The highlighted dot stays in the middle and the others roll past it. With "reduce motion", cards keep one size. Without accounts there is only the Total card. (Changed by the user after the first trial, which had buttons.)
    On wide windows, cards keep a width of 380 pixels in the middle of the page, and the side cards show almost fully. Clicking a side card brings it to the middle, because a mouse cannot swipe. With only one account, its card and Total sit side by side without a loop.
21. It always opens on Total, so nobody mistakes one account for everything. The title names the card, such as "What you have in GCash".
22. An account card counts only that account in its month line, and names moved money separately from money in and out. It has "Update amount" and "Move money", which starts from that account. Afterwards the same card stays in view. The rest of Home does not change when swiping.

## Rules: opening animation
16. The Pondo capybara alkansya appears on its green background, a coin drops in, it gives a small hop, and the app appears.
17. Records load behind it. If they cannot be opened, that message shows at once.
18. It plays once each time Pondo is opened, not when changing pages. With "reduce motion" on the device, it is skipped.
19. It is made from the present logo with CSS. No new package, video or sound.

## Data
Two optional lists join the saved record, in the same database and under the same keys. Records without them open as before.

| List | Holds |
| --- | --- |
| `accounts` | id, name, amount in centavos, and the day and time it was entered |
| `transfers` | id, date, from, to, amount in centavos, created time |

Every place that copies records must carry both: saving, the fallback copy, Undo, Save a copy and Restore a copy. Restore checks them like every other list. **An older Pondo ignores them,** so restoring a new file there loses the accounts but no entries.

## Architecture
| Part | Job |
| --- | --- |
| `src/domain/accounts.ts` (new) | Balances, the total, name matching and moves. No screen code. |
| `src/domain/ledger.ts` | "What you have" comes from the account total, so Home, Charts and Helper agree |
| `src/storage/db.ts`, `backup.ts`, `ledgerActions.ts` | Carry and check the new lists |
| `src/components/AccountsView.tsx` (new) | The page and its forms |
| `src/components/OpeningAnimation.tsx` (new) | The animation |
| `src/App.tsx`, `HomeView.tsx`, `index.css` | Connect them, the Calendar icon and the five-item menu |

## How we test it
| Test point | What it catches | What it misses |
| --- | --- | --- |
| `accounts.ts`, with mixed entries, moves and dates | Wrong balances, a total that does not match | |
| Records from 1.0.3 | A total that changes by itself | |
| Save, close, open, Undo, copy and restore | Accounts lost on the way | Real disk faults |
| Screens, with Testing Library | Missing questions, Calendar not reachable | Looks |
| Real browser at 360, 390, 800 and 1280 pixels, light, dark and reduced motion | Crowded header, cut amounts | Real phones |
| Real phone, installed over 1.0.3 | Records kept, and how opening looks | Other phones |

## Decisions
| Decision | Why | What would change our mind |
| --- | --- | --- |
| Ask for the amount now, not a starting amount | People can read it in the GCash or bank app | None |
| Include moving money | Without it, a cash withdrawal makes balances wrong or counts as spending | The user wants a smaller first version |
| Accounts opens from Home | Keeps the menu at five | People cannot find it in the trial |

## Risks and unknowns
- **Riskiest:** "What you have" gets a new meaning once an amount is entered. The page shows the old and new total before saving.
- An entry added on the same day, for something the entered amount already included, counts twice. "Update amount" corrects it.
- Android shows its own opening screen before ours. We have not checked how the two look together. The phone test must.
- **Logos belong to their companies.** Sources: Wikimedia Commons for GCash, Maya, BPI and BDO, and the official websites for Metrobank and MariBank. Before release, check each company's brand rules, because `main` publishes to everyone.
- SpriteCook is not signed in, and is not needed for this animation.

## Out of scope
Connecting to banks, credit cards and loans, interest, several accounts at one bank unless given their own names, and other changes to Calendar.

## Sprint plan
| Task | Result | Blocked by |
| --- | --- | --- |
| 26 | Clickable trial of the header, menu, Accounts and animation, then the user's choice | none |
| 27 | Balances and moves, without screens | 26 |
| 28 | Saving, Undo, copy and restore carry them | 27 |
| 29 | Accounts page, Home row and account lists | 28 |
| 30 | Calendar icon and five-item menu | 26 |
| 31 | Opening animation | 26 |
| 32 | Whole check, tour, pictures and release text. Suggested version: 1.1.0. | 27 to 31 |

# Part 5: Hands-on tour, download page guide and log, and currency (planned 2026-12-25)

Status: approved by the user on 2026-12-25, including asking Frankfurter for the rate. Version: 1.2.0. The user already chose: amounts are converted by the rate, 12 currencies, a spotlight tour where people tap the real buttons, and a page guide for installing and first steps.

## Problem and goal
- The tour is four cards of text. It does not show where anything is.
- The download page does not teach how to use Pondo, and "See what's new" leaves for GitHub, which shows only the latest update.
- Pondo has only pesos. This replaces "pesos only" from Part 1. Version 1.0 changed only the sign, which gave wrong amounts, so this time amounts are really converted.

| Goal | Measure |
| --- | --- |
| People find the main buttons | The tour points at the real button for every main page, and people tap it themselves |
| The page always tells what changed | The tests fail if the version being released has no entry in the log |
| Amounts stay right after a change | Every amount equals the old one times the rate, rounded once. Changing back gives the exact old amounts. |
| Nothing changes by itself | People who stay on pesos see the same amounts, and their records are not rewritten |

## Rules: tour
1. The screen dims except for one real button or area. A short note beside it says what it is and what it is for. Where there is a button, the person taps it to go on. Where there is only something to read, the note has "Next".
2. The steps:

| Step | Points at | Says |
| --- | --- | --- |
| 1 | "What you have" on Home | All your money, and how to turn the cards |
| 2 | Add account | Where you put GCash, bank and cash |
| 3 | + or Add entry | Opens the form: Money in, Money out, amount, bucket and account |
| 4 | Calendar | Bills and paydays, and "Add to history" |
| 5 | Charts | Where the money went |
| 6 | Buckets | A limit for food, bills or fare, and what is left |
| 7 | History | All entries, statement import, and Save a copy |
| End | No button | Done, and where to find the tour again |

3. The tour never saves anything. Forms it opens are closed again, and "Save" cannot be tapped.
4. "Skip", "Back" and the Escape key work at every step. It ends on Home, as now.
5. It points at the button that is visible on that screen size. If a button cannot be found, the note shows in the middle with "Next", so nobody gets stuck.
6. It works with a keyboard and a screen reader, and does not slide when the device is set to reduce motion.
7. It opens by itself only for new people, as now. Others can use "Guided tour". Helper is not in it while it is closed.

## Rules: download page
8. **How to use Pondo** is a new section with two parts. *Install it* has numbered steps for Android, Windows and iPhone, including the warnings people will see. *First steps* shows how to add an account, an entry and a bill, set a limit, and save a copy, with new pictures of the real app using sample records.
9. **What's new** shows the latest version, its date and what it adds, in plain words. Below it, **Earlier updates** lists 1.1.1, 1.1.0, 1.0.3, 1.0.2, 1.0.1 and 1.0, each opening with a tap. "See what's new" goes there instead of GitHub.
10. Every release needs an entry. A test compares the version in `package.json` with the newest entry on the page, the version written on it, and the release name and notes in `release-apps.yml`.
11. "Read this before you update" points to the 1.0.1 notes. Today it opens the latest release, which no longer has that warning in full.
12. The page keeps its look, and works on phones and without JavaScript.

## Rules: currency
13. The whole app uses one currency. Choices: PHP, USD, EUR, JPY, GBP, SGD, HKD, AUD, CAD, AED, SAR and KRW. Yen and won have no decimals.
14. **Currency** is a button at the top, beside Calendar, showing the sign in use. It was in History in 1.2.0; the user moved it on 2026-12-25 because it was too hidden.
15. **The rate:** when a currency is picked, Pondo gets today's rate and shows it with its date, such as "1 USD = 64.157 PHP". The person can change it, for example to the rate their remittance center gave. Without internet, they type it.
16. **Before anything changes,** Pondo shows "What you have" before and after, says that every amount will be converted, and asks. Undo works as for Restore a copy.
17. **What is converted:** entries, bucket limits, bills and paydays, account amounts and moved money. All of them use the same one rate, also old entries. Otherwise the totals would not match the accounts.
18. **Changing back** to the currency an amount was typed in brings back exactly that amount, not a second conversion. Each converted amount remembers its original until the person edits it. Amounts added in between are converted by the rate.
19. Each amount is rounded on its own, so a total can differ by a few cents from the old total times the rate. Very small amounts can become zero in dollars.
20. The sign shows which dollar it is: $ for US, S$, HK$, A$ and C$. Dirham and riyal show as AED and SAR.
21. **Statement import reads pesos only,** as now. In another currency it says so and imports nothing, so pesos are never read as dollars.
22. **Try sample data** goes back to pesos, and its question says so. **Start fresh** keeps the currency.
23. **Privacy:** Pondo asks for a rate only when someone changes the currency. It sends the two currency codes, never amounts, names or entries. The app says so in the form. The download page also names the typeface from Google, which Pondo already used.

## Data
| What | Change |
| --- | --- |
| Pesos | Stored as today, `schemaVersion` 1 |
| Another currency | `schemaVersion` 2 and the currency code. An older Pondo refuses such records or copies instead of showing dollars as pesos. |
| `original` on a converted amount | The typed amount, its currency, and what it was converted to. If the amount is no longer that, it was edited, and the original is ignored. |

Version 1 records that name another currency come from 1.0 and still follow the old peso rules. So version 2 is also how Pondo tells old labels from real conversions. Saving, the fallback copy, Undo, Save a copy and Restore a copy must all carry both.

## Architecture
| Part | Job |
| --- | --- |
| `src/domain/money.ts`, `types.ts` | The 12 currencies. Showing an amount must name its currency, so the type check finds every place that still assumes pesos. |
| `src/domain/convert.ts` (new) | Converts all records with whole-number arithmetic, and restores originals. No screen code. |
| `src/domain/rates.ts` (new) | Asks Frankfurter, checks the answer, gives up after a few seconds |
| `src/storage/db.ts`, `backup.ts`, `pesos.ts` | Read and check version 2 |
| `src/components/CurrencyForm.tsx` (new) | Choice, rate and the before and after |
| `src/components/TutorialOverlay.tsx` | Rebuilt as the spotlight, with the steps as a list |
| `landing/index.html`, `landing/shots/` | Guide, log and new pictures. No new tool or package. |

## How we test it
| Test point | What it catches | What it misses |
| --- | --- | --- |
| Conversion for all 12 currencies, there and back | Wrong decimals, drift, lost lists | |
| Records and copies from 1.0 and 1.1.1 | Old records changed or misread | |
| Rate service slow, offline or giving nonsense | A wrong or endless rate | A rate that is wrong but believable, which is why it is shown first |
| Every tour step on phone and computer | A step pointing at nothing, something saved | Whether people understand it |
| Log against version | A release without an entry | Whether the text is good |
| Real browser at 320 to 1280 pixels, light, dark and reduced motion | Notes covering the button, long amounts such as won | Real phones |
| Real phone, installed over 1.1.1 | Records kept, rate works in the Android app | Other phones |

## Decisions
| Decision | Why | What would change our mind |
| --- | --- | --- |
| Get the rate online, but let people change it | Nobody knows the rate by heart, and Pondo must still work offline | The user wants no internet use at all |
| Frankfurter | No key, all 12 currencies, usable from a browser (Chapter 2, Part 4) | It closes or changes its terms |
| Today's rate for old entries too | Totals, charts and accounts keep matching | People want the rate of each day |
| Write the log by hand, checked by a test | The page has no build step, and release notes are too long to copy | The log gets long |

## Risks and unknowns
- **Riskiest:** currency touches every amount and every saved copy. It gets its own review before the release.
- The tour depends on where buttons are. The tests for each step catch a button that moves.
- A copy saved in another currency cannot be opened in 1.1.1 or older. Other devices must be updated first, and the notes say so.

## Out of scope
A currency for each account, rates that update by themselves, importing statements in other currencies, showing two currencies side by side, translating Pondo, and opening Helper.

## Sprint plan
| Task | Result | Blocked by |
| --- | --- | --- |
| 33 | Download page: guide, log and the check for every release | none |
| 34 | Spotlight tour | none |
| 35 | Conversion and the 12 currencies, without screens | none |
| 36 | Saving, Undo, copy and restore carry them | 35 |
| 37 | Currency screen, rate, and every amount and text in the app | 36 |
| 38 | Pictures, release text, independent review and phone test | 33 to 37 |
