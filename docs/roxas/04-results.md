# Chapter 4: Results

## Prototypes
### Does the new Home feel simpler?
Date: 2026-12-25. Branch `proto/simpler-home`, made-up records, nothing saved. Never merge it.

- **Tried:** today's Home beside three versions: A, three blocks (the plan); B, one number; C, one list with "Today" in the middle.
- **Verdict by the user: keep A.** Whether a family member tried it was not said.
- **The user also asked for** a visible button to switch between light and dark. The phone view had none: its only button was in a bar that installed apps and phones do not show.
- **Seen in the pictures:** the round + covered amounts, pale yellow amounts were hard to read, and a minus sign could split from its amount. The plan was changed for these.

## Sprint 1: a safe app
Date: 2026-12-24. Tasks 01 to 06, on the branch `fix/safe-records`.

### Delivered
| Fault | Result |
| --- | --- |
| 1. Start Fresh, Sample Data and deleting acted at once | They ask first and can be undone, even after closing the app. One deleted entry has a 10-second Undo. |
| 2. Restore replaced everything | The whole file is checked first, then Pondo asks. Undo brings the old records back. |
| 3. Sample data could replace real data | Records that cannot be read lead to a Retry screen, and nothing is saved over them |
| 4. The fallback copy could be ignored | The newest copy opens. If Pondo cannot tell which is newest, it asks and keeps both. |
| 5. Yen limits shrank | The edit box shows the right number in all four currencies |
| 6. Changing currency only changed the label | Locked once there are real entries. Otherwise limits keep the same number. |
| 7. CSV import picked wrong columns | Unclear files import nothing and say why |

### Evidence
| Check | Command | Result |
| --- | --- | --- |
| Automated tests | `npm test` | 224 of 224 pass, up from 15 |
| Type check and build | `npm run build` | No errors |
| Data from the real v1.0 | v1.0 built from commit 93bac13, one entry added by hand, then opened in the new version in Chrome | Stored record identical, entry shown |
| Start Fresh, then Undo after a reload | Chrome, same data | Entries and bills restored exactly |
| Delete and Undo, unclear CSV, yen limits, damaged records | Chrome, desktop and phone sizes | All as designed, no page errors |

New tests were written first and failed before each fix.

### Found and fixed during review
- One damaged copy could lock people out for good. They can now use the other copy, or restore a file. The damaged one is kept.
- With two quick big actions, the older Undo copy could win.
- The currency note pushed the phone page down the screen, and two messages overlapped. Only the browser check showed these.

### Changes from the plan
- CSV rows with dates that do not exist, such as month 25, count as unreadable.
- Restore accepts odd values that v1.0 itself could save, so old backups are not refused.
- Two similar description or account columns do not stop an import. **Corrected after evaluation:** descriptions also decide what counts as a duplicate, so this can matter. See Chapter 5, findings 2 and 3.
- The phone header wraps, so the currency menu is no longer cut off.

### Not proven yet
- The installed Android app, screen readers, and browsers other than Chrome.
- Real CSV files from GCash, Maya, BPI, or BDO.
- Files with a separate DR/CR column and no minus signs are refused. **Corrected after evaluation:** a single minus sign gets past this rule. See Chapter 5, finding 4b.
- A browser with no working storage at all cannot open Pondo, because nothing could be saved.
- People using v1.0 in a browser will not get these fixes until task 09 updates the offline cache.

## Sprint 1b: fixes after the review
Date: 2026-12-24. Tasks 10 to 12. Other currencies were removed by the user's decision.

### Delivered
| Finding | Result |
| --- | --- |
| 1. The currency lock trapped old ledgers | No menu and no lock. Old peso amounts show correctly. Entries typed in another currency keep their number, with one message. |
| 2. Lost descriptions and entries | Descriptions are kept wherever the column is, and both purchases import |
| 3. Doubled imports | Files imported in v1.0 are recognised |
| 4. Wrong amounts from some files | Account numbers, debit/credit words, other currencies and "12,50" are refused or skipped with a reason |
| 5. Blank page | Records the screen cannot show lead to the Retry screen |
| 6. Old records coming back | An older numbered fallback is removed after a good save |

> **Corrected after evaluation:** the results for findings 2, 3 and 4 are only partly true. Descriptions can still be lost when another unknown column comes first, files imported on yen are not recognised, and some words for money in and out still get through. See Chapter 5, Sprint 1b.

