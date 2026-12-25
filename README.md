# Pondo *(formerly LocalLedger)*

> **Private, Offline-First Personal & Family Money App** for Phone (`/app`) & Desktop (`/`) — built with the **BrannyGoose** local-first DNA (`MJ-Baltasar-Developer`).

### Deploy Free on Cloudflare Pages
1. Push this repo to GitHub (`MJ-Baltasar-Developer/pondo`).
2. In **Cloudflare Dashboard → Workers & Pages → Create → Pages → Connect to Git**, pick the repo.
3. Set **Build command:** `npm run build` and **Build output directory:** `dist` (`wrangler.jsonc` makes `/app` open the same page).

### Install as an App (Phone & PC)
- **Android / Chrome / Edge (Phone or PC)**: Open the deployed URL and use the browser's own **Install** button or menu item.
- **iPhone / iPad (Safari)**: Open `/app`, tap **Share → Add to Home Screen**.
- **Works 100% Offline**: Powered by IndexedDB + Service Worker with one-click `pondo-backup-YYYY-MM-DD.json` transfer between your phone and PC.

Zero subscriptions. Zero cloud lock-in. Zero floating-point drift.  
Built for real daily use — starting with **PHP (₱)** & Philippine e-wallet/bank CSV workflows (**GCash, Maya, BPI, BDO**), with account balances that you type in yourself, with amounts in pesos only, and engineered using a **Research- & Results-Driven Agile SDLC**.

---

## Program Roadmap (3-Project Arc)
1. **LocalLedger** *(Active)* — Offline-first budgeting PWA + optional local AI layer.
2. **RepoAutopsy** *(Next)* — Production debugging & architecture simulator (proving ground).
3. **PixelForge** *(Working Title)* — 2D pixel-art engineering RPG to help developers move beyond vibe coding.

---

## SDLC Documentation (Sprint 0 Artifacts)
Every engineering decision is traced from research → design → sprint execution → measured results:

1. [01 — Research & Problem Analysis](docs/01-research.md)
2. [02 — Agile Planning & Sprint Backlog](docs/02-planning-and-backlog.md)
3. [03 — System Architecture & Design Specification](docs/03-architecture-and-design.md)
4. [04 — SDLC Methodology & References](docs/04-methodology-and-references.md)
5. [05 — Sprint Results, Verification & Metrics Log](docs/05-sprint-results-and-metrics.md)

---

## Quick Start
```bash
npm install
npm run dev       # Local development server
npm test          # Run deterministic financial math & storage tests
npm run build     # Production PWA bundle
```
