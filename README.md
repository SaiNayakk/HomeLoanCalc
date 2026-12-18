# HomeLoanCalc

An Indian home-loan EMI, prepayment, and tax-benefit calculator built with React 19, TypeScript, and Vite.

**Live:** [loancalc-saiworks.nncs.in](https://loancalc-saiworks.nncs.in)

## Tech Stack

- **React 19** + **TypeScript** — only `react` and `react-dom` are runtime dependencies
- **Vite** + **vite-plugin-pwa** — build tooling and offline PWA support (Workbox)
- **Hand-written CSS** ([src/styles.css](src/styles.css)) — custom light/dark theme variables (`tailwindcss`, `postcss`, and `autoprefixer` are present in `devDependencies`, while app styling is authored directly in `src/styles.css`)
- **Hand-written SVG charts** ([src/ui/Chart.tsx](src/ui/Chart.tsx)) — no charting library runtime dependency
- **Vitest** + **ESLint** — unit testing and linting

## Features

### Loan Inputs & Live Controls
- **Loan amount, rate, tenure, first EMI month, and optional processing fee** — live recalculation as values change, with quick presets for amount (`25 L`, `50 L`, `75 L`, `1 Cr`) and tenure (`10 y`–`30 y`)
- **Indian digit grouping & deferred commit** — inputs format numbers in Indian numbering (`12,34,567`) while preserving caret position and deferring invalid mid-typing drafts until settled or committed

### 01 · EMI Summary & Baseline Comparison
- **Monthly EMI & interest breakdown** — displays monthly EMI, total interest, interest share vs. principal, payoff month/year, principal-vs-interest split bar, and itemized ledger (including processing fee and prepayments)
- **Pin as baseline** — pins the current loan configuration as a baseline and compares it side-by-side against **Plan B** across monthly EMI, total interest, tenure, and payoff date
- **Rate-hike EMI protection** — notifies when a floating-rate increase causes the EMI to fall short of monthly interest and raises the EMI to keep principal amortizing

### 02 · Principal vs. Interest Flow
- **Hand-written SVG amortization chart** — stacked yearly bars for principal (regular + prepaid) vs. interest alongside the remaining balance curve (and an optional dashed comparison curve for the base or pinned baseline plan)
- **Inflection-year marker** — marks and summarizes the first loan year in which total principal paid exceeds interest paid
- **Accessible tooltips** — hover, click, or use `ArrowLeft` / `ArrowRight` / `Enter` / `Escape` on year columns to inspect yearly Principal, Prepaid, Interest, and Balance after

### 03 · Prepayments & Debt-Free Target Solver
- **Recurring extra payments** — configure extra amount, frequency (`Every month`, `Every 3 months`, `Every 6 months`, `Once a year`), and starting month
- **One-time lump sum** — schedule a lump-sum prepayment in a chosen month
- **EMI step-up** — automatically raise EMI by a percentage every 1–10 years as income grows
- **Savings & per-rupee impact** — shows total interest saved, months saved, interest saved per rupee prepaid, and a one-click `₹5,000/month` example
- **Debt-free target-year solver** — binary-searches for the smallest whole-rupee recurring prepayment at the chosen frequency to close the loan by a target year, with quick year chips and one-click **Apply to plan**

### 04 · Floating-Rate Changes
- **Multiple rate-change events** — add dated rate adjustments (`YYYY-MM`)
- **Keep EMI vs. Keep tenure** — switch between `reduce-tenure` (keep EMI, finish earlier/later) and `reduce-emi` (recompute EMI for remaining tenure)

### 05 · Income Tax Benefits
- **Old vs. New regime** — evaluates self-occupied home-loan deductions across Indian financial years (`Apr–Mar`)
- **Section 24(b) & Section 80C** — models ₹2,00,000/year interest deduction and ₹1,50,000/year principal limit per borrower (accounting for existing 80C usage, 1 or 2 joint borrowers, 5%/20%/30% slab, and 4% health & education cess) with an expandable year-by-year table

### 06 · Year-by-Year Schedule
- **Expandable amortization table** — click or keyboard-activate any year row to inspect its months
- **Export** — **Download CSV** (`home-loan-schedule-YYYY-MM.csv`) and print-friendly stylesheet (**Print**)

### 07 · Before You Apply & 08 · FAQ
- **How much can I borrow?** — estimates maximum loan eligibility from take-home pay, existing EMIs, interest rate, tenure, and 40%/50%/60% FOIR
- **Rent or buy?** — compares net wealth over the tenure when both buyer and renter spend the same monthly amount and invest the difference (plus the renter investing down payment and stamp duty/registration costs)
- **Should I switch lenders?** — balance-transfer check comparing keep-EMI vs keep-tenure, interest saved net of switching costs, break-even month, and a worth it / marginal / not worth it verdict
- **FAQ** — collapsible answers covering EMI math, sample loan sizes, tenure trade-offs, prepayments, tax regimes, and rate-change options

### Sharing, Theme, Mobile & PWA
- **Shareable URL state** — syncs plan state to query params (`?a=...&r=...&y=...&s=...`) with a **Share** button and backwards compatibility for legacy `?p=&r=&t=&adv=` and `?state=` URLs
- **Dark / light mode** — persisted to `localStorage`, defaulting to `prefers-color-scheme`
- **Mobile EMI dock** — sticky bottom bar on smaller screens showing monthly EMI, tenure, a baseline interest-savings pill, and an **Edit loan** scroll-to-top button
- **PWA** — installable manifest and Workbox precaching via `vite-plugin-pwa`

## Project Structure

```text
.
├── .github/workflows/ci.yml   # GitHub Actions CI pipeline
├── index.html                 # HTML entry, SEO/structured metadata, early theme script
├── package.json               # Scripts and dependencies
├── serve.py                   # Lightweight Python static server for dist/ (SPA fallback & cache headers)
├── vite.config.ts             # Vite + VitePWA configuration
├── public/                    # Static icons, OG image, robots.txt, sitemap.xml
└── src/
    ├── App.tsx                # Root app shell, URL state sync, theme toggle, mobile dock
    ├── main.tsx               # React entry point
    ├── styles.css             # Hand-written light/dark styles and print rules
    ├── engine/
    │   ├── amortization.ts    # Core amortization schedule and loan summary helpers
    │   ├── calculator.ts      # EMI formula and monthly interest/principal helpers
    │   ├── prepayment.ts      # Legacy/compatibility prepayment, variable-rate, step-up & refinance helpers
    │   ├── simulate.ts        # Unified month-by-month simulation engine
    │   ├── solver.ts          # Binary-search target-year prepayment solver
    │   ├── tax.ts             # Financial-year Section 24(b) & 80C tax benefit estimator
    │   ├── transfer.ts        # Balance-transfer (switch lenders) calculator
    │   ├── types.ts           # Shared engine types
    │   ├── index.ts           # Public engine exports
    │   ├── engine.test.ts     # Simulation, edge-case, and tax tests
    │   ├── simulate.test.ts   # Simulation and refinance edge cases
    │   ├── solver.test.ts     # Target-year solver tests
    │   ├── tax.test.ts        # Tax regime, caps and financial-year splitting
    │   └── transfer.test.ts   # Balance-transfer tests
    ├── lib/
    │   ├── format.ts          # Indian currency/unit formatting and date helpers
    │   ├── format.test.ts     # Formatting tests
    │   ├── inputs.ts          # Indian digit grouping, caret mapping, deferred commit helpers
    │   ├── inputs.test.ts     # Input formatting and deferred commit tests
    │   ├── plan.ts            # State-to-simulation adapter and baseline comparison helper
    │   ├── plan.test.ts       # Plan comparison tests
    │   ├── state.ts           # Shareable URL query-string serialization & legacy parser
    │   ├── state.test.ts      # URL state round-trip tests
    │   ├── years.ts           # Loan-year aggregation and inflection-year detection
    │   └── years.test.ts      # Year grouping and inflection-year tests
    └── ui/
        ├── Chart.tsx          # Responsive SVG bar + balance chart with inflection marker
        ├── Field.tsx          # Slider/numeric fields, Indian MoneyInput, Mini inputs, Toggle
        ├── Sections.tsx       # Sections 01–06 (Summary, Flow, PayOff, Rates, Tax, Schedule)
        ├── Tools.tsx          # Sections 07–08 (Eligibility, Rent vs Buy, Switch lenders, FAQ)
        └── ui.test.tsx        # Tabs and schedule markup tests
```

## Getting Started

Install dependencies and start the development server:

```bash
npm ci
npm run dev
```

Available scripts in `package.json`:

| Script | Command | Description |
| --- | --- | --- |
| `npm run dev` | `vite` | Start the local Vite dev server |
| `npm run build` | `tsc -b && vite build` | Type-check with TypeScript project references and build `dist/` |
| `npm run lint` | `eslint .` | Run ESLint across the repository |
| `npm test` | `vitest run` | Run the Vitest unit test suite |
| `npm run preview` | `vite preview` | Preview the production build locally |

You can also serve the built `dist/` directory with Python standard library only (useful on constrained hosts):

```bash
python3 serve.py   # listens on 127.0.0.1:5173 (override with PORT=...)
```

## CI

Continuous integration is configured in [.github/workflows/ci.yml](.github/workflows/ci.yml). It runs on every pull request and push to `main` on `ubuntu-latest` with Node.js 22 (with `npm` caching and per-ref concurrency cancellation) and executes:

1. `npm ci`
2. `npm run lint`
3. `npx tsc -b`
4. `npm test`
5. `npm run build`
