# 05: Correct yen limits and a locked currency

Status: done
Blocked by: 02

Faults 5 and 6. Design: Chapter 3, "Rules for money".

## What it delivers
Editing a limit shows the right number in every currency. The currency locks once there are real entries.

## Done when
- [x] Opening and saving a limit without a change keeps it the same in PHP, USD, EUR and JPY
- [x] With a real entry, the currency cannot change, and the reason is shown
- [x] With only sample entries, it can change, and limits keep the same number
- [x] Both currency menus, desktop and mobile, follow the same rule
- [x] Restoring a backup still uses the currency in the file
