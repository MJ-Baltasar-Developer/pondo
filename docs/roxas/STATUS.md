# Status: Pondo, data-loss and money bugs

Updated: 2026-12-24 15:00
Phase: signing build ready, waiting for the user's key and a phone
Branch: fix/safe-records, from main at 93bac13
Last evaluated commit: f3266b5

- [x] Chapter 1: Problem
- [x] Chapter 2: Related work
- [x] Chapter 3: Methodology
- [ ] Chapter 4: Results
- [ ] Chapter 5: Evaluation

## Now
Tasks 01 to 06 and 10 to 13 are done and pushed on this branch. Task 14 (confirm money in and out) is built, reviewed and fixed. The browser update part of task 09 and the phone-free part of task 08 were built early. Pondo uses pesos only. Results are in `04-results.md`, reviews in `05-evaluation.md`. `main` is still v1.0. The earlier SDLC documents in `docs/01` to `docs/05` cover v1.0.

## Next step
The 1.0.1 release notes are drafted in `docs/release-notes-1.0.1.md`. The signing key waits until the user is ready. When a phone is available, `/roxas:test` for Android, then task 07. Do not merge to `main` before the release task.

## Waiting on the user
- No usable phone yet (2026-12-24). When there is one: which Android version is it? (Save a Copy does create a file in the current APK, confirmed by the user on 2026-12-24. Restoring that file is not checked yet.)
- Later, by the user's choice (2026-12-24), best when a phone is available: create the signing key with `docs/android-signing-key.md`, add it to GitHub, and run the build on `fix/safe-records`, not `main`.
- Later: decide on Google's free limited account for developer verification.
