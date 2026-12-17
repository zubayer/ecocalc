import { CALCULATORS } from "../registry/calculators";
import { FACTORS } from "../registry/formulas";
import { CONCEPTS, COMPARISONS, GLOSSARY } from "../content/academy";
import { CASES } from "../content/cases";

export interface Hit { kind: "Calculator" | "Formula" | "Concept" | "Comparison" | "Term" | "Case study" | "Workspace"; title: string; detail: string; to: string; }

export const WORKSPACES = [
  { to: "/", label: "Home", short: "Home", detail: "Dashboard and quick start" },
  { to: "/solver", label: "Problem Solver", short: "Solver", detail: "Paste a word problem; confirm values; get a full solution" },
  { to: "/calculators", label: "Calculator Library", short: "Calculators", detail: "45 calculators across 11 topics" },
  { to: "/cashflow", label: "Cash Flow Studio", short: "Cash flow", detail: "Spreadsheet-style model, diagrams, PW/AW/FW/IRR" },
  { to: "/compare", label: "Alternative Comparison", short: "Compare", detail: "Mutually exclusive, incremental IRR, capital budgeting" },
  { to: "/factors", label: "Formula & Factor Lab", short: "Factors", detail: "Formula finder, factor tables, interpolation" },
  { to: "/tax", label: "Tax, Depreciation & Inflation", short: "Tax & inflation", detail: "Depreciation, ATCF, combined tax + inflation + loan model, replacement" },
  { to: "/risk", label: "Risk & Decision Lab", short: "Risk", detail: "Sensitivity, tornado, heatmap, Monte Carlo, decision trees" },
  { to: "/academy", label: "Academy", short: "Academy", detail: "Concepts, comparisons, dictionary" },
  { to: "/practice", label: "Practice Center", short: "Practice", detail: "Randomized problems with mistake diagnosis" },
  { to: "/cases", label: "Industrial Case Studies", short: "Cases", detail: "Editable hypothetical industrial cases" },
  { to: "/projects", label: "Saved Projects", short: "Projects", detail: "Local-first project storage" },
  { to: "/export", label: "Export & Reports", short: "Export", detail: "Excel with formulas, CSV, JSON, PDF report" },
];

let index: (Hit & { hay: string })[] | null = null;
function build() {
  const items: Hit[] = [
    ...WORKSPACES.map((w) => ({ kind: "Workspace" as const, title: w.label, detail: w.detail, to: w.to })),
    ...CALCULATORS.map((c) => ({ kind: "Calculator" as const, title: c.title, detail: `${c.topic} · ${c.summary}`, to: `/calculators/${c.id}` })),
    ...FACTORS.map((f) => ({ kind: "Formula" as const, title: `(${f.code}, i, n) ${f.name}`, detail: `Given ${f.given}, find ${f.find}`, to: `/factors?factor=${encodeURIComponent(f.code)}` })),
    ...CONCEPTS.map((c) => ({ kind: "Concept" as const, title: c.title, detail: c.simple, to: `/academy/${c.slug}` })),
    ...COMPARISONS.map((c) => ({ kind: "Comparison" as const, title: `${c.a} vs ${c.b}`, detail: c.takeaway, to: `/academy/compare/${c.slug}` })),
    ...GLOSSARY.map(([abbr, full, def]) => ({ kind: "Term" as const, title: `${abbr} — ${full}`, detail: def, to: `/academy?term=${encodeURIComponent(abbr)}` })),
    { kind: "Workspace" as const, title: "After-tax + inflation + loan model", detail: "Combined ATCF with escalation, depreciation, deductible loan interest, real vs actual dollars", to: "/tax?tab=combined" },
    ...CASES.map((c) => ({ kind: "Case study" as const, title: c.title, detail: c.sector, to: `/cases/${c.id}` })),
  ];
  index = items.map((h) => ({ ...h, hay: (h.title + " " + h.detail).toLowerCase() }));
}

export function search(q: string, limit = 12): Hit[] {
  if (!index) build();
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return index!
    .map((h) => {
      let score = 0;
      for (const t of terms) {
        const k = h.hay.indexOf(t);
        if (k < 0) return null;
        score += k === 0 ? 3 : h.title.toLowerCase().includes(t) ? 2 : 1;
      }
      return { h, score };
    })
    .filter((x): x is { h: Hit & { hay: string }; score: number } => !!x)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.h);
}
