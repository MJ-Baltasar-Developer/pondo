# 01 — Research & Problem Analysis

**Project:** LocalLedger  
**Author:** MJ-Baltasar-Developer  
**Phase:** Sprint 0 — Discovery & Research  
**Date:** 2026-12-22  

---

## 1. Problem Statement
Personal finance tools have drifted toward **cloud-mandatory, subscription-gated SaaS** models. For individual developers, students, and families (particularly in the Philippines), existing tools introduce four concrete failure modes:

1. **Privacy & Trust Friction**: Linking live bank or e-wallet credentials (BPI, BDO, GCash, Maya) to third-party aggregators is either unsupported or exposes sensitive financial history to external servers.
2. **Subscription Fatigue**: Paying ₱300–₱800/month just to categorize expenses defeats the purpose of budgeting.
3. **Offline Fragility**: Mobile/desktop web apps fail or lose unsaved entries on spotty connections.
4. **Portfolio & Engineering Depth Gap**: Standard "expense tracker" tutorials store prices as IEEE-754 JavaScript `number` floats (causing `0.1 + 0.2 = 0.30000000000000004` rounding errors), omit deduplication on CSV imports, and lack automated invariant testing.

---

## 2. Competitive & Architectural Landscape

| Solution Category | Strengths | Structural Gaps LocalLedger Solves |
| --- | --- | --- |
| **Cloud Budgeting SaaS** (YNAB, Monarch) | Mature envelope workflows, polished UX | High recurring subscription; US/EU bank-centric; cloud-dependent |
| **Local Spreadsheets** (Excel, Google Sheets) | Flexible, familiar | High friction on mobile/daily entry; fragile formulas; no built-in receipt/CSV parsing |
| **Plain-Text Accounting** (Ledger, Beancount, hledger) | Mathematically rigorous, 100% local, git-friendly | Steep CLI syntax barrier for non-technical family members |
| **BrannyGoose Pattern** *(Prior Work)* | Offline-first, tailored to a real human workflow, zero cloud dependency | LocalLedger adapts this proven pattern to personal/family cash flow |

---

## 3. Core Engineering Hypotheses
To ensure LocalLedger is both **genuinely useful daily** and **high-signal engineering work**, Sprint 0 establishes four falsifiable hypotheses tested across Sprints 1–3:

- **H1 (Financial Precision)**: Representing all monetary amounts as **signed integer minor units (centavos)** eliminates floating-point rounding drift across 10,000+ aggregated transactions and multi-envelope allocations.
- **H2 (Sub-5-Second Logging)**: A keyboard-first entry bar (`N` to add, `Tab`/`Enter` commit) reduces daily expense logging below 5 seconds, increasing sustained real-world usage.
- **H3 (Zero-Friction PH Imports)**: Deterministic preset parsers for **GCash, Maya, BPI, BDO**, and generic CSV with content-hash deduplication prevent duplicate entries when re-importing overlapping monthly statements.
- **H4 (Graceful Local AI)**: Keeping Sprints 1–2 100% deterministic guarantees zero-dependency reliability, while Sprint 3's optional local Ollama (`localhost:11434`) hook adds natural-language insights without breaking offline operation when Ollama is absent.

---

## 4. Target Personas
1. **Primary User (Self / Developer)**: Tracks PHP income, bills, savings runway, and tech/learning budget daily across desktop and mobile without cloud lock-in.
2. **Secondary User (Family Member)**: Needs a calm, jargon-free interface to see monthly envelopes ("Groceries", "Utilities", "Emergency Fund") and remaining budget at a glance.
