# 01: Never save over records we could not read

Status: todo
Blocked by: none

Faults 3 and 4. Design: Chapter 3, "Data".

## What it delivers
Pondo opens the newest copy. If it cannot read the records, it shows "We couldn't open your records" with Retry, and saves nothing.

## Done when
- [ ] Test tools are installed and one test shows the app screen
- [ ] A failed read shows Retry, and no save happens before a load works
- [ ] Sample data loads only when both copies were read and are empty
- [ ] A newer fallback copy wins over an older main copy
- [ ] Two different copies without numbers ask the user, and both are kept
- [ ] A save from an outdated tab is refused with a reload message
- [ ] A saved v1.0 record opens with identical contents
- [ ] If both saves fail, the user is told
