# Status: Pondo, data-loss and money bugs

Updated: 2026-12-24
Phase: 1.0.1 released on 2026-12-24. Wording accepted by the user and evaluated on 2026-12-24. All findings of both reviews are fixed, the phone test of 1.0.2 is next
Branch: fix/plain-wording: task 15 at 1c3d821, then tasks 16 to 19, pushed. 1.0.1 is main at a980750
Last evaluated commit: 9ff884d

- [x] Chapter 1: Problem
- [x] Chapter 2: Related work
- [x] Chapter 3: Methodology
- [x] Chapters 2 and 3, Part 2: Plain wording, approved by the user on 2026-12-24
- [ ] Chapter 4: Results
- [ ] Chapter 5: Evaluation

## Now
Tasks 01 to 06 and 10 to 13 are done and pushed on this branch. Task 14 (confirm money in and out) is built, reviewed and fixed. The browser update part of task 09 and the phone-free part of task 08 were built early. Pondo uses pesos only. Results are in `04-results.md`, reviews in `05-evaluation.md`. `main` is 1.0.1. The earlier SDLC documents in `docs/01` to `docs/05` cover v1.0.

## Next step
Tasks 15 to 19 are done. Results are in `04-results.md`, Sprint 3. The review is in `05-evaluation.md`, Sprint 3: all 9 findings are fixed. The 6 findings of the second review, at the end of that file, are fixed too. Next: try it on a real phone before the final OK. The version is 1.0.2 on this branch, and the release uses `docs/release-notes-1.0.2.md`. A push to `main` publishes it.

1.0.1 is live on the website, the download page and both apps, and was checked from the public links. Any push to `main` publishes again, so start new work on a new branch.

## Waiting on the user
- Test 1.0.2 on a real Android phone, installed over 1.0.1.
- Optional: what did the friend mean by "not widely acceptable in finance"?

## Later
- After the wording: plan a simpler Home with `/roxas:plan`.
- No date yet: decide on Google's free limited account for developer verification.

## Lessons
1. Fix the cause, not only the reported example, because two bugs came back.
2. When you change how data is converted or matched, test every kind of input, not one example, because this caused two import bugs and a broken date search.
3. Test on the real host and a real phone early, and do not skip a planned task because of one report, because Save a Copy on Android was wrongly thought to work.
4. Review before asking for the final OK, because a release was started without a review.
5. When words or numbers change, also check pictures, rare messages and extreme records, because the wording review found old screenshots and "199 months".
