# 04 — SDLC Methodology & References

## 1. SDLC Methodology: Research- & Results-Driven Agile
Adapted from the engineering discipline of `MJ-Baltasar-Developer`'s **offline-ai-companion (BrannyGoose)** project, LocalLedger follows a **5-stage iterative Agile loop**:

```
Research & Problem Framing  ──▶  Sprint Planning & Backlog
            ▲                               │
            │                               ▼
  Measured Sprint Results   ◀──  Architecture & Implementation
                                            │
                                            ▼
                                Automated Invariant Verification
```

### Why This Methodology Matters (Anti-Vibe-Coding Discipline)
- **No Unverified Code**: Every sprint starts with written acceptance criteria (`02-planning-and-backlog.md`) and ends with executed automated tests and observed metrics (`05-sprint-results-and-metrics.md`).
- **Small Vertical Slices**: Each sprint ships a usable, offline-capable increment rather than half-finished features.
- **Explicit Trade-Off Logging**: When we choose IndexedDB over native SQLite, or integer centavos over `BigInt`, we document *why* and what triggers a future migration.

---

## 2. Authoritative Technical References

1. **Fowler, M. (2002).** *Patterns of Enterprise Application Architecture* — **Money Pattern** (pp. 488–495). Addison-Wesley.  
   *Application*: Grounds LocalLedger's strict integer minor-unit (`amountMinor`) representation to eliminate IEEE-754 floating-point drift in financial totals.
2. **Kleppmann, M., Wiggins, A., van Hardenberg, P., & McGranaghan, M. (2019).** *Local-First Software: You Own Your Data, in spite of the Cloud.* Proceedings of the 2019 ACM SIGPLAN International Symposium on New Ideas, New Paradigms, and Reflections on Programming and Software (Onward! 2019), pp. 154–178.  
   *Application*: Defines the seven ideals of local-first software (fast UI, offline operation, user ownership, longevity) that directly extend the BrannyGoose offline philosophy.
3. **Schwaber, K., & Sutherland, J. (2020).** *The Scrum Guide: The Definitive Guide to Scrum.*  
   *Application*: Structures our time-boxed Sprints (0–3), Product Backlog, Definition of Done, and empirical inspection/adaptation cycle.
4. **W3C (2023).** *Indexed Database API 3.0* & *Web App Manifest Specification.* World Wide Web Consortium.  
   *Application*: Standards-based local persistence and offline-installable PWA architecture without vendor lock-in.
5. **IEEE Standard 754-2019.** *IEEE Standard for Floating-Point Arithmetic.*  
   *Application*: Technical basis for why binary floating-point numbers cannot represent base-10 fractions like `0.10` or `0.20` exactly, motivating our integer-centavo invariant tests.
