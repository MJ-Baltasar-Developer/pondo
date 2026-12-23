# 12: Storage fixes after the review

Status: todo
Blocked by: 10

Chapter 5, findings 5 and 6.

## What it delivers
Damaged amounts lead to the Retry screen, and an old fallback copy can no longer win.

## Done when
- [ ] A stored amount such as 10.5 shows the Retry screen with the restore option, never a blank page
- [ ] Every record v1.0 itself could save still opens
- [ ] After a good main save, an older numbered fallback copy is gone, so v1.0 used afterwards does not lose entries
