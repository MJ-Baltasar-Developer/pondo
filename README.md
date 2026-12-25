<p align="center">
  <img src="public/icon.svg" width="96" alt="Pondo's logo, a capybara coin bank">
</p>

<h1 align="center">Pondo</h1>

<p align="center">
  A free, private money app for Filipino families.<br>
  See what you have, what is coming up, and where the money went. It works without internet.
</p>

<p align="center">
  <a href="https://mj-baltasar-developer.github.io/pondo/"><b>Download page</b></a> &nbsp;|&nbsp;
  <a href="https://pondo.mjbaltasar0428.workers.dev/app"><b>Open in your browser</b></a> &nbsp;|&nbsp;
  <a href="https://mj-baltasar-developer.github.io/pondo/#new"><b>What is new</b></a>
</p>

| Light | Dark |
| :---: | :---: |
| <img src="docs/screenshots/desktop-light.png" alt="Home on a computer in light mode, with account cards, coming bills and latest entries"> | <img src="docs/screenshots/desktop-dark.png" alt="The same Home page in dark mode"> |

## Get Pondo

| Device | How |
| --- | --- |
| **Android** | [Download the APK](https://github.com/MJ-Baltasar-Developer/pondo/releases/latest/download/Pondo-Android.apk) and open it. Your phone asks you to allow installing from your browser. |
| **Windows** | [Download the app](https://github.com/MJ-Baltasar-Developer/pondo/releases/latest/download/Pondo-Windows.exe) and double-click it. If Windows shows a blue warning, choose **More info**, then **Run anyway**. |
| **iPhone, iPad** | Open [Pondo](https://pondo.mjbaltasar0428.workers.dev/app) in Safari, tap **Share**, then **Add to Home Screen**. |
| **Any other computer** | Open [Pondo](https://pondo.mjbaltasar0428.workers.dev/) in your browser. |

**Updating on Android:** use **Save a copy** in History first, then install the new version over the old one. Do not uninstall the old one, because that can erase your records. If you still have a version before 1.0.1, read the [1.0.1 notes](docs/release-notes-1.0.1.md) first.

## Your records stay with you

- There is no sign-up, no subscription and no Pondo server for your records. What you type stays on your own device.
- Pondo goes online for its newest version, for its typeface from Google Fonts, and for today's rate from [Frankfurter](https://frankfurter.dev/) when you change the currency. It never sends your records. For the rate, it sends the two currency codes.
- Each person and each device has its own records. They do not sync.
- **Save a copy** makes a file with all your records. **Restore a copy** opens it on another device.
- If a device is lost, we cannot bring its records back. Save a copy now and then, and keep the file somewhere else.
- Pondo never connects to GCash or a bank, and is not part of any of them. You type the amounts yourself.

## What it does

All pictures use sample data. Switch between light and dark with the sun and moon at the top.

### Home: what you have

Swipe the cards to see your total, or one account at a time. Below them are the next bills and paydays, and your latest entries.

| Light | Dark |
| :---: | :---: |
| <img src="docs/screenshots/home-light.png" width="260" alt="Home with the total card, in light mode"> | <img src="docs/screenshots/home-dark.png" width="260" alt="Home with the total card, in dark mode"> |

### Accounts: GCash, banks and cash

Add GCash, Maya, MariBank, BPI, BDO, Metrobank, cash on hand, or a name you type. New entries move the amount up or down. **Update amount** corrects an account, and **Move money** records a transfer or a cash withdrawal without counting it as spending.

| | Light | Dark |
| :--- | :---: | :---: |
| **One account on Home** | <img src="docs/screenshots/home-account-light.png" width="260" alt="The GCash card on Home, in light mode"> | <img src="docs/screenshots/home-account-dark.png" width="260" alt="The GCash card on Home, in dark mode"> |
| **All accounts** | <img src="docs/screenshots/accounts-light.png" width="260" alt="The list of accounts, in light mode"> | <img src="docs/screenshots/accounts-dark.png" width="260" alt="The list of accounts, in dark mode"> |

### Calendar: bills and paydays

See each day's money in, money out and bills. Tap a day to add an entry, or to schedule a bill or payday.

| Light | Dark |
| :---: | :---: |
| <img src="docs/screenshots/calendar-light.png" width="260" alt="Calendar with bills and paydays, in light mode"> | <img src="docs/screenshots/calendar-dark.png" width="260" alt="Calendar with bills and paydays, in dark mode"> |

### Charts: where the money went

See money in and out, spending by bucket and by account, money by day, and how long your money would last.

| Light | Dark |
| :---: | :---: |
| <img src="docs/screenshots/charts-light.png" width="260" alt="Charts of money in and out and spending by bucket, in light mode"> | <img src="docs/screenshots/charts-dark.png" width="260" alt="Charts of money in and out and spending by bucket, in dark mode"> |

### Buckets: monthly limits

Set a limit for food, bills, fare or a bucket of your own, and see how much is left this month.

| Light | Dark |
| :---: | :---: |
| <img src="docs/screenshots/buckets-light.png" width="260" alt="Buckets with their limits, in light mode"> | <img src="docs/screenshots/buckets-dark.png" width="260" alt="Buckets with their limits, in dark mode"> |

### History: every peso in and out

Search your entries, filter by account, and save or restore a copy. You can also bring in a CSV statement from GCash, Maya, BPI, BDO or another bank. Pondo asks when it is not sure about a file.

**Another currency:** the button with the currency sign at the top, such as ₱, changes every amount by today's rate, or by one you type. Choose from pesos, US, Singapore, Hong Kong, Australian or Canadian dollars, euros, pounds, yen, won, dirhams and riyals. Statements are read in pesos only.

| Light | Dark |
| :---: | :---: |
| <img src="docs/screenshots/history-light.png" width="260" alt="The list of entries, in light mode"> | <img src="docs/screenshots/history-dark.png" width="260" alt="The list of entries, in dark mode"> |

### Helper: coming soon

Helper is closed for now while we work on it. The page says so when you open it.

| Light | Dark |
| :---: | :---: |
| <img src="docs/screenshots/helper-light.png" width="260" alt="Helper saying it is coming soon, in light mode"> | <img src="docs/screenshots/helper-dark.png" width="260" alt="Helper saying it is coming soon, in dark mode"> |

## For developers

Pondo is built with React 19, TypeScript and Vite. The same code runs as a website that works offline, a Windows app (Electron) and an Android app (Capacitor). Records are kept in the browser's own database, IndexedDB.

You need Node.js 24, the version used for the builds.

```bash
npm ci            # Install
npm run dev       # Open http://127.0.0.1:4175
npm test          # Run all tests
npm run build     # Check types and build the website into dist/
```

| Folder | What is in it |
| --- | --- |
| `src/domain/` | Money rules: totals, accounts, statement import, dates. No screens here. |
| `src/storage/` | Saving and loading records |
| `src/components/`, `src/App.tsx` | Screens |
| `landing/` | The download page |
| `electron/`, `android-icon/`, `scripts/` | Windows and Android builds |
| `tests/` | Tests for all of the above |

**Good to know before you change something**
- Amounts are whole centavos, never decimals, so totals do not drift. The code for a currency says how many decimals it has.
- For every release, add an entry to the log in `landing/index.html` and a file in `docs/`. `tests/releaseLog.test.ts` fails if you forget.
- Do not rename the database or its keys. People would lose sight of their records.
- A push to `main` publishes the website, the download page and both apps. Work on a branch.
- To make test apps, run the workflow **Build & Release Native Pondo Apps** by hand on your branch.

<details>
<summary><b>Host your own copy on Cloudflare</b></summary>

1. Fork this repo.
2. In the Cloudflare dashboard, create an application under **Workers & Pages** and connect it to your fork.
3. Set the build command to `npm run build`. The output folder is `dist`, and `wrangler.jsonc` makes `/app` open the same page.

</details>

## How it was made

Each decision goes from research, to design, to building, to measured results.

- **Now:** [status](docs/roxas/STATUS.md), [problem](docs/roxas/01-problem.md), [related work](docs/roxas/02-related-work.md), [plan](docs/roxas/03-methodology.md), [results](docs/roxas/04-results.md), [reviews](docs/roxas/05-evaluation.md)
- **Version 1.0:** [research](docs/01-research.md), [planning](docs/02-planning-and-backlog.md), [design](docs/03-architecture-and-design.md), [method](docs/04-methodology-and-references.md), [results](docs/05-sprint-results-and-metrics.md)
- **Look and wording:** [brand guidelines](docs/brand-guidelines.md)

Pondo was first called LocalLedger. It is the first of three projects by [MJ-Baltasar-Developer](https://github.com/MJ-Baltasar-Developer), built with the BrannyGoose local-first approach:

1. **Pondo**, this app
2. **RepoAutopsy**, next: a simulator for finding faults in software and its design
3. **PixelForge**, a working title: a 2D pixel-art game that teaches engineering

The bank and wallet names belong to their companies.
