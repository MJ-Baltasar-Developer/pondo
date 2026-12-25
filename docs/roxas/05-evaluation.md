# Chapter 5: Evaluation

## Sprint 1
Reviewed: 2396dd7 to 9a83488, on 2026-12-24. An independent evaluator (Opus) that did not build any of it did the review. The main session then ran findings 1 to 4 again in v1.0 and in the new version, and all were confirmed.

### Goals
| Goal | Target | Actual | Met? |
| --- | --- | --- | --- |
| No silent data loss (faults 1-4) | Tests fail before, pass after | Pass. Two rare cases remain (findings 5 and 6). | Mostly |
| Correct amounts (faults 5-7) | Tests fail before, pass after, in four currencies | Limits are correct. Currency and CSV still have gaps (findings 1 to 4). | **No** |
| Nothing else breaks | Old tests, type check, build | All pass, but findings 2 and 3 are new CSV problems | **Partly** |
| Existing data is safe | v1.0 data opens unchanged | Unchanged in storage, but finding 1 shows it wrongly and blocks the way back | **Partly** |
| It feels right | The user accepts it | Accepted on 2026-12-24, before this review | Yes |
| Android updates keep records (fault 8) | Real phone | Sprint 2 | Not yet |

### Findings
| # | Severity | Problem | New in Sprint 1? | Checked by |
| --- | --- | --- | --- | --- |
| 1 | High | In v1.0, changing the currency changed only the label, and changing it back fixed it. If a peso ledger was left on JPY, it now opens locked: ₱100.50 shows as ¥10,050, and the only advice is Start Fresh. | **Yes** | Run again |
| 2 | High | CSV files whose description column has an unknown name, such as "Remarks", lose every description. Two different ₱500 purchases on one day then look the same, and the second is **not imported**. | **Yes** | Run again |
| 3 | Medium | Some files already imported in v1.0 no longer match their old entries, so importing them again can double them. Example: a file with both "Notes" and "Merchant Name". | **Yes** | Run again |
| 4a | Medium | A "Debit Account" column is read as money out, so an account number becomes an amount | No | Run again |
| 4b | Medium | One minus sign anywhere turns a file with a Debit/Credit type column into wrong income | No | Run again |
| 4c | Medium | European numbers are misread: "-12,50" becomes 1,250.00 | No | Run again |
| 4d | Medium | "Amount (USD)" is imported into a peso ledger as pesos | No | Run again |
| 5 | Low | A stored amount such as 10.5 gives a blank page instead of Retry. Nothing is overwritten. No normal way to get such data is known. | No | Read only |
| 6 | Low | After an old failed save, using v1.0 and the new version by turns can bring back older records | **Yes** | Read only |

The review found the core sound: saves and undo copies are written together, outdated tabs are refused, damaged copies are kept, and backups are fully checked.

### Verdict
**Fix.** Keep the work, and fix findings 1 to 4 before anything reaches `main`. Findings 5 and 6 are small enough to fix at the same time.

### Decision
On 2026-12-24 the user chose **pesos only** instead of repairing the currency lock. Tasks 10 to 12 cover that and the other findings. The review of those fixes is below.

### Retro
1. **Compare old and new directly.** Findings 1, 2 and 3 appear only when v1.0 data or v1.0 results meet the new code. A test that runs the same CSV files through both versions would have caught two of them.
2. **Keep the browser check.** It found three layout faults that 224 tests missed, but it lives in a temporary folder. It should become part of the project.
3. **Start a fresh builder for each task.** One builder did five tasks, and its context grew to about 231,000 tokens. Shorter sessions cost less.

## Sprint 1b
Reviewed: bae0478 to 8b167c1, on 2026-12-24, by a second independent evaluator (Opus). The main session ran findings 1 to 4, and the helper text part of 6, again. All were confirmed.

### Are the earlier findings fixed?
| Earlier finding | Status |
| --- | --- |
| 1. Currency lock | Fixed for the reported case. New findings 1 and 4 remain. |
| 2. Lost descriptions and entries | Partly |
| 3. Doubled imports | Fixed for peso files, not for files imported on yen |
| 4a, 4c, 4d. Account numbers, commas, other currencies | Fixed as reported |
| 4b. Debit/credit words | Partly |
| 5. Blank page | Fixed |
| 6. Older records coming back | Reported case fixed, one rare variant remains |

