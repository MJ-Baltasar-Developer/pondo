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