### Evidence
| Check | Command | Result |
| --- | --- | --- |
| Automated tests | `npm test` | 337 of 337 pass |
| Type check and build | `npm run build` | No errors |
| Comparison with v1.0 | 16 CSV files run through the real v1.0 code, kept in `tests/fixtures` | Same descriptions, accounts and duplicate marks |
| A real v1.0 ledger left on yen, with one yen entry | Made in v1.0 and opened in the new version in Chrome | ₱100.50 and ₱5,000.00 shown, converted once, message shown once |
| Undo, "Remarks" import, DR/CR file, "12,50", damaged amount | Chrome, desktop and phone sizes | All as designed, no page errors |

### Still open
- Bucket limits typed while v1.0 was set to yen may be 100 times too small. Pondo cannot tell, so it asks the person to check.
- The points under "Not proven yet" in Sprint 1 still apply.

### Second round: task 13
Date: 2026-12-24. All seven findings of the second review.

| Check | Command | Result |
| --- | --- | --- |
| New tests, before the fixes | `npx vitest run tests/review2.test.ts` | 25 of 33 failed, showing every finding |
| All tests, after | `npm test` | 370 of 370 pass |
| Type check and build | `npm run build` | No errors |
| Real v1.0 ledger left on yen, two equal purchases beside a "Branch" column, "Cash Out/Cash In" file | Chrome | All as designed, no page errors |

Limits of these fixes:
- A bill that was deleted or changed after it was logged on yen no longer matches, so its entry is still multiplied by 100. The message asks people to check.
- If v1.0 is used after the very first save of the new version went to the fallback, Pondo cannot tell that the main copy changed.
- A file pasted twice into one import box is imported twice. The preview shows it.

### Third round: task 14
Date: 2026-12-24. Findings 1 to 4 of the task 13 review.

| Check | Command | Result |
| --- | --- | --- |
| New tests, before the fixes | `npx vitest run tests/csvConfirm.test.tsx` | 19 of 20 failed. The other one covers behaviour that did not change. |
| All tests, after | `npm test` | 384 of 384 pass, including the fixes from the task 14 review |
| Type check and build | `npm run build` | No errors |
| File with and without minus signs, Swap, Yes | Chrome, 1280x800 and 390x700 | As designed, no page errors |

The Chrome check also showed the import window cut off at the top on a short phone. It now scrolls.

Limits:
- A file that has both directions but no minus signs cannot be fixed with Swap. The window says to press Cancel and add the signs.
- The person has to read the rows. A wrong Yes imports them the wrong way around.
- Finding 5, bills created while on yen, stays a known limit. The user confirmed that nobody used yen.

## Sprint 2, started early: browser updates (part of task 09)
Date: 2026-12-24. Done before tasks 07 and 08, with the user's approval, because no test phone was available.

Online, Pondo now opens the newest page. The saved copy is used offline, when the server fails, or after 4 seconds without an answer. A page is saved only together with its code.

| Check | Command | Result |
| --- | --- | --- |
| New tests against the v1.0 cache | `npx vitest run tests/serviceWorker.test.ts` | 6 of 9 failed |
| All tests, after | `npm test` | 393 of 393 pass |
| Type check and build | `npm run build` | No errors |
| Real v1.0 build, then this version, offline, a later release, and a network that never answers | Chrome | All as designed, and v1.0's sample records unchanged |

**Found on the Cloudflare test website, and fixed the same day:** from the second visit on, `/app` said "Not found". Cloudflare gives the page at `/app` only to the browser itself, not to the offline code. The offline code now always asks for `/`. The local test server had been too forgiving; it is now as strict. 395 of 395 tests pass.

**Limit:** the first visit after the release still shows v1.0, because v1.0's own cache answers it. The next visit shows the new version. Later releases show at once.

## Sprint 2, started early: signed Android builds (part of task 08)
Date: 2026-12-24.

- `scripts/create-android-key.sh` lets the user create the key with Git Bash alone. `docs/android-signing-key.md` explains it.
- The release build stops before anything else if the key is missing, does not open, or is not the permanent one. It checks the certificate in the finished APK too.
- The version code rises with every run. Only `main` can publish.

| Check | Command | Result |
| --- | --- | --- |
| Scripts, with a throwaway key and stand-ins for the Android tools | `bash scripts/android-release.test.sh` | 15 of 15 pass. Also runs in CI. |
| The key opens in Java, which Android's signer uses | Java 8 `keytool` | Same fingerprint |
| Version step on a new Capacitor 9.2.1 project | `android-release.sh set-version` | Only the two version lines changed |