### Findings
| # | Severity | Problem | Who it can affect |
| --- | --- | --- | --- |
| 1 | High | CSV entries imported while v1.0 was set to yen are not recognised after the change to pesos, so importing the file again doubles them. New in Sprint 1b. | People who used yen |
| 2 | High | If another unknown column, such as "Status" or "Branch", comes before "Remarks", it becomes the description. Two purchases of the same amount on one day then look the same, and the second is dropped. v1.0 did this too. | Anyone importing such a file |
| 3 | Medium | Files that mark direction with "Cash Out/Cash In", "Withdrawal/Deposit", "Expense/Income", or a mix with "Reversal" still import spending as income if any row has a minus sign. v1.0 did this too. | Anyone importing such a file |
| 4 | Medium | A bill logged while v1.0 was set to yen was already stored in centavos, and is now multiplied by 100: ₱1,699 becomes ₱169,900. New in Sprint 1b. | People who used yen |
| 5 | Low | If the last save went to the fallback copy and v1.0 is used after it, the v1.0 entry can be hidden | Rare |
| 6 | Low | The helper reads "12 USD" and "£10" as pesos. A CSV column named "Curr" is ignored, and "-1.234" is read as ₱1.23. | Rare |
| 7 | Low | A yen amount too large to convert offers only Retry | Very unlikely, read only |

### Verdict
**Fix** findings 1 to 4 before anything reaches `main`. All seven were then fixed in task 13, which still needs its own review. Normal peso ledgers are safe: they open unchanged and are not rewritten.

### Retro
1. **Fix the cause, not the example.** Findings 2 and 3 came back because the fixes covered the reported words only. Dropping "duplicate" rows inside one file is the real cause of finding 2: a statement can list two equal purchases.
2. **Change data and its fingerprint together.** Findings 1 and 4 come from converting an amount without asking what else depends on it or how it was made.

## Task 13
Reviewed: 8b167c1 to f3266b5, on 2026-12-24, by a third independent evaluator (Opus). The main session ran findings 1 to 5 again.

Existing peso ledgers are safe, and no entries are silently lost or doubled for people using pesos. The CSV import became **too strict**.

| # | Severity | Problem | New in task 13? |
| --- | --- | --- | --- |
| 1 | High | Correctly signed files are refused when a column holds only words such as "Withdrawal" and "Deposit". The message asks for minus signs the file already has. | **Yes** |
| 2 | Medium | An empty "Remarks" column wins over a filled one, so rows become "Imported Entry" | **Yes** |
| 3 | Medium | "Curr Balance" is taken for a currency column, and every row is skipped | **Yes** |
| 4 | Medium | Words outside the list, such as "Payment" or "Transfer Out", still import spending as income if another row has a minus sign. v1.0 did this too. A word list cannot solve it. | No |
| 5 | Medium | A bill **created** while on yen and then logged becomes 100 times too small. The stored data does not show whether a bill was typed in yen or pesos. | **Yes** |
| 6 | Low | Amounts such as -99.995 are skipped, "1 dollar store" is refused by the helper, and yen files with decimals still double | Partly |

### Verdict
**Fix 1 to 3** before the Android sprint. Findings 4 and 5 need a decision from the user, because the data alone cannot settle them.

**Decided on 2026-12-24:** for finding 4, Pondo asks the person to confirm (task 14). Finding 5 is a known limit, because nobody used yen.

## Task 14
Reviewed: the changes after f3266b5, on 2026-12-24, by an independent evaluator (Opus). CSV import only.

| # | Severity | Problem | Now |
| --- | --- | --- | --- |
| 1 | High | One matching entry, such as a refund, opened a correct file swapped | Fixed |
| 2 | Medium | Peso rows were skipped because of an "Original Currency" column | Fixed |
| 3 | Medium | "USD 1" in the currency column was read as pesos | Fixed |
| 4 | Medium | No advice when only some rows were wrong | Fixed |
| 5 | Low | No specific warning when equally many rows match in both directions | Left open, unlikely |
| 6 | Low | An entry without a description was named after its status | Fixed |

### Verdict
The review said to fix first. The fixes have tests, but no second independent review.

## Sprint 2, before the release
Reviewed: f3266b5 to 7308ab4, on 2026-12-24, by an independent evaluator (Opus). The main session checked finding 1 against the code again. No finding was rejected.

### Goals from Chapter 1
| Goal | Result |
| --- | --- |
| No silent data loss | **Partly met.** Tests pass, but there is no code that can save a backup file on Android. |
| Correct amounts | Met for pesos. 17 CSV files run through v1.0 and this version showed no new wrong amounts. |
| Android updates keep records | **Not proven** |
| Nothing else breaks | Met |
| Existing data is safe | Met in Chrome |
| It feels right | Accepted by the user |

