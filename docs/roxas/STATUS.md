# Status: Pondo, data-loss and money bugs

Updated: 2026-12-24 20:05
Phase: 1.0.1 released on 2026-12-24, wording fixes are next
Branch: fix/safe-records, merged to main at a980750
Last evaluated commit: 7308ab4

- [x] Chapter 1: Problem
- [x] Chapter 2: Related work
- [x] Chapter 3: Methodology
- [ ] Chapter 4: Results
- [ ] Chapter 5: Evaluation

## Now
Tasks 01 to 06 and 10 to 13 are done and pushed on this branch. Task 14 (confirm money in and out) is built, reviewed and fixed. The browser update part of task 09 and the phone-free part of task 08 were built early. Pondo uses pesos only. Results are in `04-results.md`, reviews in `05-evaluation.md`. `main` is 1.0.1. The earlier SDLC documents in `docs/01` to `docs/05` cover v1.0.

## Next step
1.0.1 is live on the website, the download page and both apps, and was checked from the public links. Any push to `main` publishes again, so start new work on a new branch.

## Waiting on the user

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
