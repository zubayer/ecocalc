# EcoCalc Studio

A free engineering economics workspace for students, instructors and practising engineers. It calculates, explains, visualizes, compares, validates and decides, using Newnan-style compound-interest factor methods first and cross-checking every present-worth solution with independent methods.

Everything runs in the browser. Nothing you type is sent anywhere, and no account, paid database or AI service is needed.

**Live:** https://ecocalc-jkqo.vercel.app · The original single-page v1 calculator is preserved at `/legacy.html`.

## What's in it

| Workspace | Route | What it does |
|---|---|---|
| Home | `/` | Quick start, example, recent projects |
| Universal Problem Solver | `/solver` | Paste a word problem → rule-based extraction with evidence → confirm/correct values → deterministic solution (factor, direct, period-by-period and spreadsheet methods, cross-checked) |
| Calculator Library | `/calculators`, `/calculators/:id` | 45 schema-driven calculators across 11 topics |
| Cash Flow Studio | `/cashflow` | Multiple transactions per period by category, generators (uniform, arithmetic, geometric), templates, bulk paste, CSV import, editable diagram, PW/AW/FW/IRR/MIRR/payback, charts, Excel export with formulas |
| Alternative Comparison | `/compare` | Mutually exclusive (AW, PW-LCM, coterminated study period), incremental IRR, incremental explorer (Fisher intersection), independent projects, capital rationing with exclusive groups, incremental B/C |
| Formula & Factor Lab | `/factors` | Formula finder (given/find → factor), generated factor tables (CSV/Excel), interpolation with exact-vs-approximate error, P–F–A–G relationship map |
| Tax, Depreciation & Inflation | `/tax` | SL, DB, DDB, SYD, MACRS comparison; ATCF with disposal gain/loss and working capital; **combined after-tax + inflation + loan model** (escalating revenue and O&M, depreciation fixed in actual dollars, deductible loan interest, real vs actual check, financing and inflation effects); actual vs real dollars; economic service life; defender vs challenger |
| Risk & Decision Lab | `/risk` | Tornado, spider plot, two-way heatmap, break-even, Monte Carlo (seeded, histogram + CDF, P(PW < 0)), scenarios, decision trees |
| Academy | `/academy` | 19 concept pages (definition → analogy → formula → example → simulator → practice), 12 “commonly confused” comparisons, 50-term dictionary |
| Practice Center | `/practice` | 11 randomized problem generators (beginner → advanced), hints, timed mode, concept MCQs, progress and mistake history. Wrong answers are matched against common mistakes |
| Industrial Case Studies | `/cases` | 16 editable, clearly hypothetical industrial cases with sensitivity and decision interpretation |
| Saved Projects | `/projects` | Local-first (IndexedDB): save, rename, folder, duplicate, history, import/export JSON |
| Export & Reports | `/export` | Printable report (save as PDF), Excel with live formulas, CSV, JSON, plain-text solution sheet, LaTeX equations; PNG export on every chart |

Explanation modes (top bar): **Quick**, **Learning**, **Professional** (assumptions, limitations, spreadsheet formulas) and **Exam** (compact handwritten-style solution).

## Calculator inventory

- **Time value of money (16):** P/F, F/P, P/A, A/P, F/A, A/F, arithmetic and geometric gradients, deferred annuity, annuity due, perpetuity, capitalized cost, unknown n and i (single payment and uniform series)
- **Interest (6):** simple vs compound, nominal ↔ effective (including continuous), rate per payment period, amortization schedule, remaining balance
- **Economic evaluation (5):** PW/AW/FW, IRR with multiple-root detection, MIRR/ERR, simple and discounted payback, EUAC
- **Alternatives (3 + studio):** cost-only unequal lives, make-or-buy, lease-or-buy
- **Benefit-cost (1 + studio):** conventional and modified B/C
- **Depreciation & tax (4 + studio):** schedules (SL, DDB, 150% DB, SYD, MACRS), after-tax PW, tax shield, disposal tax
- **Inflation (3 + studio):** market/real rate, actual/real dollars and purchasing power, differential inflation
- **Replacement (2):** economic service life, defender vs challenger
- **Break-even & sensitivity (3 + lab):** quantity, price, and savings/cost/rate/life break-even
- **Risk (1 + lab):** expected PW over scenarios
- **Capital budgeting (1 + studio):** profitability index

## Mathematical reliability

- Factors use closed forms with `log1p`/`expm1` for precision, exact limits at i = 0, and direct summation for (P/G) when |i| is tiny.
- IRR scans −99% to 1000% for **every** sign change and refines each root with Brent's method. Multiple or missing IRRs are reported explicitly, and Norstrom's criterion is shown.
- Every PW solution is computed four ways (factor decomposition, direct equation, period-by-period, spreadsheet convention), and the discrepancy is displayed.
- Invalid input clears results and shows an error. Outputs are guarded against NaN, Infinity and stale values.
- Interpolated factor-table values are labelled as approximate and shown beside the exact value and the error.
- MACRS tables are verified against a first-principles derivation (DB with half-year convention and switch to SL).

Tests: **114 unit tests** (Vitest) and **80 browser tests** (Playwright, desktop and mobile).

```bash
npm install
npm run dev        # local dev server
npm test           # unit tests (engine, registry, parser, practice, cases)
npm run build      # type-check + production build to dist/
npx playwright test   # browser tests (uses the installed Chrome; set PW_CHANNEL to change)
```

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Known limitations and roadmap](docs/ROADMAP.md)

## Data and content

All examples, practice problems and case studies are original and hypothetical. Factor tables are generated from the equations, not copied from any textbook. For learning and preliminary analysis; verify important decisions.

## License

MIT, see [LICENSE](LICENSE).
