# Status: Pondo, data-loss and money bugs

Updated: 2026-12-24 15:00
Phase: new logo and download page added, one more test build and update test, then the final OK to release 1.0.1
Branch: fix/safe-records, from main at 93bac13
Last evaluated commit: 7308ab4

- [x] Chapter 1: Problem
- [x] Chapter 2: Related work
- [x] Chapter 3: Methodology
- [ ] Chapter 4: Results
- [ ] Chapter 5: Evaluation

## Now
Tasks 01 to 06 and 10 to 13 are done and pushed on this branch. Task 14 (confirm money in and out) is built, reviewed and fixed. The browser update part of task 09 and the phone-free part of task 08 were built early. Pondo uses pesos only. Results are in `04-results.md`, reviews in `05-evaluation.md`. `main` is still v1.0. The earlier SDLC documents in `docs/01` to `docs/05` cover v1.0.

## Next step
The user decided on 2026-12-24 to release web, Windows and Android together. The family has already uninstalled v1.0. The signing key is created and added to GitHub. Run the build on this branch, test both apps, get the user's approval, then merge to `main`. Checks for the notes are in task 09.

## Waiting on the user
- Install a newer signed build over the test app on a phone, to prove that updates keep the records.
- After the fixes, a new final OK to merge into `main`.

## Later
- After 1.0.1 (decided 2026-12-24): fix the wording: sentence case, plain chart names, one word per thing, readable dates. Findings are in `docs/look-and-feel-review.md`. Use `/roxas:plan`. Include the text boxes labelled only by their hint text (8 reported by a code scan) and the missing keyboard outline at `src/index.css:278`.
- After the wording: plan a simpler Home with `/roxas:plan`.
- No date yet: decide on Google's free limited account for developer verification.

## Lessons
1. Fix the cause, not only the reported example, because two bugs came back.
2. When you change how data is converted, check everything that depends on it, because this caused two import bugs.
3. Test on the real host and a real phone early, because some faults appear only there.
4. Review before asking for the final OK, because a release was started without a review.
5. Do not skip a planned task because of one report, because Save a Copy on Android was wrongly thought to work.
