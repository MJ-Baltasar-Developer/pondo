# Status: Pondo, data-loss and money bugs

Updated: 2026-12-24 15:00
Phase: 1.0.1 tested by people, waiting for the user's final OK to release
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
The user decided on 2026-12-24 to release web, Windows and Android together. The family has already uninstalled v1.0. The signing key is created and added to GitHub. Run the build on this branch, test both apps, get the user's approval, then merge to `main`. Checks for the notes are in task 09.

After 1.0.1, decided by the user on 2026-12-24: fix the wording first (sentence case, plain chart names, one word per thing, readable dates), then plan a simpler Home. Findings are in `docs/look-and-feel-review.md`. Use `/roxas:plan` for both.

## Waiting on the user
- The final OK to merge `fix/safe-records` into `main`, which releases 1.0.1.
- After the release, before the next one: install a second signed build over 1.0.1 on a phone, to prove that updates keep the records.
- Later: decide on Google's free limited account for developer verification.
