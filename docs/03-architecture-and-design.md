# 03 — System Architecture & Design Specification

**Project:** LocalLedger  
**Architecture Style:** Local-First Layered Web Application (Pure Domain Core + IndexedDB Persistence + Reactive UI)

---

## 1. Architectural Principles (Anti-Vibe-Coding Guardrails)
1. **Strict Separation of Domain & UI**: All financial arithmetic, ledger aggregation, envelope calculations, and CSV parsing live in pure TypeScript modules under `src/domain/` with **zero React or DOM imports**. This guarantees 100% deterministic unit testing.
2. **Integer Minor-Unit Money Representation**: Following Martin Fowler's *Money* pattern, every monetary value is stored as a signed integer in minor units (`amountMinor: number`, e.g., `₱1,250.50` = `125050` centavos). Floating-point arithmetic is prohibited in domain logic.
3. **Local-First Single Source of Truth**: Browser IndexedDB (`localledger-db`) is the authoritative store. No backend server, no telemetry, no third-party auth.
4. **Schema-Versioned Snapshots**: Every backup JSON includes `{ schemaVersion: 1, exportedAt, ... }` so future migrations remain backward-compatible.

---

## 2. Module Architecture

```
localledger/
├── docs/                          # Sprint 0–3 SDLC research, design & results
├── src/
│   ├── domain/                    # Pure TypeScript (100% unit-tested, zero UI deps)
│   │   ├── money.ts               # Integer minor-unit parsing, arithmetic & formatting
│   │   ├── types.ts               # Core entities: Transaction, Envelope, LedgerSummary
│   │   ├── ledger.ts              # Balance, monthly net, envelope rollups, runway math
│   │   └── defaults.ts            # Default PHP envelopes & starter demo dataset
│   ├── storage/
│   │   └── db.ts                  # IndexedDB wrapper with localStorage fallback
│   ├── components/                # Clean, focused React UI components
│   │   ├── SummaryStrip.tsx       # Net Balance, Monthly Income, Expenses, Runway
│   │   ├── QuickAddForm.tsx       # Sub-5-second keyboard-first transaction entry
│   │   ├── EnvelopeBoard.tsx      # Budget envelope allocation & progress bars
│   │   └── TransactionTable.tsx   # Filterable ledger with delete & search
│   ├── App.tsx                    # Top-level state orchestration & keyboard shortcuts
│   ├── main.tsx                   # App entry
│   └── index.css                  # Tactile, high-contrast financial studio styling
└── tests/
    └── domain.test.ts             # Vitest invariant & edge-case verification suite
```

---

## 3. Core Data Schema (`schemaVersion: 1`)

### `Transaction`
```ts
export type TransactionType = 'income' | 'expense';
export type CurrencyCode = 'PHP' | 'USD' | 'EUR' | 'JPY';

export interface Transaction {
  id: string;
  date: string;           // ISO YYYY-MM-DD
  type: TransactionType;
  amountMinor: number;    // Positive integer in minor units (centavos/cents)
  currency: CurrencyCode;
  envelopeId: string;     // Links to Envelope.id (or 'income')
  account: string;        // e.g., 'Cash', 'GCash', 'Maya', 'BPI', 'BDO'
  merchant: string;       // Short description
  notes?: string;
  fingerprint?: string;   // Deterministic hash for Sprint 2 CSV deduplication
  createdAt: string;      // ISO timestamp
}
```

### `Envelope`
```ts
export interface Envelope {
  id: string;
  name: string;           // e.g., 'Food & Groceries', 'Bills & Utilities'
  monthlyLimitMinor: number;
  color: string;          // Visual accent token
  isEssential: boolean;   // Used for Months-of-Runway burn-rate calculation
}
```

---

## 4. Key Domain Invariants (Verified Automatically in Vitest)
1. **Zero Float Drift**: Summing `N` parsed decimal strings (`"0.10"`, `"0.20"`, etc.) always equals exact integer minor units (`30`, never `30.000000000000004`).
2. **Conservation of Balance**: `netBalanceMinor === totalIncomeMinor - totalExpenseMinor` across all transactions.
3. **Envelope Accounting**: For any month `YYYY-MM`, `envelope.remainingMinor === envelope.monthlyLimitMinor - envelope.spentMinor`.
4. **Runway Safety**: When `monthlyEssentialBurnMinor === 0`, runway gracefully returns `null` (infinite / no burn recorded) rather than `Infinity` or `NaN`.
