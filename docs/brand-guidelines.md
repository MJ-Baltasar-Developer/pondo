# Pondo — Brand Guidelines

**Source of Truth:** `brand` skill + `design-system/pondo/MASTER.md`  
**Owner:** MJ-Baltasar-Developer  

## 1. Brand Essence & Voice
- **Mission:** Make personal & family money calm, visual, and 100% private on your own phone and PC.
- **Voice Pillars:** Warm, everyday, jargon-free, reassuring.
- **Say / Don't Say:**
  - Say *"What you have"*, *"Money in"*, *"Money out"*, *"Entry"*, *"Bucket"*, *"Account"*, *"Needs"*, *"Left"*, *"Save a copy"*.
  - Charts say what they show: *"Money in and out"*, *"Spending by bucket"*, *"Money by day"*, *"How long your money would last"*, *"Spending by account"*.
  - Avoid invented names such as *"Money River"* and *"Rainy-Day Battery"*, and a second word for the same thing (income, expense, transaction, envelope, wallet).
  - Avoid *"IEEE-754"*, *"IndexedDB Vault"*, *"Essential Burn Rate"*, *"JSON Schema"*.
- **Form:** sentence case, no all-capital labels. Dates read "Dec 24, 2026" and months "December 2026". Every box has a visible label, except the month picker and the small limit box. `tests/wording.test.tsx` checks this, on the app's pages, forms and messages.

## 2. Logo and mascot (`public/icon.svg`)
- **Mark:** a capybara that is also an alkansya (coin bank), with a peso coin in the slot. Flat colours only: leaf `#0A5C36`, fur `#D08A54`, mango `#FFC52E`, ink `#0A2E1D`. No gradients, shadows or extra objects.
- **Bank and wallet logos** in `src/assets/accounts/` belong to their companies. They only show where money is held. Do not redraw or recolor them, and keep card colors to a light tint.
- **Files:** `public/icon.svg` is the original. `public/pondo-logo.png`, `pondo-icon-192.png`, `pondo-icon-full.png` (phones that cut icons round) and `android-icon/foreground.png` are made from it.
- **Download page:** `landing/index.html` uses the same colours, the Gabarito typeface, and movement that people can pause. The app itself keeps the colours below for now.

## 3. Core Color Palette (Synced to Three-Layer Tokens)
- **Primary Brand Emerald:** `#059669` (Trust, Calm Growth, Mascot Anchor)
- **Action Blue:** `#1E40AF` / `#4285F4` (Primary CTAs & Active Navigation)
- **Warm Gold:** `#F59E0B` / `#FBBC04` (Bills Due & Caution Highlights)
- **Coral Alert:** `#DC2626` / `#EA4335` (Expenses & Over-Bucket Warnings)
- **Typography:** `Plus Jakarta Sans` (UI & Headings) + `JetBrains Mono` (Tabular Amounts).
