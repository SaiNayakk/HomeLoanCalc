# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.1.1] - 2026-12-27

### Changed
- **Faster recalculation:** The calculations behind each input change now take about 0.5 ms instead of 7 to 22 ms. Prepayment dates are resolved once per simulation instead of every month, the target-year solver tests candidates without building full schedules, and tax years are grouped without creating dates. Results are unchanged.
- **Faster page updates:** A slider step, including layout, takes about a third of the time. The tools and FAQ no longer re-render when the loan changes, and off-screen sections skip layout.

## [2.1.0] - 2026-12-18

### Added
- **"Should I switch lenders?" tool (PR #5):** A third "Before you apply" tab that checks a home-loan balance transfer. It compares keeping the same EMI (finish earlier) with keeping the tenure (lower EMI), shows interest saved net of switching costs and the break-even month, and gives a verdict: marginal under ₹50,000 net or beyond 24 months to break even (`src/engine/transfer.ts`, `src/engine/transfer.test.ts`, `src/ui/Tools.tsx`).
- **Keyboard-accessible tool tabs (PR #5, #6):** The tool tabs follow the WAI-ARIA tabs pattern: linked tab panel, roving tab stop, and Left/Right/Home/End keys.
- **Wider test coverage (PR #6):** New tests for tax benefits, money formatting, simulation edge cases, refinancing, schedule year grouping and the tabs/schedule markup (`src/engine/tax.test.ts`, `src/lib/format.test.ts`, `src/engine/simulate.test.ts`, `src/ui/ui.test.tsx`).
- **Baseline comparison (PR #3):** Added "Pin as baseline" in the EMI summary to compare a pinned loan plan against Plan B across monthly EMI, total interest, tenure, and payoff date, along with a dashed baseline balance curve in the chart (`src/lib/plan.ts`, `src/ui/Sections.tsx`, `src/ui/Chart.tsx`).
- **Debt-free target-year solver (PR #3):** Added `solvePrepaymentForTargetYear` in the engine and the target-year solver UI (preset year chips, frequency selector, and one-click "Apply to plan") (`src/engine/solver.ts`, `src/engine/solver.test.ts`, `src/ui/Sections.tsx`).
- **Chart inflection-year marker (PR #3):** Added `findInflectionYear` helper and chart marker/callout highlighting the first loan year where principal and prepayments exceed interest (`src/lib/years.ts`, `src/lib/years.test.ts`, `src/ui/Chart.tsx`).
- **Mobile EMI dock savings pill (PR #3):** Added a live savings/cost badge to the sticky mobile EMI dock comparing the current plan against the pinned or base plan (`src/App.tsx`, `src/styles.css`).
- **Deferred Indian numeric input helpers (PR #2):** Added `formatIndianDigits`, `formatIndianWithCaret`, `parseNumericDraft`, and `createDeferredCommit`, plus `MoneyInput` for caret-preserving Indian digit grouping and debounced validation across secondary fields (`src/lib/inputs.ts`, `src/lib/inputs.test.ts`, `src/ui/Field.tsx`).

### Fixed
- **Dates shifting a month west of UTC (PR #6):** `YYYY-MM` and `YYYY-MM-DD` dates are now parsed in local time, so tax years, lump-sum and rate-change months no longer move back a month in negative UTC offsets.
- **Refinance schedule off by one (PR #6):** `calculateRefinance` no longer drops the refinance month and now totals extra payments.
- **Negative money formatting (PR #6):** Negative amounts show as `−₹500` instead of `₹-500`, and tiny negatives no longer show as `₹-0`.
- **Schedule months (PR #6):** Each expanded schedule year now lists exactly the months summed in that year's row.
- **Chart initial render flash (PR #2):** Measured chart container width in `useLayoutEffect` and deferred SVG rendering until measured so the chart no longer flashes at fallback width on mount (`src/ui/Chart.tsx`).
- **Input formatting and validation (PR #2):** Applied Indian comma grouping to secondary `Mini` money inputs and processing fees, and avoided prematurely clamping partial numeric drafts mid-typing (`src/ui/Field.tsx`, `src/ui/Tools.tsx`, `src/App.tsx`).
- **Accessibility and keyboard navigation (PR #2):** Added `role="button"`, `aria-label`, and `ArrowLeft`/`ArrowRight`/`Enter`/`Escape` keyboard support on chart year bars; added dedicated accessible toggle buttons (`row-btn`) for expandable schedule years; managed `tabIndex` and `prefers-reduced-motion` scrolling on the mobile dock (`src/ui/Chart.tsx`, `src/ui/Sections.tsx`, `src/App.tsx`).
- **Mobile layout and viewport sizing (PR #2):** Added `viewport-fit=cover`, safe-area bottom padding for the mobile dock, responsive wrapping for rate-change rows, and overflow guards across grid/table containers (`index.html`, `src/styles.css`).

## [2.0.0] - 2026-09-29

### Added
- **Unified simulation engine (PR #1):** Added `simulate()` supporting recurring prepayments, one-time lump sums, floating-rate changes (`reduce-tenure` and `reduce-emi`), EMI step-ups, and automatic EMI raising when rate hikes exceed monthly interest (`src/engine/simulate.ts`).
- **Income-tax benefit estimator (PR #1):** Added `taxBenefits()` per April–March financial year supporting old vs. new regimes, Section 24(b) and Section 80C limits, joint borrowers, and 4% cess (`src/engine/tax.ts`).
- **Lightweight hand-written UI (PR #1):** Rebuilt the interface around `src/App.tsx`, `src/ui/Chart.tsx`, `src/ui/Field.tsx`, `src/ui/Sections.tsx`, `src/ui/Tools.tsx`, and `src/styles.css` with zero MUI/Recharts runtime dependencies, dark/light theme support, CSV export, print styles, eligibility & rent-vs-buy tools, FAQ, and mobile EMI dock.
- **Shareable URL state (PR #1):** Added short query-string serialization (`?a=...&r=...&y=...&s=...`) with backwards compatibility for legacy `?p=&r=&t=&adv=` and `?state=` URLs (`src/lib/state.ts`).
- **Testing, PWA, CI, and static hosting (PR #1):** Added Vitest unit tests (`src/engine/engine.test.ts`, `src/lib/state.test.ts`), `vite-plugin-pwa` offline caching, `serve.py` for lightweight `dist/` hosting, and `.github/workflows/ci.yml` (`npm ci`, lint, `tsc -b`, test, build).

### Removed
- Removed MUI, Recharts, and the legacy `src/components/*` component tree in favor of the hand-written UI and SVG chart (`PR #1`).
