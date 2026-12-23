# Chapter 1: Problem

## Background
Pondo is an offline money app with no server. Each device holds the only copy of its records unless someone uses **Save a Copy**. If the app loses or changes a record, nobody can get it back for them.

Pondo v1.0 shipped on 2026-12-22. Its 15 tests and type check pass, but none of them cover the problems below.

## The problem
Eight faults can erase records or show wrong amounts.

| # | Fault | What happens today | Where |
| --- | --- | --- | --- |
| 1 | Start Fresh and Try Sample Data act at once | One tap replaces the entries, with no question and no way back. Deleting one entry also has no undo. | `src/App.tsx:420-428`, `:360` |
| 2 | Restore a Copy replaces everything | No question first. Only the version and two lists are checked, so a damaged file can be loaded. | `src/App.tsx:387` |
| 3 | Sample data can replace real data | If the saved data cannot be read and there is no fallback copy, sample entries load. The next save can write them over the real ones. | `src/storage/db.ts:31`, `src/App.tsx:270` |
| 4 | The fallback copy can be ignored | A failed save goes to a second place. The next start reads the main database first, so newer entries there can be missed. | `src/storage/db.ts:31-62` |
| 5 | Yen bucket limits shrink | The edit box always divides by 100, but yen has no cents. Saving without a change makes the limit 100 times smaller. | `src/App.tsx:742` |
| 6 | Changing currency only changes the label | ₱100.50 becomes ¥10,050. | `src/App.tsx:1115`, `:1251` |
| 7 | CSV import can pick the wrong column | The word "in" matches "Post**in**g Date" and "Runn**in**g Balance", so rows can be skipped or a balance can be saved as income. | `src/domain/csvImport.ts:127`, `:182` |
| 8 | Android updates can force an uninstall | Each release is a debug build made on a new machine with no saved signing key. Android accepts an update only with the same key, and uninstalling erases the records. | `.github/workflows/release-apps.yml` |

These were found by reading the code. Each one must be reproduced before it is fixed.

## Who it is for
The developer and their family, who use Pondo in the **browser** and as the **Android APK**. Use is testing only for now, but the work treats every record as real.

## Goals and how we measure them
| Goal | Measure | Target |
| --- | --- | --- |
| No silent data loss (1-4) | Tests that fail before the fix and pass after | All pass |
| Correct amounts (5-7) | Tests that fail before the fix and pass after, for PHP, USD, EUR and JPY | All pass |
| Android updates keep records (8) | Install one signed build over another on a real phone | Records still there |
| Nothing else breaks | The 15 existing tests, type check, and build | All pass |
| Existing data is safe | Open data saved by v1.0 in the new version | Unchanged |
| It feels right | The user tries the risky buttons in the testing ground | Accepted |

## Scope: agreed behaviour
1. **Start Fresh, Try Sample Data, Restore a Copy** ask for confirmation and say what will change. One Undo brings back the previous data. It lasts until the next of these actions, even after the app closes.
2. **Deleting one entry** needs no question, but offers Undo for about 10 seconds.
3. **Start Fresh** clears all entries and all scheduled bills. It keeps buckets and their limits.
4. **When saved data cannot be read,** Pondo shows "We couldn't open your records" with Retry, and saves nothing until loading works. Sample data appears only on a true first use.
5. **Restore** checks the whole file before it changes anything.
6. **Currency** locks once there are real entries, with a short explanation. Sample entries do not lock it. When it does change, bucket limits keep the same number: ₱5,000 becomes ¥5,000.
7. **CSV import** with unclear money columns imports nothing and says what is missing.
8. **Android** releases use one permanent signing key, kept as a GitHub secret with a private backup.

Work happens on a branch. It merges to `main` only after the user accepts the sprint, because every push to `main` republishes the downloads.

> **Changed on 2026-12-24, after the Sprint 1 review:** Pondo uses **pesos only** for now. This replaces point 6 (the currency lock) and the yen part of fault 5. The goals for USD, EUR and JPY no longer apply.

## Out of scope
Other currencies, for now.

New features, redesigns, cloud sync, currency conversion, choosing CSV columns by hand, guessing day/month order in CSV dates, and repairing wrong amounts that are already saved.

## Assumptions
- The Android fault comes from reading the release setup. It has not been tried on a phone.
- Moving to the permanent key needs one last uninstall. Android users must use **Save a Copy** first, then **Restore a Copy** after.
- **Save a Copy may not work in the Android app.** It uses a browser-style download (`src/App.tsx:412-416`), which Android app views often ignore without extra code. Check this on a real phone first. If it fails, making it work joins the scope as part of fault 8, and records already in the current app may have to be typed in again.
- The Windows app shares the same code, but nobody uses it now. It gets the automated checks only.
- No paid services or new accounts are needed.
