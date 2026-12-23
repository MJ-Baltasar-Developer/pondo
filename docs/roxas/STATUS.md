# Status: Pondo, data-loss and money bugs

Updated: 2026-12-24 02:32
Phase: second review fixes built, waiting for a short review
Branch: fix/safe-records, from main at 93bac13
Last evaluated commit: 8b167c1

- [x] Chapter 1: Problem
- [x] Chapter 2: Related work
- [x] Chapter 3: Methodology
- [ ] Chapter 4: Results
- [ ] Chapter 5: Evaluation

## Now
Tasks 01 to 06 and 10 to 13 are done and pushed on this branch. Pondo uses pesos only. Results are in `04-results.md`, reviews in `05-evaluation.md`. `main` is still v1.0. The earlier SDLC documents in `docs/01` to `docs/05` cover v1.0.

## Next step
A short independent review of task 13 (compare with 8b167c1). Then `/roxas:test` for Android before Sprint 2 (tasks 07 to 09). Do not merge to `main` before the release task.

## Waiting on the user
- On an Android phone with the APK: does Save a Copy save a file? Which Android version is it?
- Before task 08: create the signing key with the guide.
- Later: decide on Google's free limited account for developer verification.
