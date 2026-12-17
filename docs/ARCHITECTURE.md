# Architecture

EcoCalc Studio is a static single-page application: React 19 + TypeScript, built with Vite, styled with Tailwind CSS v4. There is no server. Every calculation runs in the browser.

## Why the migration

v1 was one `index.html` with inline scripts. Its maths lived inside UI event handlers and couldn't be tested, reused or extended to 45 calculators and 12 workspaces. v2 separates the mathematical engine from the interface so every number shown comes from one tested function. v1 is preserved unchanged at `public/legacy.html` (served at `/legacy.html`) and in `legacy/index.html`.

Audit findings on v1, all addressed in v2:

- IRR used one bisection bracket over −99%…1000%, so series with two or more roots could report a single, arbitrary root, or none.
- After an invalid input, the previous results stayed on screen (stale results).
- `parseFloat` accepted trailing junk (`"8abc"` → 8).
- Maths was duplicated between the main calculator and the "laboratory" script.

## Layers

```
src/
  engine/            Pure maths, no DOM. Throws EcoError on invalid domains.
    core.ts          Validation, Kahan sum, rounding, Brent root finder, all-roots scan
    factors.ts       (X/Y, i, n) factors, geometric gradient, continuous factors, Excel equivalents
    cashflow.ts      PW/FW/AW, discount tables, IRR analysis (all roots), MIRR/ERR, payback
    interest.ts      Nominal/effective conversions, loans, amortization
    depreciation.ts  SL, DB/DDB, SYD, MACRS (+ derivation), after-tax cash flows
    inflation.ts     Market/real rates, actual/real dollars, escalation
    replacement.ts   Economic service life, marginal cost, defender vs challenger
    comparison.ts    LCM/repeat/coterminate, ranking, incremental ROR, capital rationing
    combined.ts      Combined after-tax + inflation + loan-financing model (actual and real dollars)
    analysis.ts      B/C, break-even, sensitivity, decision trees, Monte Carlo, interpolation
  registry/
    types.ts         Calculator schema (fields, compute, equations, concept, studio link)
    calculators.ts   45 calculators. Each is a thin schema over engine calls
    formulas.ts      Factor registry: notation, LaTeX, Excel, conditions, mistakes, related
    solution.ts      Explanation engine: factor decomposition, 4 methods, cross-check, decision text
  lib/
    format.ts        Display formatting and strict number parsing
    parser.ts        Rule-based word-problem interpreter (no AI; never invents values)
    projects.ts      IndexedDB persistence (idb-keyval) with Zod-validated schema
    exporter.ts      Excel (SheetJS, live formulas), CSV
    search.ts        Universal search index
    settings.tsx     Mode, precision, default MARR, theme (localStorage)
  content/           Academy concepts, comparisons, glossary, case studies, practice generators
  components/        Design system (ui.tsx), diagram.tsx (cash flow SVG), charts.tsx (Recharts), views
  pages/             One file per workspace (lazy-loaded per route)
```

## Principles

- **One source of truth for the maths.** The UI never computes economics itself; it calls the engine or the registry.
- **Fail loudly.** Engine functions validate and throw `EcoError`; views catch and show the message and never render a stale or non-finite value.
- **Full precision internally.** Rounding happens only at display (configurable decimals).
- **Every route is bookmarkable.** Workspaces and tabs use URLs (`/compare?tab=budget`).
- **Local first.** Projects live in IndexedDB; an in-memory fallback keeps the app working where IndexedDB is blocked.

## Calculator schema

```ts
interface Calculator {
  id: string; title: string; topic: Topic; summary: string;
  fields: Field[];                       // key, label, unit, default, min, max, integer, options
  compute(v: Record<string, number>): CalcResult;   // outputs, substitution, decision, table, chart, series, excel
  equations: string[];                   // LaTeX (KaTeX)
  concept?: string;                      // Academy page
  studio?: string;                       // richer workspace
}
```

`runCalculator` validates every field against the schema before calling `compute` and rejects non-finite outputs.

## Testing

- `src/engine/__tests__` checks against table values, brute-force summation references, identities, zero and negative interest, extreme magnitudes, multiple and nonexistent IRRs, MACRS derivation, disposal taxation, inflation consistency, ESL vs independent AW, incremental analysis, capital rationing, Monte Carlo reproducibility, interpolation error and rounding.
- `src/registry/__tests__` runs every calculator on its defaults (no NaN/Infinity), checks input rejection, factor decomposition = direct PW, and the four-method cross-check.
- `src/lib/__tests__` covers parser extraction (including "never invents"), number parsing, practice generators (own answer accepted, listed mistakes diagnosed) and case series.
- `e2e/smoke.spec.ts` renders every workspace on desktop and mobile, checking for console errors, NaN text and horizontal overflow, and runs key user flows.
