# 05 — Sprint Results, Verification & Metrics Log

This living document records **observed, verified results** at the end of every sprint — never assumptions.

---

## Sprint 0 Results — Research, Planning & Architecture
- **Date Completed:** 2026-12-22
- **Deliverables Produced:**
  - `docs/01-research.md` — Problem statement, competitive matrix, 4 falsifiable hypotheses (`H1`–`H4`).
  - `docs/02-planning-and-backlog.md` — 3-Sprint Agile release plan with prioritized stories (`S1-01`–`S3-02`).
  - `docs/03-architecture-and-design.md` — Layered pure-domain architecture, `schemaVersion: 1` types, and 4 testable invariants.
  - `docs/04-methodology-and-references.md` — Research-driven Agile SDLC loop & 5 primary technical references.
- **Decisions Locked In:**
  - Platform: Offline-First Web PWA (React + TypeScript + Vite + IndexedDB).
  - Currency & Imports: Multi-currency defaulting to **PHP (₱)**, targeting **GCash, Maya, BPI, BDO** + generic CSV in Sprint 2.
  - AI Rollout: Deterministic core in Sprints 1–2; local categorizer + optional Ollama hook in Sprint 3.

---

## Sprint 1 Results — Core Deterministic Ledger Engine
- **Date Completed:** 2026-12-22
- **Deliverables Shipped:**
  - `src/domain/money.ts` — Pure integer minor-unit parser, formatter, and safe-integer adder (PHP, USD, EUR, JPY).
  - `src/domain/ledger.ts` — Deterministic balance conservation, monthly envelope rollups, and liquid runway calculator.
  - `src/storage/db.ts` — Offline-first IndexedDB persistence (`localledger-db`) with `localStorage` fallback and `schemaVersion: 1` JSON snapshot export.
  - `src/App.tsx` — Keyboard-first Quick Entry (`N` to focus, `Enter` to save), PH default accounts (`GCash`, `Maya`, `BPI`, `BDO`, `Cash`), live envelope progress bars, and searchable ledger.
  - `tests/domain.test.ts` — Automated Vitest invariant suite.

| Metric / Check | Target | Observed | Status |
| --- | --- | --- | --- |
| TypeScript typecheck (`tsc --noEmit`) | 0 errors | 0 errors (strict mode) | **PASS** |
| Domain invariant tests (`vitest run`) | 100% pass | 8 / 8 passed (29 ms) | **PASS** |
| Production bundle (`vite build`) | Clean build | Built in 656 ms (`63.65 kB` JS gzip, `1.78 kB` CSS gzip) | **PASS** |
| Float-drift stress test (10,000 × `₱0.10`) | Exact `100000` centavos (`₱1,000.00`) | Exact `100000` centavos (`₱1,000.00`) | **PASS** |

### Sprint 1 Retrospective & Next Step
- **What Worked**: Separating `src/domain/` from React let us verify every financial invariant deterministically in 29 ms before touching the UI.
- **Ready for Sprint 2**: PH e-wallet/bank CSV importers (`GCash`, `Maya`, `BPI`, `BDO` + generic CSV) with deterministic hash deduplication, interactive Runway "what-if" slider, JSON import restore, and PWA offline service worker.


---

## Sprint 2 Results — Visual Redesign, Calendar, `/app` Mobile Shell, PH CSV Importer & Offline PWA
- **Date Completed:** 2026-12-22
- **Deliverables Shipped:**
  - **Visual & UX Overhaul**: Google I/O × Material 3 Expressive Light/Dark theme, 5-page dashboard (`Home`, `Calendar`, `Charts`, `Buckets`, `History`), dedicated `/app` mobile app shell, visual-first Home (`MoneyFlowDiagram`, `SpendingDonutChart`, `ActivityPulseChart`, `RunwayGauge` with interactive What-If savings slider).
  - **Interactive Cash-Flow Calendar**: `src/components/CashflowCalendar.tsx` with scheduled recurring bills/paydays and one-click logging into the ledger.
  - **PH CSV Importer & Deduplication**: `src/domain/csvImport.ts` + `src/components/CsvImportModal.tsx` supporting **GCash, Maya, BPI, BDO**, and generic CSV with RFC-4180 quoted-comma parsing and FNV-1a deterministic duplicate skipping.
  - **Backup Restore & Offline PWA**: Schema-validated JSON restore (`Restore a Copy`), `public/manifest.webmanifest`, `public/icon.svg`, and `public/sw.js`.

| Metric / Check | Target | Observed | Status |
| --- | --- | --- | --- |
| TypeScript typecheck (`tsc --noEmit`) | 0 errors | 0 errors (strict mode) | **PASS** |
| Domain + CSV invariant tests (`vitest run`) | 100% pass | 12 / 12 passed (32 ms) | **PASS** |
| Duplicate re-import invariant | 0 duplicates inserted | 4 / 4 duplicates skipped deterministically | **PASS** |
| Production PWA bundle (`vite build`) | Clean build | Built in 758 ms (`74.10 kB` JS gzip, `5.34 kB` CSS gzip) | **PASS** |

### Ready for Sprint 3
- **Sprint 3**: BrannyGoose Local AI Layer — editable local auto-categorizer rules + optional local **Ollama** (`http://localhost:11434`) assistant for plain-English spending Q&A and pasted receipt parsing (with graceful offline fallback when Ollama isn't running).


---

## Sprint 3 Results — Welcoming Home Hub & BrannyGoose Local AI Companion (v1.0 Complete)
- **Date Completed:** 2026-12-22
- **Deliverables Shipped:**
  - **Welcoming Home Hub**: Time-of-day friendly greeting + calm balance pill + 5 clickable visual preview cards linking to `Charts`, `Calendar`, `Buckets`, `History`, and `Helper`.
  - **BrannyGoose Offline Money Helper** (`src/domain/localHelper.ts`, `src/components/LocalHelperView.tsx`):
    - 100% offline casual text / receipt parser (`"Paid Meralco 3,250.50 via GCash"` → exact minor-unit entry).
    - Deterministic plain-English money Q&A engine (works offline with zero dependencies).
    - Optional local **Ollama** (`http://localhost:11434`) auto-detection & model selector with graceful offline fallback.
  - **Bug Caught by Automated Testing**: Sprint 3's relative-date test (`"yesterday"`) caught a UTC+8 local-vs-UTC `.toISOString()` off-by-one-day bug, resolved cleanly using `Date.UTC(...)`.

| Metric / Check | Target | Observed | Status |
| --- | --- | --- | --- |
| TypeScript typecheck (`tsc --noEmit`) | 0 errors | 0 errors (strict mode) | **PASS** |
| Full Sprint 1–3 test suite (`vitest run`) | 100% pass | 15 / 15 passed (32 ms) | **PASS** |
| Production PWA bundle (`vite build`) | Clean build | Built in 721 ms (`77.80 kB` JS gzip, `5.70 kB` CSS gzip) | **PASS** |

### Release Status: LocalLedger v1.0 Shipped ✅
All 3 Agile sprints (`Sprint 0`–`Sprint 3`) and all 4 research hypotheses (`H1`–`H4`) are implemented, tested, and verified. Ready to transition to **Phase 2: RepoAutopsy** (the engineering proving ground for **PixelForge**).
