# 20: Home shows the bill that is really next

Status: done
Blocked by: none

## What it delivers
The Calendar card on today's Home shows the next bill from today on, instead of one that has passed. The new Home uses the same rule.

## Done when
- [x] `src/domain/upcoming.ts` follows rules 2 to 5 of Chapter 3, Part 3
- [x] A test fails first: on December 25, the bill of day 20 is not next
- [x] Tests cover every day of two years, day 31, New Year, two bills with one name, and a bill already in History
- [x] Tests, type check and build pass