**Proven later the same day:** GitHub run 4 stopped without the key, and runs 5 and 6 built and signed the app on the branch and published nothing. **Not proven yet:** an update on a real phone. The APK is now a release build, which removes unused code, so the phone test must cover the whole app. Capacitor versions are still not fixed; that is task 07.

## Tests of 1.0.1 by people
Date: 2026-12-24. Files from GitHub run 6, commit d1a7e0e. Reported by the user.

| Where | Who | Result |
| --- | --- | --- |
| Test website: entries stay, Save a Copy, Start Fresh, Restore a Copy | The user | Passed |
| Windows app: the same checks | The user | Passed |
| Android app on a real phone: the test list the user sent | The user's brother | Reported as passed, but the phone still had v1.0, so this did not count |

**Not tested:** installing a second signed Android build over this one, and restoring a copy made in v1.0 on a phone. The phone model and Android version were not noted.

## Sprint 2, after the evaluation: saving on Android (task 07)
Date: 2026-12-24.

- In the Android app, Save a Copy writes to Documents, checks the size of the file, and shows its name. If anything fails, it says that nothing was saved.
- Restore and CSV import can pick any file there, because Android greys out types it does not know. The contents are still checked.
- The app no longer uses the offline cache, and removes an old one.
- Android 8 to 10 ask for permission to save. Newer phones need none. Chapter 3 planned only an error for the older ones.
- The release now waits for the tests.

| Check | Command | Result |
| --- | --- | --- |
| All tests | `npm test` | 405 of 405 pass, 10 of them new |
| Release scripts | `bash scripts/android-release.test.sh` | 17 of 17 pass |
| Type check, website build and Android web build | `npm run build`, `vite build --base=./` | No errors |
| The Android web build with Capacitor's real bridge and a pretend phone | Chrome, 390x844 | Saves, reports a refusal, no page errors |
| Upgrade from v1.0 | Chrome | As before |

**Caught by an older test:** adding Capacitor made the website believe it was the installed app, which hid the download page. Fixed.

**Caught by the pretend phone:** for a moment while Pondo opened, its buttons worked before the records were there. A copy saved then was empty but reported as saved. v1.0 has this fault too. Pondo now shows nothing to tap until the records are open.

### Phone test of task 07
Date: 2026-12-24. The brother's phone, Android 16, with the APK from GitHub run 7, after uninstalling v1.0. Screenshots were seen for saving and for the file.

| Check | Result |
| --- | --- |
| Installing over v1.0 | Refused, as expected: v1.0 has another key |
| Entries stay after closing the app | Passed |
| Save a Copy, and the file in Internal storage > Documents | Passed |
| Start Fresh, then Restore a Copy from that file | Passed, but the file was hard to find |

The phone's file picker opens on "Recent", and its "Documents" page did not show the file. A list of saved copies inside Pondo was offered. The user decided against it for 1.0.1.

**Not proven yet:** installing a newer build over this one, and restoring a file after an uninstall.

## New logo and download page
Date: 2026-12-24. Asked for by the user before the release.

- The logo is a flat capybara coin bank, used on the website, Android, Windows and in the app. The user chose it from three drafts.
- `landing/index.html` is new. Its movement can be paused, and is off for people who ask for less motion.
- `/download` in the web version now opens that page. The old page and its 3D library are gone.

| Check | Command | Result |
| --- | --- | --- |
| All tests | `npm test` | 407 of 407 pass |
| Release scripts | `bash scripts/android-release.test.sh` | 19 of 19 pass |
| The page at 360, 390, 768 and 1280 pixels, taps, pause and reduced motion | Chrome | 14 of 14 pass |

**Not proven yet:** the new icon on a real phone.

**Found by the test step on GitHub (run 8):** the entry form moved the cursor to Amount 60 milliseconds after opening. Someone already typing the name could lose the entry. v1.0 has this too. The cursor now starts at Amount and is never moved later. With the 2 new tests, 409 of 409 pass.

## Last tests before the release
Date: 2026-12-24. GitHub run 9, commit 38926f1. Reported by the user.

| Check | Result |
| --- | --- |
| Android: installed over the app from run 7 without uninstalling, entries kept | Passed |
| Windows: entries kept, a new entry, Save a Copy | Passed |
| New icon inside the Windows file | Read from the file: correct. Windows Explorer showed a remembered old picture. |

