# Status: Pondo, data-loss and money bugs

Updated: 2026-12-24 15:00
Phase: browser update fix built, phone checks waiting for a phone
Branch: fix/safe-records, from main at 93bac13
Last evaluated commit: f3266b5

- [x] Chapter 1: Problem
- [x] Chapter 2: Related work
- [x] Chapter 3: Methodology
- [ ] Chapter 4: Results
- [ ] Chapter 5: Evaluation

## Now
Tasks 01 to 06 and 10 to 13 are done and pushed on this branch. Task 14 (confirm money in and out) is built, reviewed and fixed. The browser update part of task 09 was built early. Pondo uses pesos only. Results are in `04-results.md`, reviews in `05-evaluation.md`. `main` is still v1.0. The earlier SDLC documents in `docs/01` to `docs/05` cover v1.0.

## Next step
The phone-free half of task 08: the key guide, and a build that fails without the key. When a phone is available, `/roxas:test` for Android, then task 07. Do not merge to `main` before the release task.

## Waiting on the user
- No usable phone yet (2026-12-24). When there is one: which Android version is it? (Save a Copy does create a file in the current APK, confirmed by the user on 2026-12-24. Restoring that file is not checked yet.)
- Before task 08: create the signing key with the guide.
- Later: decide on Google's free limited account for developer verification.
