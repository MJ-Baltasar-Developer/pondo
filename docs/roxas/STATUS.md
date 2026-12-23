# Status: Pondo, data-loss and money bugs

Updated: 2026-12-24 02:11
Phase: Fix sprint 1b under way, pesos only
Branch: fix/safe-records, from main at 93bac13
Last evaluated commit: 9a83488

- [x] Chapter 1: Problem
- [x] Chapter 2: Related work
- [x] Chapter 3: Methodology
- [ ] Chapter 4: Results
- [ ] Chapter 5: Evaluation

## Now
Sprint 1 is accepted, committed and pushed on this branch. The independent review in `05-evaluation.md` says to fix six findings first. Two are high: the currency lock can trap old ledgers, and some CSV files lose descriptions and entries. **Do not merge to `main` yet.** The earlier SDLC documents in `docs/01` to `docs/05` cover v1.0.

## Next step
Finish tasks 10 to 12: the findings in Chapter 5, with **pesos only** instead of a currency lock. After the user accepts them, `/roxas:test` for Android before Sprint 2.

## Waiting on the user
- On an Android phone with the APK: does Save a Copy save a file? Which Android version is it?
- Before task 08: create the signing key with the guide.
- Later: decide on Google's free limited account for developer verification.
