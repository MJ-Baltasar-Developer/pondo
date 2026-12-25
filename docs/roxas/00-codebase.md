# Codebase map: Pondo

Mapped at commit: 93bac13, 2026-12-24
Focus: whole project. From reading; only the checks marked below were run.

## What it is
An offline-first personal and family budgeting app (PHP first; also USD, EUR, JPY). React 19 + TypeScript + Vite, no backend. Ships as a PWA, a Windows portable exe (Electron) and an Android APK (Capacitor). Formerly "LocalLedger".

## Run it
| Goal | Command | Checked |
| --- | --- | --- |
| Install | `npm ci` | not run |
| Dev server (127.0.0.1:4175) | `npm run dev` | not run |
| Tests (Vitest) | `npm test` | verified 2026-12-24: 15 of 15 pass |
| Type check + web build | `npm run build` | not run |
| Desktop build | `npm run build:desktop` (needs `electron`, `electron-builder`, not in `package.json`) | not run |
| Mobile web build | `npm run build:mobile-web` (APK steps only in `release-apps.yml`) | not run |

Needs: Node 22 (as in CI). No environment variables found in the files read. Optional Ollama at `localhost:11434`; Java 21 for the APK.

## How it fits together
`src/main.tsx` registers `public/sw.js` (production only) and renders `src/App.tsx`. `App` holds all state and picks landing, mobile (`/app`) or desktop (`/`) from the path, with no router library (`App.tsx:102`). It loads state from IndexedDB, or seeds sample data (`App.tsx:261`), and saves the whole state on every change (`App.tsx:281`). `computeLedgerSummary` derives totals, which the components display.

## Where things are
| Area | Path | What it does |
| --- | --- | --- |
| Domain | `src/domain/` | money, ledger totals, CSV import, offline text parser and Q&A, Ollama calls, defaults, types |
| Accounts | `src/domain/accounts.ts`, `src/components/Account*.tsx` | balances from an entered amount, moved money, the swipe cards (added in 1.1.0) |
| Storage | `src/storage/db.ts` | one IndexedDB record; localStorage fallback; backup snapshot |
| UI | `src/App.tsx`, `src/components/` | screens, forms, charts; `Pondo3DShowcase` uses three.js |
| Styles | `src/index.css` | all app styling, light and dark |
| Tests | `tests/domain.test.ts` | domain only; no UI or storage tests seen |
| Shells | `electron/main.cjs`, `capacitor.config.json`, `electron-builder.json` | native wrappers |
| Marketing | `landing/index.html` | separate static page on GitHub Pages; not `LandingPage.tsx` |
| CI | `.github/workflows/` | `ci.yml` test+build; `pages.yml` landing; `release-apps.yml` exe+apk |

## Read these first
1. `src/domain/types.ts` and `src/domain/money.ts`
2. `src/App.tsx` (about 1300 lines: state, routing, most screens)
3. `src/storage/db.ts`

## Rules here
- Money is integer minor units; parse with `parseToMinorUnits`, show with `formatMinorUnits` (`money.ts:20`, `:57`).
- `src/domain/` has no React or DOM UI imports (`docs/03-architecture-and-design.md` §1). It does use `crypto` and `fetch`, so "pure" is not absolute.
- Domain behaviour gets a Vitest case (`tests/domain.test.ts`).
- Strict TypeScript with unused locals and parameters as errors (`tsconfig.json`).
- UI wording is plain and friendly (`docs/brand-guidelines.md` §1).
- Commits use `feat:` / `fix:` prefixes.

## Careful
**Do not rename** `localledger-db`, `ledger-v1`, `localledger-theme`, `localledger-fallback-v1` (`db.ts:3-7`): existing users would lose sight of their data.

Likely bugs, found by reading, not reproduced:
- Editing a bucket limit in JPY pre-fills `limit / 100` (`App.tsx:742`); saving unchanged makes it 100 times smaller.
- Generic CSV columns are matched by substring (`csvImport.ts:127`, `:182`). `'in'` matches "Posting Date" or "Running Balance", so it can be read as the credit column.
- Slash dates are always read as MM/DD (`csvImport.ts:92`).

Data and release risks:
- "Start Fresh" and "Try Sample Data" overwrite data with no confirmation (`App.tsx:420-428`).
- A failed IndexedDB read with no fallback copy seeds sample data, which the next save may write over real data (`db.ts:40-46`, `App.tsx:270`).
- Restore checks only the version and two arrays, not each entry (`App.tsx:393`).
- Switching currency relabels stored amounts without converting them.
- Fixed on `fix/safe-records`: the service worker fetches the newest page when online and uses its saved copy only offline or after 4 seconds.
- Every push to `main` republishes the `latest` release (`release-apps.yml:5`, `:74`) and installs unpinned Electron and Capacitor (`:21`, `:41-42`).
- The APK is a debug build (`:59`). Guess: each CI run signs with a new key, so updates would need an uninstall, which erases data.

Outdated or mismatched docs:
- `docs/03` uses the old name and lists only part of the files.
- `docs/brand-guidelines.md` cites `design-system/pondo/MASTER.md`, which was not found.
- `build:offline-zip` writes into `landing/downloads/`, but no link to the zip was seen.

## Unknown
- Does the build pass at this commit? Run `npm run build`. Tests and `npx tsc --noEmit` pass.
- Is the Cloudflare deployment live and what branch feeds it? Owner's Cloudflare dashboard.
- Does Ollama accept calls from the deployed origin, or block them (CORS)? Try it.
- Not read closely: most chart components, `LandingPage.tsx`, `TutorialOverlay.tsx`, `index.css`, `docs/01`, `02`, `04`.