### Findings
| # | Severity | Problem | Stops the release? |
| --- | --- | --- | --- |
| 1 | High | Save a Copy only clicks a download link. Android's web view ignores that unless the app handles downloads, and neither Pondo nor Capacitor 9.2.1 does. No error is shown. This conflicts with the phone test, which was reported as passed. | **Yes** |
| 2 | High | The release notes tell Android users to save a copy before uninstalling, which depends on finding 1 | **Yes** |
| 3 | Medium | Installing an update over 1.0.1 was never tried. Runs 5 and 6 can be used for it. | Check first |
| 4 | Low | The release is published without waiting for the tests | No |
| 5 | Low | The offline cache still runs inside the Android app, against Chapter 3 | No |
| 6 | Low | Chapter 4 still called the full GitHub build unproven | Corrected |

### Verdict
**Keep** the offline code, the CSV import, the signing and the build setup. **Fix** Save a Copy on Android and the Android part of the release notes. **Do not release 1.0.1 yet.**

### Retro
1. **Do not skip a planned task because of a report.** Chapter 2 already said that Android has no download handler. A report that saving worked made task 07 look unneeded. Ask where the file was found.
2. **Review before asking for the final OK.** The release was started with no review of Sprint 2.
3. **Test on the real host early.** The `/app` fault showed only on Cloudflare.

## Sprint 3, plain wording, and the last 1.0.1 changes
Reviewed: 7308ab4 to 5945b44, on 2026-12-24, by an independent evaluator. The main session confirmed findings 1, 2, 5 and 6 by running or looking at them, and finding 3 by reading the code. No finding was rejected.

### Goals from Chapter 1
| Goal | Target | Actual | Met? |
| --- | --- | --- | --- |
| No silent data loss | Tests pass | No way found to change or delete stored records. A warning can be hidden, see finding 3. | Mostly |
| Correct amounts | Tests pass | Stored amounts are unchanged. The months of needs can mislead, see finding 2. | Partly |
| Android updates keep records | Records still there on a real phone | Passed by the user for 1.0.1. Not tried for this branch. | For 1.0.1 |
| Nothing else breaks | All tests, types and build | 452 of 452 pass. No test was weakened. | Yes |
| Existing data is safe | Unchanged | Ids, amounts and the backup format are unchanged | Yes |
| It feels right | Accepted by the user | Accepted on 2026-12-24 | Yes |

### Tasks
15, 16 and 17 are met. 18 is met, but its test has gaps (finding 4). 19 is **not met**: the download page still shows the old words in its pictures.

### Findings
| # | Severity | Problem | Stops 1.0.2? |
| --- | --- | --- | --- |
| 1 | High | Both pictures on the download page show the old app: "Money River", "80% Saved", "All Wallets", 2026-12-10 (`landing/shots/`) | **Yes** |
| 2 | Medium-high | Months of needs divides by what was spent on needs so far this month (`src/domain/ledger.ts`). Early in a month it is far too high: ₱10,000 in and ₱50 of food gives "about 199.0 months". The formula is old, but Charts and the helper now state it as fact. A negative balance gives "You have -₱8,000.00. That would cover about 0.0 months". | **Decide first** |
| 3 | Medium | In the Android app, the "Saved in your phone's Documents folder" message hides "Your last change was not saved" until OK is tapped (`src/App.tsx`). Rare, because both places to save must fail. Already in 1.0.1. | Fix in 1.0.2 |
| 4 | Medium | `tests/wording.test.tsx` misses the old words "Log" and "Saved", single words in capitals, and an empty visible label. It never opens the storage screens, the restore and undo questions, most notices, form errors, refused files, the in/out question, or the download page. | No |
| 5 | Low-medium | The helper misreads some questions: "How long would my money last if I pay my bills?" lists bills, "How many months can my savings last?" gives the savings bucket, and "Will I spend more than last time?" gives months of needs | No |
| 6 | Low | History search finds "Dec 24" and "December 2026", but not "December 24" or "Dec 2026" | No |
| 7 | Low | Mostly older: an entry from a deleted bucket shows an internal id, and the bucket chart can then say "No money out". Empty History says "No entries match your search". Large overspending is "a little more". The chart says to mark a bucket as Needs, which is possible only when creating one. | No |
| 8 | Low | New helper entries without a note are now named "Money in" or "Money out" instead of "Quick Income" or "Quick Expense". This was not written down. | No |
| 9 | Low | The 1.0.2 notes leave out the date search and the helper answer. `scripts/build-offline-zip.mjs` still says "Save a Copy". | Correct with 1 |

Screen check with `unslop-anything`: 55 hits. The 6 noticeable ones are false alarms: dialog backgrounds, and each dialog has a Close button. The other 49 are matters of taste or false alarms.

