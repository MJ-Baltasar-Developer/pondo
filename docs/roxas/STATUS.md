# Status: Pondo, data-loss and money bugs

Updated: 2026-12-25
Phase: 1.0.1 released on 2026-12-24. Wording accepted by the user and evaluated on 2026-12-24. All findings of both reviews are fixed. The phone test of 1.0.2 passed on 2026-12-25 and the user approved the merge to main
Branch: feat/currency-in-header, committed as 1.2.1, not pushed and not released. main has feat/currency-tour-log merged as 1.2.0. 1.1.1 was 00da009. 1.1.0 was f082b75. 1.0.3 was 8ff4048. 1.0.2 was 7c5c323
Last evaluated commit: a2d902b

- [x] Chapter 1: Problem
- [x] Chapter 2: Related work
- [x] Chapter 3: Methodology
- [x] Chapters 2 and 3, Part 2: Plain wording, approved by the user on 2026-12-24
- [x] Chapters 2 and 3, Part 3: A simpler Home, approved by the user on 2026-12-25, starting with a clickable trial
- [x] Chapter 3, Part 4: Accounts, a cleaner menu and an opening animation, approved by the user on 2026-12-25
- [x] Chapter 3, Part 5: Hands-on tour, download page guide and log, and currency, approved by the user on 2026-12-25. Tasks 33 to 38 are built on the branch `feat/currency-tour-log` as version 1.2.0, reviewed and fixed. The phone test passed and the user approved the merge to `main` on 2026-12-25, which publishes it.
- [ ] Chapter 4: Results
- [ ] Chapter 5: Evaluation

## Now
Tasks 01 to 06 and 10 to 13 are done and pushed on this branch. Task 14 (confirm money in and out) is built, reviewed and fixed. The browser update part of task 09 and the phone-free part of task 08 were built early. Pondo uses one of 12 currencies, pesos unless changed. Results are in `04-results.md`, reviews in `05-evaluation.md`. `main` is 1.2.0. The earlier SDLC documents in `docs/01` to `docs/05` cover v1.0.

## Next step
**1.2.0** is released. The currency button is moved to the top, beside Calendar, on `feat/currency-in-header`: built, tested and prepared as **1.2.1**, with release notes, the download page log and new pictures. Next: a phone test, then the user's OK to merge to `main`, which publishes it. If that is after 2026-12-25, change the date of 1.2.1 in `landing/index.html`.

Tasks 15 to 19 are done. Results are in `04-results.md`, Sprint 3. The review is in `05-evaluation.md`, Sprint 3: all 9 findings are fixed. The 6 findings of the second review, at the end of that file, are fixed too. The phone test passed and 1.0.2 was published from `main` on 2026-12-25, with `docs/release-notes-1.0.2.md`. The clickable trial of the new Home is done and the user kept the three blocks. Tasks 20 to 25 are built, passed the phone test and were accepted by the user on 2026-12-25. All 5 findings of the review are fixed, see `04-results.md`. The user chose version 1.0.3, with `docs/release-notes-1.0.3.md`. The phone check passed and the user approved the merge to `main` on 2026-12-25, which publishes 1.0.3. Chapter 3, Part 4 is approved, on the branch `feat/accounts`. The trial was accepted and tasks 26 to 31 are built, version 1.1.0. The user approved the merge to `main` on 2026-12-25, which publishes it. The 6 findings of the review are fixed. Next: commit and push the branch, then the phone test, then the user's final OK for `main`.

Any push to `main` publishes again, so start new work on a new branch.

## Waiting on the user
- Still to check after the release, because it was not reported as tested: Pondo on an iPhone, and the Windows app. Installing over the old Android app works, as the user reported on 2026-12-25.
- Optional: let one family member try the new Home without help.
- Optional: what did the friend mean by "not widely acceptable in finance"?

## Later
- Decide what Helper must do well before it opens again. It is closed since 1.1.1. It knows only pesos, so it must also follow the chosen currency.
- Next time Calendar changes: show old bills without a day, so they can be removed.
- No date yet: decide on Google's free limited account for developer verification.

## Lessons
1. Fix the cause, not only the reported example, because two bugs came back.
2. When you change how data is converted or matched, test every kind of input, also empty boxes, because this caused two import bugs, a broken date search and impossible dates.
3. Test on the real host and a real phone early, and do not skip a planned task because of one report, because Save a Copy on Android was wrongly thought to work.
4. Review before asking for the final OK, because a release was started without a review.
5. When words or numbers change, also check pictures, rare messages and extreme records, because the wording review found old screenshots and "199 months".
