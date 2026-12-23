# 11: CSV fixes after the review

Status: doing
Blocked by: none

Chapter 5, findings 2, 3 and 4.

## What it delivers
No lost descriptions, no doubled imports, and no wrong amounts from account numbers, type columns or other currencies.

## Done when
- [ ] The same files run through v1.0 give the same descriptions, accounts and duplicate marks
- [ ] "Remarks" and other unknown names are kept, and two different purchases both import
- [ ] Account and reference number columns are never amounts
- [ ] Files with a debit/credit word column and one amount column are refused with a reason, even with a minus sign
- [ ] Files or amounts in another currency are refused with a reason
- [ ] "12,50" and "1.234,50" are unreadable, not wrong