**Not verified:** real phones, restoring after uninstalling, downloads on iPhone, screen readers, local AI answers, live links.

### Verdict
**Keep** both parts, and drop nothing. **Fix** 1, 2 and 3 before 1.0.2.

### Decision
The user asked for all 9 to be fixed. They are, see Chapter 4. The fixes had no second independent review.

### Retro
- **What slowed us down:** the outline was fixed three times, because a general rule already existed in `tokens.css` and was found late.
- **What a check could have caught:** the old pictures and the untested messages. The new test was described as covering more than it does.
- **Tokens for little value:** the browser script printed the same outline problem once for each screen.

Suggestions:
1. Take the download page pictures with a script on each release, so they cannot fall behind.
2. Let the wording test open the storage, restore and error messages too.
3. Try extreme records, such as a new month or a negative balance, on every sentence that states a number.

## Fixes after Sprint 3, candidate for 1.0.2
Reviewed: 5945b44 to 9ff884d, on 2026-12-24, by an independent evaluator. The main session reproduced findings 1, 2 and 4, and read the code for 3. No finding was rejected.

### Goals from Chapter 1
| Goal | Target | Actual | Met? |
| --- | --- | --- | --- |
| No silent data loss | Tests pass | No way found to lose records. No "not saved" warning can be hidden now. | Yes |
| Correct amounts | Tests pass | The months-of-needs rule is correct in all cases tried | Yes |
| Android updates keep records | Records still there on a real phone | Not tried for 1.0.2 yet | Not proven |
| Nothing else breaks | All tests, types and build | 484 of 484 pass, but findings 1 and 2 are new faults | **No** |
| Existing data is safe | Unchanged | Storage, ids, backups and duplicate detection are not touched | Yes |
| It feels right | Accepted by the user | Accepted for 5945b44, not yet for these fixes | Open |

The 9 earlier findings are fixed as reported. Two of the fixes caused findings 1 and 2.

### Findings
| # | Severity | Problem | Stops 1.0.2? |
| --- | --- | --- | --- |
| 1 | Medium | Searching History for "Dec 2" or "Dec 20" finds the whole month, because "Dec 2026" contains both (`src/domain/dates.ts`). Before, "Dec 20" found one day. It affects days 2 and 20 of every month. | **Yes** |
| 2 | Medium-low | The helper takes more questions with "last" for "how long would my money last": "Could you tell me my last food expense?", "What would my last Meralco bill be?", "Can I still pay my last two bills?" (`src/domain/localHelper.ts`) | Fix with 1 |
| 3 | Low | With no entries at all, the chart shows a red "Nothing left" (`src/components/RunwayGauge.tsx`) | No |
| 4 | Low | With ₱100 left, the helper says "about 0.0 months", while the chart says less than 1 month | No |
| 5 | Low | The release notes say every box has a label that stays. The month picker and the small limit box do not. | No |
| 6 | Low | On a very small phone (360x640), two messages together cover the entry form's Close button until OK is tapped | No |

Screen check with `unslop-anything`: nothing new since the last review.

**Not verified:** real phones, the Android and Windows builds, signing, the Cloudflare website, screen readers, local AI answers.

### Verdict
**Fix** 1 and 2, then release. **Keep** the rest.

### Decision
The user asked for all 6 to be fixed. They are, see Chapter 4. These fixes had no independent review.

### Retro
- **What slowed us down:** small fixes to loose text matching caused new faults twice.
- **What a check could have caught:** the search tests used only day 24. One entry on each day of a month would have shown finding 1 at once.
- **Tokens for little value:** little this time. The second review was small and found the one fault that matters.

Suggestions:
1. Test a search with every day of a month, and the helper with a fixed list of ordinary questions and their expected answers.
2. Match dates by month, day and year, not by looking for letters inside a text.

## Sprint 4: a simpler Home
Reviewed: 9ff884d to a2d902b on 2026-12-25, by one independent evaluator. This includes the last fixes of 1.0.2 (854db50), which had no review before. The main session checked every finding: 1 to 4 were reproduced, 5 follows from the styles. None was rejected.

### Goals from Chapter 3, Part 3
| Goal | Target | Actual | Met? |
| --- | --- | --- | --- |
| Home shows money, not menus | At most three blocks, no repeated menu | Three blocks, and a warning only when needed | Yes |
| The important part needs no scrolling | Two blocks visible at 390x844 | Coming up ends at 647 pixels, the menu starts at 771 | Yes |
| Coming up is true | Tests for all kinds of days | True for days 1 to 31. A bill without a valid day gets an impossible date (finding 1). | **No** |
| Adding an entry stays easy | "Add entry" visible everywhere | Seen on 120 screens, 320 to 1280 pixels | Yes |
| It feels simpler | The user and one family member accept it | Accepted by the user after a phone test. A family member was not mentioned. | Partly |

