# Chapter 5: Evaluation

## Sprint 1
Reviewed: 2396dd7 to 9a83488, on 2026-12-24. An independent evaluator (Opus) that did not build any of it did the review. The main session then ran findings 1 to 4 again in v1.0 and in the new version, and all were confirmed.

### Goals
| Goal | Target | Actual | Met? |
| --- | --- | --- | --- |
| No silent data loss (faults 1-4) | Tests fail before, pass after | Pass. Two rare cases remain (findings 5 and 6). | Mostly |
| Correct amounts (faults 5-7) | Tests fail before, pass after, in four currencies | Limits are correct. Currency and CSV still have gaps (findings 1 to 4). | **No** |
| Nothing else breaks | Old tests, type check, build | All pass, but findings 2 and 3 are new CSV problems | **Partly** |
| Existing data is safe | v1.0 data opens unchanged | Unchanged in storage, but finding 1 shows it wrongly and blocks the way back | **Partly** |
| It feels right | The user accepts it | Accepted on 2026-12-24, before this review | Yes |
| Android updates keep records (fault 8) | Real phone | Sprint 2 | Not yet |

### Findings
| # | Severity | Problem | New in Sprint 1? | Checked by |
| --- | --- | --- | --- | --- |
| 1 | High | In v1.0, changing the currency changed only the label, and changing it back fixed it. If a peso ledger was left on JPY, it now opens locked: ₱100.50 shows as ¥10,050, and the only advice is Start Fresh. | **Yes** | Run again |
| 2 | High | CSV files whose description column has an unknown name, such as "Remarks", lose every description. Two different ₱500 purchases on one day then look the same, and the second is **not imported**. | **Yes** | Run again |
| 3 | Medium | Some files already imported in v1.0 no longer match their old entries, so importing them again can double them. Example: a file with both "Notes" and "Merchant Name". | **Yes** | Run again |
| 4a | Medium | A "Debit Account" column is read as money out, so an account number becomes an amount | No | Run again |
| 4b | Medium | One minus sign anywhere turns a file with a Debit/Credit type column into wrong income | No | Run again |
| 4c | Medium | European numbers are misread: "-12,50" becomes 1,250.00 | No | Run again |
| 4d | Medium | "Amount (USD)" is imported into a peso ledger as pesos | No | Run again |
| 5 | Low | A stored amount such as 10.5 gives a blank page instead of Retry. Nothing is overwritten. No normal way to get such data is known. | No | Read only |
| 6 | Low | After an old failed save, using v1.0 and the new version by turns can bring back older records | **Yes** | Read only |

The review found the core sound: saves and undo copies are written together, outdated tabs are refused, damaged copies are kept, and backups are fully checked.

### Verdict
**Fix.** Keep the work, and fix findings 1 to 4 before anything reaches `main`. Findings 5 and 6 are small enough to fix at the same time.

### Decision
On 2026-12-24 the user chose **pesos only** instead of repairing the currency lock. Tasks 10 to 12 cover that and the other findings. All six findings are fixed; see Sprint 1b in Chapter 4. The fixes have not had their own independent review yet.

### Retro
1. **Compare old and new directly.** Findings 1, 2 and 3 appear only when v1.0 data or v1.0 results meet the new code. A test that runs the same CSV files through both versions would have caught two of them.
2. **Keep the browser check.** It found three layout faults that 224 tests missed, but it lives in a temporary folder. It should become part of the project.
3. **Start a fresh builder for each task.** One builder did five tasks, and its context grew to about 231,000 tokens. Shorter sessions cost less.