**Not tested:** restoring a file after uninstalling the app.

## Release of 1.0.1
Date: 2026-12-24, commit a980750, GitHub run 10. Checked from the public links: the website, `/app` on repeat visits, the download page, the version of both apps, and the permanent key on the Android app. All passed.

## Sprint 3: Plain wording (tasks 15 to 19)
Date: 2026-12-24, branch `fix/plain-wording`. Task 15 is commit 1c3d821, pushed. Tasks 16 to 19 are commit 5945b44. Accepted by the user on 2026-12-24.

| Check | Command | Result |
| --- | --- | --- |
| All tests | `npm test` | 452 of 452 pass (409 before, 43 new). Task 15 alone: 421 of 421 |
| Type check and build | `npx tsc --noEmit`, `npx vite build` | Pass |
| 44 screens at 390 and 1280 pixels, light and dark | Headless Chrome, script not kept in the project | No buttons, labels or messages cut off |
| 1,376 stops with the Tab key | Same script | An outline at each stop. The button inside date boxes was checked by eye. |

`tests/wording.test.tsx` opens every page and the main forms on both layouts. It fails on most old words, a raw date, stray capitals inside a sentence, or a control without a name. Corrected after the review: it misses some words and does not open every message. See Chapter 5, Sprint 3, finding 4.

**Added by the user:** History search finds the date as shown, such as "Dec 24" or "December 2026", and still finds 2026-12-24.

**Asked for by the user after trying it:** the helper answers "How long would my money last?", and questions count "2 entries, plus 2 bills or paydays".

**Found while checking, and fixed**
- In dark mode the calendar button in date boxes was black on black.
- Longer dates wrapped in the CSV preview on a phone.
- "Choose CSV file" could not be reached with the keyboard.
- The helper showed a bucket's internal id instead of its name.
- Close, delete and remove buttons were read out as "×".

**Changed from the plan:** the general outline rule already existed in `tokens.css`. Three lines were blocking it, so they were removed instead of adding a new rule.

**Still open:** long names in History and in the chart list are cut short, as before. That is layout, for the next plan. Not tried on a real phone.

## Fixes after the Sprint 3 review
Date: 2026-12-24, branch `fix/plain-wording`. All 9 findings, as the user asked. 484 of 484 tests pass, 32 of them new, with the type check and build. The 44 screens in Chrome show no problems.

| # | Fix |
| --- | --- |
| 1 | Both download page pictures were retaken |
| 2 | A month of needs is this month's needs or the Needs limits, whichever is larger (the user's choice). Sample data went from 4.6 to 1.9 months. With nothing left, it says so. |
| 3 | The message that a copy was saved no longer hides a warning. Both show. |
| 4 | `tests/wording.test.tsx` now opens the storage screens, questions, notices, form errors, refused files, the in/out question, local AI and the download page text. It also checks for "Log", "Saved", words in capitals and empty labels. It cannot read pictures. |
| 5 | The helper understands more ways to ask how long money lasts, and "last time" no longer confuses it |
| 6 | History search also finds "December 24" and "Dec 2026" |
| 7 | Spending from a deleted bucket shows as "No bucket", and the sentences for empty and overspent months are correct |
| 8 | Written down here: helper entries without a note are named "Money in" or "Money out" |
| 9 | The release notes and the offline zip text are correct |

**Noticed, not changed:** on the screen for damaged records, the message about a wrong file stays on History after opening the other copy. It is harmless and older than this sprint.

## Fixes after the second review
Date: 2026-12-24, branch `fix/plain-wording`. All 6 findings, as the user asked. 511 of 511 tests pass, 27 of them new, with the type check and build. The 44 screens in Chrome show no problems.

| # | Fix |
| --- | --- |
| 1 | History search compares month, day and year. "Dec 20" finds only December 20. "Dec 2" finds December 2, and 20 to 29 while typing. Tested with an entry on each day of two years. |
| 2 | The helper takes "last" as "how long" only when money, savings or the person lasts. Tested with 21 everyday questions. |
| 3 | Without entries, the chart and the helper ask for an entry instead of saying that nothing is left |
| 4 | The helper says "less than 1 month" instead of "about 0.0 months" |
| 5 | The release notes speak only of the boxes in the forms |
| 6 | On very small phones, messages are shorter and the form stays below them. Close and Save could be tapped at 360x640, 390x667 and 390x844 in Chrome. |