From Chapter 1: no way to lose records and no wrong total was found. 545 of 545 tests, types, build and release script tests pass.

### Findings
| # | Severity | Problem | Stops 1.0.3? |
| --- | --- | --- | --- |
| 1 | Medium | If the month box at the top is cleared and a bill is then scheduled in Calendar, the bill has no day. Home shows "2026-12-NaN", or "2027-01-00" after a restore (`src/domain/upcoming.ts`). 1.0.2 has such bills too, but the invented date is new. | **Yes** |
| 2 | Medium | + can suggest the wrong day: yesterday, when Pondo stayed open overnight, or the last day used in Calendar (`src/App.tsx`, `openQuickAdd`). Older, but + is now the main way to add. | **Yes** |
| 3 | Low-medium | With the month box cleared, Calendar can save an entry with the date "-NaN". It counts in the total but in no month. Older. | Fix with 1 |
| 4 | Low | The helper no longer understands "How long will the money I have last?", "... my money in GCash last?" and "... my salary last?". It answers with the month instead. Came with 854db50, so 1.0.2 has it. | No |
| 5 | Very low | At 360 pixels, a balance of minus ₱100 million or more puts its minus sign on a separate line | No |

Screen check with `unslop-anything`: 38 hits, none that matters to a user.

**Not verified:** the APK and Windows builds by the reviewer, signing, the live website, screen readers, local AI answers, and whether a phone's month picker can be cleared.

### Verdict
**Fix** 1, 2 and 3, then release. **Keep** the rest.

### Decision
The user asked for all 5 to be fixed. They are, see Chapter 4. These fixes had no independent review.

### Retro
- **What slowed us down:** little. The trial settled the look before building, so Home was not redone.
- **What a check could have caught:** the tests used only valid days, and the overnight test looked only at Home, not at the form.
- **Tokens for little value:** the first browser script used wrong test data twice.

Suggestions:
1. Clear every date and month box in a test, and check that nothing with "NaN" is shown or saved.
2. When a fix is about time or dates, test every place that uses today's date.

# Sprint 5: accounts, a cleaner menu and an opening
Date: 2026-12-25. An independent review of the uncommitted work on `feat/accounts`. Verdict: fix, then keep. It found the balances and the storage code sound. All 6 findings are fixed, each with a test. The fixes had no second review.

| # | Finding | Fix |
| --- | --- | --- |
| 1, high | The entry form could show one account and save another, after an account was removed or when a name was spelled differently | The form, bills and History use exactly the name that is shown |
| 2, high | With one account, the buttons on Home did not work at some window widths, about 700 to 795 and 948 to 1071 pixels | The two cards shrink to fit. Every width from 330 to 1300 was checked in steps of 13. |
| 3, medium | Undo and Restore could remove accounts without saying so | The question names them, and says when amounts and moves are replaced |
| 4, medium | A statement from MariBank, Metrobank or another bank counted as cash and could change the total | Pondo asks which account it is from. Duplicates are recognised as before. |
| 5, low | History could stay filtered on a removed account and look empty | The filter goes back to all accounts |
| 6, low | An older bill added to history did not say that the account stays the same | It now says so |

The first 73 browser checks missed finding 2, because they tried one account at only one width.

# Sprint 6: hands-on tour, download page guide and log, and currency
Date: 2026-12-25. An independent review of the uncommitted work on `feat/currency-tour-log`. Verdict: fix, then keep. It found conversion and storage sound: 3,000 random chains of conversions returned the exact pesos. The fixes had no second review.

| # | Finding | Fix |
| --- | --- | --- |
| 1, high | A new bucket suggested 3000 in every currency, so 3,000 pesos could be saved as $3,000 | Only pesos have a suggestion. Tested. |
| 2, medium | The page said Pondo goes online "only" for updates and rates, but the typeface comes from Google | The page and the README say so |
| 3, low | A typed rate still seemed to come from Frankfurter | The sentence names Frankfurter's own rate |
| 4, low | "10.000" won was read as 10 | Refused, with the reason. Tested. |
| 5, low | "5€" and "US$5" were refused | Accepted. Tested. |
| 6, low | Two copies in different currencies looked alike | The currency is named. Tested. |
| 7, low | In a very rare case, sample pesos could be labelled as dollars | The sample always sets pesos. No test. |
| 8, low | The log has no exact date for 1.2.0 | Open: set it on the day of the release |
