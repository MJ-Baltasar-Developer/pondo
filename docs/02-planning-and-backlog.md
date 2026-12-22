# 02 — Agile Planning & Sprint Backlog

**Methodology:** Research- & Results-Driven Agile / Scrum (1-week focused sprints)  
**Definition of Done (DoD):** Code builds cleanly (`tsc` + `vite build`), all unit/invariant tests pass (`vitest`), offline persistence verified, and measurable sprint outcomes logged in [05-sprint-results-and-metrics.md](05-sprint-results-and-metrics.md).

---

## Release Plan Overview

| Sprint | Theme | Core Deliverable | Status |
| --- | --- | --- | --- |
| **Sprint 0** | Research, Planning & Architecture | SDLC docs (`01`–`05`), data schema, invariant spec, repo scaffold | **Done** |
| **Sprint 1** | Core Deterministic Ledger Engine | Integer-centavo math engine, envelope budgeting, IndexedDB store, keyboard-first UI, Vitest suite | **Done** |
| **Sprint 2** | PH CSV Importers, Runway & PWA | GCash/Maya/BPI/BDO + generic CSV parsers with hash deduplication, Runway & burn-rate dashboard, JSON backup/restore, offline PWA | **Done** |
| **Sprint 3** | BrannyGoose Local AI Layer | Deterministic local auto-categorizer rules + optional `localhost:11434` (Ollama) financial Q&A & receipt parsing with graceful offline fallback | **Done** |

---

## Sprint 1 Backlog (Deterministic Core)

| ID | User Story | Acceptance Criteria | Priority |
| --- | --- | --- | --- |
| **S1-01** | As a user, I want all money stored as exact integer minor units (centavos) so balances never suffer floating-point drift. | `parseToMinorUnits("1250.50") === 125050`; `formatMinorUnits(125050, "PHP") === "₱1,250.50"`; 100% unit test coverage on edge cases (negatives, commas, rounding). | P0 |
| **S1-02** | As a user, I want to log income and expenses in under 5 seconds using keyboard shortcuts. | Press `N` to focus quick-add; enter amount, merchant/note, category envelope, account, and type; `Enter` commits immediately to local storage. | P0 |
| **S1-03** | As a user, I want monthly budget envelopes (Essentials, Bills, Savings, Wants) with live progress bars and over-budget warnings. | Each envelope computes `allocated - spent` in integer minor units; displays percentage used and remaining amount accurately. | P0 |
| **S1-04** | As a user, I want all data persisted locally in IndexedDB so refreshing or going offline never loses my ledger. | Transactions, envelopes, and settings survive full page reload; includes seed sample data toggle for instant exploration + "Clear All" reset. | P0 |
| **S1-05** | As a user, I want multi-currency display support defaulting to PHP (₱) with USD/EUR/JPY options. | Currency switcher updates formatting cleanly without mutating underlying minor-unit amounts. | P1 |

---

## Sprint 2 Backlog (PH CSV Imports, Runway & Offline PWA)

| ID | User Story | Acceptance Criteria |
| --- | --- | --- |
| **S2-01** | Import CSV exports from **GCash, Maya, BPI, BDO**, or any generic CSV with column mapping preview. | Parser normalizes dates, debit/credit signs, and currency symbols; shows preview before commit. |
| **S2-02** | Prevent duplicate transactions when re-importing overlapping statements. | Deterministic SHA-256 / FNV-1a fingerprint on `(date, amountMinor, normalizedDescription, account)` skips already-imported rows and reports skipped count. |
| **S2-03** | Live **"Months of Runway"** & Burn-Rate calculator. | Computes `liquidSavings / avgMonthlyEssentialBurn` with interactive "What-if" expense slider. |
| **S2-04** | One-click JSON export/import backup + PWA installability. | Full schema-versioned JSON snapshot download & restore; Web App Manifest + offline Service Worker. |

---

## Sprint 3 Backlog (BrannyGoose Local AI Layer)

| ID | User Story | Acceptance Criteria |
| --- | --- | --- |
| **S3-01** | Offline rule-based auto-categorizer (works with zero AI setup). | Keyword & merchant regex rules (e.g., `MERALCO` → Utilities, `GRAB` → Transport, `JOLLIBEE` → Food) auto-tag imported rows locally. |
| **S3-02** | Optional local Ollama connector (`http://localhost:11434`). | Health-check badge detects local Ollama; lets user ask privacy-safe questions over their monthly summary or parse raw receipt text into structured JSON; degrades gracefully when offline/absent. |
