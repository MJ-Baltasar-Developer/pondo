# 03: Check a backup before restoring it

Status: todo
Blocked by: 02

Fault 2.

## What it delivers
Restore reads the whole file, shows how many entries it holds, asks first, and can be undone.

## Done when
- [ ] Files with a wrong amount, date, currency, id or missing part are refused with a plain message, and nothing changes
- [ ] Backups made by v1.0 still restore, including ones without bills
- [ ] Save a Copy followed by Restore gives identical records
- [ ] Undo brings back the records from before the restore