## Phone test of 1.0.2
Date: 2026-12-25. The user reported that the test passed on a phone and that the entries were kept. The APK came from the GitHub run on `854db50`. The phone model and Android version were not noted. The user then gave the final OK for `main`.

Before the merge, 511 of 511 tests pass, with the type check, build and release script tests. The last fixes had no independent review.

## Sprint 4: a simpler Home
Date: 2026-12-25. Tasks 20 to 25, on the branch `feat/simpler-home`. Accepted by the user on 2026-12-25 after a phone test with version 1.0.3. The review is in Chapter 5.

### Delivered
| Task | Result |
| --- | --- |
| 20 | Home shows the next three bills and paydays from today, and skips those already added to history |
| 21 | + sits beside the menu, in the same row, on every page |
| 22 | Home has three blocks. The five cards and their styles are gone. |
| 23 | Long names use more lines. Large amounts and buttons go below the name when there is no room. |
| 25 | "Dark mode" or "Light mode" in the header of every page, also in the installed phone app |
| 24 | Checks, tour text, both download page pictures and a draft of the release notes. The user chose version 1.0.3. The phone test passed. Whether a family member tried it was not said. |

### Evidence
| Check | Result |
| --- | --- |
| Tests | 545 of 545 pass, 34 of them new. 26 of the 27 new Home, + and light/dark tests failed before the work; the date tests failed because the code did not exist. |
| Type check and build | No errors |
| Coming up | Six due days on each day of two years, one a leap year |
| Chrome, 108 screens: six pages at nine sizes from 360 to 1280 pixels, with sample data in light, and very long names and large amounts in dark | No sideways scrolling, nothing under the menu, no cut names, one light/dark button, choice kept after reloading |
| Chrome, 44 screens and forms, 1,404 keyboard stops | No problems |
| Home at 390x844 with sample data | What you have and Coming up are fully visible. At 360x640, Coming up needs scrolling. |

### Found on the way
- In Calendar, "Add to history" left almost no room for a bill's name on phones. 1.0.2 has this too. Fixed.
- The phone header's buttons were 25 pixels high. They are now 36.
- If Pondo stays open overnight, Home reads the date again when someone comes back.

### Changed from the plan
- The user added task 25. The main session built all tasks itself, because they share the same files.

**Not tested:** a family member using it without help. The phone model was not noted.

## Fixes after the Sprint 4 review
Date: 2026-12-25, branch `feat/simpler-home`. All 5 findings, as the user asked. 567 of 567 tests pass, 22 of them new, with the type check, build and release script tests. Chrome shows no problems on 108 screens, nor on 44 screens with 1,404 keyboard stops.

| # | Fix |
| --- | --- |
| 1, 3 | Clearing the month box goes back to this month, so Calendar always has a real day. Home skips old bills without a day, and the helper says "no day set". |
| 2 | + and the N key always start at today. "Add entry" in Calendar still uses the chosen day. |
| 4 | The helper takes "how long will ... last" for anything that can last, such as a salary |
| 5 | A very large balance is shown smaller, on one line |

**Also fixed:** the entry form could save an entry without a date after its date box was cleared. It now asks for one.

**A test that failed once:** the overnight test sent its signal before Home was listening, in 1 of 40 tries. Home itself was right. The test now waits.

**Known and left alone:** an old bill without a day does not appear in Calendar, so it cannot be removed there. Entries that already have no real date stay as they are. In Firefox and Safari on a computer, the month box is a text box. That was only imitated in Chrome.

## Phone check of 1.0.3
Date: 2026-12-25. The user reported that the check of the last fixes passed. The newest APK on GitHub was built from `c9f0cdf`. The user then gave the final OK for `main`. The phone model was not noted, and the last fixes had no independent review.

## Sprint 5: accounts, a cleaner menu and an opening
Date: 2026-12-25. Tasks 26 to 32, on the branch `feat/accounts`. Not yet tested on a phone.

### Delivered
| Task | Result |
| --- | --- |
| 26 | A clickable trial, changed eight times with the user: swipe cards, brand tints, a loop, a Windows layout, one calendar icon, no month button, a sun and moon switch |
| 27 | Balances from an entered amount, and money moved between accounts |
| 28 | Accounts and moves in every copy of the records |
| 29 | The Accounts page, its forms and the cards on Home |
| 30 | Five items in the menu, Calendar in the header, month arrows on three pages |
| 31 | The opening animation, 1.2 seconds |
| 32 | Tour, pictures, download page, release notes and version 1.1.0 |

