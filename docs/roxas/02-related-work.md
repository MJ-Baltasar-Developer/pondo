# Chapter 2: Related work

Researched 2026-12-24 by four researchers, one per question. Links marked † were opened again by the main session. Nothing here was tested on a device.

## Questions we asked
1. How do other money apps protect people from data loss and wrong amounts?
2. How should an app that keeps its only copy in the browser save and load safely?
3. How can an Android app save a backup file that survives uninstalling?
4. How should an APK shared outside the Play Store be signed so updates keep the data?

## Similar products
| Product | What it does well | What it lacks | Source |
| --- | --- | --- | --- |
| Actual Budget | Keeps up to 10 automatic backups on desktop, and can go back after a restore | Web undo lasts one session. The currency setting changes without a warning or conversion. | [Restore](https://actualbudget.org/docs/backup-restore/restore), [undo](https://actualbudget.org/docs/getting-started/tips-tricks), [currency code](https://raw.githubusercontent.com/actualbudget/actual/master/packages/desktop-client/src/components/settings/Currency.tsx) |
| YNAB | Confirms before deleting a plan. CSV import guesses, shows a preview, and lets people change it. | No restore to an earlier point in time | [Delete](https://support.ynab.com/en_us/how-to-delete-a-plan-BJxeij505.md), [undo](https://support.ynab.com/en_us/how-to-fix-mistakes-with-undo-and-redo-HJzO5CfA9.md), [import](https://support.ynab.com/en_us/file-based-import-a-guide-Bkj4Sszyo.md) |
| GnuCash | Backs up on each save. CSV columns are chosen by hand, with a preview. | A 2015 report says changing an account's currency converted entries without a warning. Today's behaviour is unknown. | [Backup](https://code.gnucash.org/docs/C/gnucash-guide/basics-backup1.html), [import](https://code.gnucash.org/docs/C/gnucash-manual/trans-import.html), [report](https://lists.gnucash.org/pipermail/gnucash-user/2015-June/060740.html) |

We found no app that locks the currency once entries exist. That is our own choice.

## Technical findings

### Confirm or undo
- Offer undo where possible, and keep confirmations for serious actions ([NN/g](https://www.nngroup.com/articles/confirmation-dialog/)). Apple advises against alerts for common deletes that can be undone ([HIG](https://developer.apple.com/design/human-interface-guidelines/alerts.md)). This supports undo only for one entry, and both for replacing everything.
- A long Material message stays for 10 seconds, or longer with accessibility settings ([source](https://raw.githubusercontent.com/androidx/androidx/androidx-main/compose/material3/material3/src/commonMain/kotlin/androidx/compose/material3/SnackbarHost.kt)). Time limits have accessibility rules ([WCAG 2.2.1](https://www.w3.org/WAI/WCAG22/Understanding/timing-adjustable.html)), so ours pauses while someone points at it or focuses it.

### Safe storage
- Writes in one IndexedDB transaction all succeed or all fail, and overlapping write transactions run one at a time ([spec](https://w3c.github.io/IndexedDB/)). The records and the undo copy can therefore be saved together.
- Chrome 121 and later may report success before data reaches the disk, unless the app asks for `strict` ([Chrome](https://developer.chrome.com/blog/indexeddb-durability-mode-now-defaults-to-relaxed)).
- Two open tabs can overwrite each other. A save number, checked inside the transaction, prevents it.
- Browsers can clear a site's storage, including every copy in it ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria)). An app can ask for protected storage, but a backup file outside the browser is the only real safety net.

### Backup files on Android
- Capacitor's Android view has no download handler ([source](https://raw.githubusercontent.com/ionic-team/capacitor/main/android/capacitor/src/main/java/com/getcapacitor/Bridge.java)), and a proposed fix is still open ([PR 8202](https://github.com/ionic-team/capacitor/pull/8202)). **Save a Copy probably does nothing in today's APK, without any error.**
- The official Filesystem plugin can write to Documents. Android 11 and later need no permission; older versions do ([plugin](https://github.com/ionic-team/capacitor-filesystem)). Files there survive uninstalling ([Android](https://developer.android.com/training/data-storage)).
- The file picker works, but a JSON filter can grey out valid files ([one project's report](https://github.com/Anonymate054/fittrack-pro/pull/15)).

### Android updates
- Android refuses an update signed with a different key ([Android](https://developer.android.com/studio/publish/app-signing)). Uninstalling removes app data ([Android](https://developer.android.com/training/data-storage/app-specific)). Each GitHub build uses a new machine ([GitHub](https://docs.github.com/en/actions/concepts/runners/github-hosted-runners)), so each release very likely has a new debug key.
- The version code must go up with each release ([Android](https://developer.android.com/studio/publish/versioning)). App id and web address must stay the same, because storage belongs to them.
- Today's APK is a debug build, so its records may be readable over USB with Chrome ([remote debugging](https://developer.chrome.com/docs/devtools/remote-debugging/webviews)). That is a possible rescue if Save a Copy fails.
- Google is extending developer verification worldwide during 2027, starting with certain stores ([blog](https://developer.android.com/blog/posts/android-developer-verification-2027)†). We found no date for the Philippines. A free limited account covers up to 50 devices with no government ID check, but needs a Google payments profile with a legal name and address ([guide](https://developer.android.com/developer-verification/guides/limited-distribution)†).

### Philippine CSV files
We found no official list of column names for GCash, Maya, BPI, or BDO. Pondo's presets are therefore unproven until tried with real files.

## The gap we fill
A small, private, offline money app that assumes its copy is the only one: it never saves over records it could not read, always offers a way back from big actions, and refuses to guess about money.

## References
All sources are linked where they are used.

# Part 2: Plain wording

Researched 2026-12-24 by one researcher, from help pages and standards. The apps themselves were not opened, so their screens may differ. Research on capitals, tone and invented names is in `docs/look-and-feel-review.md` and is not repeated here.

## Questions we asked
1. What do similar apps call the same things?
2. How are dates written in Filipino English?
3. What do the accessibility rules say about field labels and the keyboard outline?

## Similar products
| Product | Money received and spent | Spending group | Spending chart | Source |
| --- | --- | --- | --- | --- |
| YNAB | Inflow, also Income on mobile | Category | Spending Breakdown | [Income](https://support.ynab.com/en_us/how-to-add-income-and-other-inflows-H1ZNjfZJi.md), [glossary](https://support.ynab.com/en_us/ynab-glossary-a-guide-BJd80SORq.md), [chart](https://support.ynab.com/en_us/spending-breakdown-H1H7YxmD0.md) |
| Actual Budget | Deposit, Payment | Category | Spending Analysis | [Custom reports](https://actualbudget.org/docs/reports/custom-reports), [reports](https://actualbudget.org/docs/reports/) |
| Goodbudget | Income, Spending | Envelope | Spending by Envelope | [2016 post](https://goodbudget.com/blog/2016/11/reports-help-you-see-where-it-all-goes/) |
| Monzo | Money in and out | Category | Spending | [Trends](https://monzo.com/help/budgeting-overdrafts-savings/trends-spending-and-balance-web) |

- YNAB, Actual Budget, Goodbudget and Money Manager say "account" for where money is held.
- No app was found that says "entry"; "transaction" is common. Pondo keeps "entry" because it is the shorter everyday word and most of the app already uses it.
- No app's name was found for how many months savings would last, so ours is a description.
- The GCash and Money Manager help pages refused to open.

## Technical findings
- Filipino English writes "Dec 24, 2026" and "December 2026" ([Unicode CLDR](https://raw.githubusercontent.com/unicode-org/cldr-json/main/cldr-json/cldr-dates-full/main/en-PH/ca-gregorian.json)).
- Hint text inside a box is "not a replacement for labels" ([W3C](https://www.w3.org/WAI/tutorials/forms/instructions/)). Fields need labels or instructions ([WCAG 3.3.2](https://www.w3.org/WAI/WCAG22/Understanding/labels-or-instructions.html)).
- The keyboard focus must be visible ([WCAG 2.4.7](https://www.w3.org/WAI/WCAG22/Understanding/focus-visible.html), level AA).

## The gap we fill
Charts and money words that a family member understands without a tour.

# Part 3: A simpler Home

Researched 2026-12-25 by one researcher, from help pages, blogs and source code. The apps were not opened. Links marked † were opened again by the main session. Evidence about too much at once is in `docs/look-and-feel-review.md` and is not repeated here.

## Questions we asked
1. What do similar apps show on their first screen, and how do they show upcoming bills?
2. Is there guidance on a Home that repeats the menu, on short "recent" lists, and on empty screens?

## Similar products
| Product | First screen | Upcoming bills there | Source |
| --- | --- | --- | --- |
| Monzo | Balances, then latest and upcoming payments, then savings pots | Grouped into one line to save space, and hidden when there are none | [Help](https://monzo.com/ie/help/using-monzo/help-home-screen)†, [blog](https://monzo.com/blog/how-we-unified-our-customers-activity-on-the-new-home-screen)† |
| Copilot | Six blocks, including spending, budgets, upcoming and net this month | A list that scrolls sideways | [Dashboard](https://help.copilot.money/en/articles/6045480-dashboard-tab-overview)† |
| Goodbudget | The envelopes themselves | Not confirmed | [Android guide](https://goodbudget.com/help/mobile-apps/get-started-android/) |
| Actual Budget, phone | The budget itself, no Home | A separate Schedules tab | [Menu code](https://raw.githubusercontent.com/actualbudget/actual/master/packages/desktop-client/src/components/mobile/MobileNavTabs.tsx) |

- One Monzo user complained that Home shows ["just 4 recent transactions"](https://community.monzo.com/t/get-to-know-your-new-home-screen/151912)†. We found no guideline for the right number.
- YNAB, PocketGuard, Money Manager and Wallet could not be checked properly: their help pages were blocked, incomplete or old.
- How these apps show a missed bill, or a new empty account, was not found.

## Technical findings
- A Home that lists all the places to go suits apps where people do one task per visit, but they must return to it each time ([NN/g](https://www.nngroup.com/articles/mobile-navigation-patterns/)†). Pondo's menu is always visible, so its five cards only repeat it.
- **Against us:** W3C advises calling out key tasks on the home page ([W3C](https://www.w3.org/TR/coga-usable/)†). Copilot has six blocks. Fewer is not proven better.
- "Totally empty states cause confusion": say what is going on and offer the next step ([NN/g](https://www.nngroup.com/articles/empty-state-interface-design/)†).

## The gap we fill
A Home that answers three questions without scrolling: what do I have, what is coming, and what did I just add.

# Part 4: Exchange rates

Researched 2026-12-25 from the services' own pages and live answers. This part supports Chapter 3, Part 5.

## Question we asked
Which free service gives today's rate for all 12 currencies, without a key, to an app that runs in the browser?

| Service | All 12 currencies | Key | Conditions | Usable from a browser |
| --- | --- | --- | --- | --- |
| [Frankfurter](https://frankfurter.dev/) | Yes, checked live | None | Credit "appreciated", not required. Answers may be kept. No quotas, but too many requests are slowed. No promise that it is always up. | Yes, checked live |
| [ExchangeRate-API, open access](https://www.exchangerate-api.com/docs/free) | Yes, checked live | None | A visible credit link is required. Once a day is enough. | Yes, checked live |
| [fawazahmed0/exchange-api](https://github.com/fawazahmed0/exchange-api) | Not checked | None seen | Run by one person | Not checked |

- Frankfurter combines rates from central banks and other official sources. They are reference rates, so a bank or remittance center will give a slightly different one.
- Asking for the rate of the larger unit gives more digits: 1 USD = 64.157 PHP, but 1 PHP = 0.015587 USD.

**Choice:** Frankfurter, with typing the rate by hand when it cannot be reached.
