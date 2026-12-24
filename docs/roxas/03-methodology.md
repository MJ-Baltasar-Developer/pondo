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