### Evidence
| Check | Result |
| --- | --- |
| Tests | 626 of 626 pass. 568 passed before the work. |
| Type check, build and release script tests | No errors |
| Chrome on the built app, 153 checks at 320 to 1300 pixels, light and dark | Every card centered with scroll bars showing, no cut amounts, no sideways scrolling, swiping turns one card at a time |
| Home at 390x844 | What you have and the three items of Coming up are visible |

### Found on the way
- The website's offline copy only saves files that the page names, so separate logo files could be missing offline. They are built into the code instead.
- A message about records that do not open could stay behind the opening for a moment. A test showed it under load. Fixed.

### Changed from the plan
- A statement that does not name its account asks for one, once accounts are added.
- Money moved long ago is listed ten at a time, with "Show all".
- The entry form says so when an older entry does not change an account.
- The greeting stays, as one line above the cards.

**Not tested:** a real phone, how Android's own opening screen looks before ours and a laptop touchpad.

## Sprint 6: hands-on tour, download page guide and log, and currency
Date: 2026-12-25. Tasks 33 to 38, on the branch `feat/currency-tour-log`.

### Delivered
| Task | Result |
| --- | --- |
| 33 | Install steps, first steps with pictures, and a log of every version. `tests/releaseLog.test.ts` fails when a release has no entry. |
| 34 | A tour of 14 short steps in 7 parts that points at the real buttons. Nothing is saved. |
| 35 | Conversion for 12 currencies with whole-number arithmetic, and exact old amounts when changing back |
| 36 | Another currency is saved as version 2, which an older Pondo refuses. Pesos are saved as before. |
| 37 | The Currency button in History, today's rate or a typed one, and every amount in the chosen currency |
| 38 | Release notes, README, pictures and version 1.2.0 |

### Evidence
| Check | Result |
| --- | --- |
| Tests | 703 of 703 pass. 631 passed before the work. |
| Type check and web build | No errors |
| Tour in Chrome at 320, 360, 390, 800 and 1280 pixels, by real taps | Every step points at its button, no note leaves the screen |
| Currency in Chrome with a live rate, all pages in won | No peso sign left, no sideways scrolling |
| Download page at 320, 390, 800 and 1280 pixels, and at 390 without JavaScript | No sideways scrolling, no missing pictures |

### Found on the way
- Buckets were cut off on phones 320 pixels wide, already before this work. Fixed.
- Helper knows only pesos. It has to follow the currency before it opens again.

**Phone check:** on 2026-12-25 the user reported that the phone test passed, and gave the final OK for `main`. The phone model, and whether the installed Android app was part of it, were not noted.

The user later reported, on 2026-12-25, that the Android app installed over the old one and works.

**Not reported as tested:** the built Windows app and a screen reader.

## Small fixes
- 2026-12-25: the download page shows the version number, with a link to what is new. A test fails if it differs from the app. The trial `proto/simpler-home` was deleted, as the user asked.
- 2026-12-25: after the first guided tour Pondo stayed on Helper, the last page the tour shows. Closing or skipping the tour now goes to Home. `tests/tourEndsOnHome.test.tsx` covers it.
- 2026-12-25: letter tiles replace the bank and wallet logos. Maya's and Metrobank's published terms do not allow use without consent, GCash's forbid confusing use, and none was found for BPI and MariBank. BDO's page could not be opened. The files are removed from the app but stay in the git history.
- 2026-12-25: the README is rewritten for 1.1.0, with light and dark pictures of every page in `docs/screenshots/`. They use sample data.
- 2026-12-25: Helper is closed and says "Helper is coming soon", as the user asked, because it needs more work. Its code and tests stay, in `LocalHelperView.tsx`. The tour now ends on History. Version 1.1.1.
- 2026-12-25: the currency button moved from History to the top, beside Calendar, as the user asked, because it was too hidden. It shows the sign in use, such as ₱. 704 of 704 tests pass. Checked in Chrome from 320 to 1280 pixels with ₱, HK$ and AED. Prepared as 1.2.1 on the branch `feat/currency-in-header`, with all 25 pictures taken again. The user reported that the phone test of the test website passed, and approved the merge to `main`. The phone model was not noted.
- 2026-12-25: the logo on the Helper page filled the whole card since 1.2.0, because the new tour removed a style the page shared. Fixed in 1.2.1. Found by comparing the new pictures with the old ones.
