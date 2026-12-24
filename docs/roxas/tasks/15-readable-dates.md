# 15: Readable dates

Status: done
Blocked by: none

## What it delivers
Dates read "Dec 24, 2026" and months "December 2026" in History, Calendar, Buckets, Helper, the CSV preview, and the restore, undo and storage questions.

## Done when
- [x] `src/domain/dates.ts` has tests, including month ends, a time zone behind UTC, and an unreadable date shown as it is
- [x] No page shows a `YYYY-MM-DD` or `YYYY-MM` text
- [x] History search finds the date as shown ("Dec 24", "December 2026") and still finds "2026-12-24" (added by the user on 2026-12-24)
- [x] Storage, backup files, file names and CSV reading are unchanged
- [x] `npm test`, the type check and `npm run build` pass
