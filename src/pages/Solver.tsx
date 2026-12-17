import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { interpret, buildSeries, type Extracted, type Goal } from "../lib/parser";
import { effectiveFromNominal } from "../engine/interest";
import { effectiveContinuous } from "../engine/interest";
import { metrics } from "../engine/cashflow";
import { FP, PF } from "../engine/factors";
import { solvePresentWorth } from "../registry/solution";
import { money, pct, fixed } from "../lib/format";
import { stash } from "../lib/projects";
import { Button, Card, ErrorBox, Kpi, NumberField, PageHeader, Select } from "../components/ui";
import { CashFlowDiagram } from "../components/charts";
import { SolutionView } from "../components/SolutionView";

const SAMPLES = [
  "A manufacturing company purchases a machine for $50,000. It generates annual savings of $12,000 for six years and has a salvage value of $6,000. Determine whether the investment is economically justified at a MARR of 8%.",
  "An automation project costs $120,000 and reduces labor by $30,000 per year. Annual maintenance costs $4,000 per year, increasing by $500 each year. Life is 8 years. What is the rate of return?",
  "How much must be deposited today at 6% compounded quarterly to have $25,000 in 10 years?",
];
const GOALS: { value: Goal; label: string }[] = [
  { value: "decision-pw", label: "Is the investment justified? (PW at MARR)" },
  { value: "irr", label: "Rate of return (IRR)" },
  { value: "aw", label: "Annual worth / EUAC" },
  { value: "fw", label: "Future worth" },
  { value: "payback", label: "Payback period" },
  { value: "present-of-future", label: "Present amount of a future sum (P/F)" },
  { value: "future-of-present", label: "Future amount of a present sum (F/P)" },
];

interface Form { goal: Goal; firstCost: number; annual: number; annualCost: number; gradient: number; salvage: number; single: number; n: number; ratePct: number; m: number; }

function toForm(x: Extracted): Form {
  return {
    goal: x.goal === "unknown" ? "decision-pw" : x.goal,
    firstCost: x.firstCost ?? NaN, annual: x.annual ?? 0, annualCost: x.annualCost ?? 0, gradient: x.gradient ?? 0, salvage: x.salvage ?? 0,
    single: x.single ?? x.firstCost ?? NaN, n: x.n ?? NaN, ratePct: x.rate !== undefined ? x.rate * 100 : NaN, m: x.compounding === Infinity ? 0 : x.compounding ?? 1,
  };
}

export default function Solver() {
  const [text, setText] = useState(SAMPLES[0]);
  const [ex, setEx] = useState<Extracted | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [solved, setSolved] = useState(false);
  const upd = (p: Partial<Form>) => { setForm((f) => (f ? { ...f, ...p } : f)); setSolved(false); };

  const result = useMemo(() => {
    if (!form || !solved) return null;
    try {
      const { goal, n } = form;
      if (!Number.isInteger(n) || n < 1 || n > 600) throw new Error("Number of periods must be a whole number from 1 to 600.");
      const needsRate = goal !== "irr" && goal !== "payback";
      if (needsRate && !Number.isFinite(form.ratePct)) throw new Error("Enter the interest rate (MARR). The problem text did not state one, so it was not assumed.");
      const nominal = Number.isFinite(form.ratePct) ? form.ratePct / 100 : 0;
      const i = form.m === 0 ? effectiveContinuous(nominal) : form.m > 1 ? effectiveFromNominal(nominal, form.m) : nominal;
      if (i <= -1) throw new Error("Interest rate must exceed −100%.");
      const conv = form.m !== 1 && Number.isFinite(form.ratePct) ? `Nominal ${pct(nominal)} ${form.m === 0 ? "compounded continuously" : `compounded ${form.m}× per year`} → effective annual i = ${pct(i, 4)} (used below).` : "";
      if (goal === "present-of-future" || goal === "future-of-present") {
        if (!Number.isFinite(form.single)) throw new Error("Enter the given amount.");
        const fac = goal === "present-of-future" ? PF(i, n) : FP(i, n), v = form.single * fac;
        const cf = goal === "present-of-future" ? [-v, ...Array(n - 1).fill(0), form.single] : [-form.single, ...Array(n - 1).fill(0), v];
        return { kind: "single" as const, v, fac, conv, cf, i };
      }
      for (const [k, lbl] of [["firstCost", "First cost"], ["annual", "Annual benefit"], ["annualCost", "Annual cost"], ["gradient", "Gradient"], ["salvage", "Salvage"]] as const) if (!Number.isFinite(form[k])) throw new Error(`${lbl}: enter a number (use 0 if none).`);
      const cf = buildSeries({ firstCost: form.firstCost, annual: form.annual, annualCost: form.annualCost, gradient: form.gradient, salvage: form.salvage, n });
      return { kind: "series" as const, cf, i, conv, m: metrics(cf, i), sol: solvePresentWorth(cf, i, text.trim() || "Evaluate the confirmed cash flows.") };
    } catch (e) { return { err: (e as Error).message }; }
  }, [form, solved, text]);

  return (
    <div>
      <PageHeader title="Universal Problem Solver" subtitle="Paste an engineering economics word problem. The interpreter extracts what is stated (it never invents values), you confirm or correct, and the deterministic engine solves it." />
      <div className="grid gap-4 xl:grid-cols-2">
        <Card title="1 · Problem statement">
          <label htmlFor="problem" className="sr-only">Problem statement</label>
          <textarea id="problem" value={text} onChange={(e) => setText(e.target.value)} className="h-40 w-full rounded-md border border-line bg-bg p-2 text-sm" />
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="primary" onClick={() => { const x = interpret(text); setEx(x); setForm(toForm(x)); setSolved(false); }}>Interpret</Button>
            <Button onClick={() => { setEx(null); setForm({ goal: "decision-pw", firstCost: 0, annual: 0, annualCost: 0, gradient: 0, salvage: 0, single: 0, n: 5, ratePct: 8, m: 1 }); setSolved(false); }}>Build manually instead</Button>
            {SAMPLES.map((sm, k) => <Button key={k} variant="ghost" className="text-xs" onClick={() => setText(sm)}>Sample {k + 1}</Button>)}
          </div>
          <p className="mt-2 text-xs text-soft">Interpretation is rule-based and runs offline. All numbers come from the verified engine, never from text generation.</p>
        </Card>

        {ex && (
          <Card title="2 · Interpretation">
            <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[150px_1fr]">
              <dt className="text-soft">Category</dt><dd>{GOALS.find((g) => g.value === ex.goal)?.label ?? "Not recognised"}</dd>
              <dt className="text-soft">What it asks</dt><dd>{ex.goalReason || "Unclear — choose below."}</dd>
              <dt className="text-soft">Cash flow timing</dt><dd>End-of-period convention: first cost at t = 0, annual amounts at t = 1…n, salvage at t = n.</dd>
              <dt className="text-soft">Concepts</dt><dd>{ex.concepts.join(", ") || "—"}</dd>
              <dt className="text-soft">Formulas</dt><dd>{ex.formulas.join(", ") || "—"}</dd>
            </dl>
            <h3 className="mt-3 text-sm font-semibold">Extracted values and where they came from</h3>
            <ul className="mt-1 space-y-1 text-sm">
              {Object.entries(ex.evidence).map(([k, v]) => <li key={k}><span className="font-medium">{k}</span>: <span className="text-soft">“{v}”</span></li>)}
              {Object.keys(ex.evidence).length === 0 && <li className="text-soft">Nothing recognised.</li>}
            </ul>
            {ex.missing.length > 0 && <div className="mt-2 rounded-md border border-warn/40 bg-warn/10 p-2 text-sm text-warn"><b>Missing:</b> {ex.missing.join("; ")}. These were left blank; please supply them.</div>}
            {ex.ambiguous.length > 0 && <div className="mt-2 rounded-md border border-warn/40 bg-warn/10 p-2 text-sm text-warn"><b>Check:</b> {ex.ambiguous.join(" ")}</div>}
          </Card>
        )}
      </div>

      {form && (
        <Card title="3 · Confirm or correct the variables" className="mt-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-5">
            <div className="col-span-2"><Select label="Unknown to find" value={form.goal} onChange={(g) => upd({ goal: g })} options={GOALS} /></div>
            {form.goal === "present-of-future" || form.goal === "future-of-present" ? (
              <NumberField label={form.goal === "present-of-future" ? "Future amount F" : "Present amount P"} unit="$" value={form.single} onChange={(v) => upd({ single: v })} />
            ) : (<>
              <NumberField label="First cost (t = 0)" unit="$" value={form.firstCost} onChange={(v) => upd({ firstCost: v })} />
              <NumberField label="Annual benefit / savings" unit="$" value={form.annual} onChange={(v) => upd({ annual: v })} />
              <NumberField label="Annual operating cost" unit="$" value={form.annualCost} onChange={(v) => upd({ annualCost: v })} />
              <NumberField label="Gradient per year (net)" unit="$" value={form.gradient} onChange={(v) => upd({ gradient: v })} help="Change in net annual amount from year 2 on" />
              <NumberField label="Salvage at t = n" unit="$" value={form.salvage} onChange={(v) => upd({ salvage: v })} />
            </>)}
            <NumberField label="Periods n" unit="years" value={form.n} integer min={1} onChange={(v) => upd({ n: v })} />
            <NumberField label="Interest rate (nominal)" unit="%" value={form.ratePct} onChange={(v) => upd({ ratePct: v })} help={form.goal === "irr" || form.goal === "payback" ? "Optional (used as MARR for comparison)" : undefined} />
            <Select label="Compounding per year" value={form.m} onChange={(m) => upd({ m })} options={[{ value: 1, label: "Annual (rate is effective)" }, { value: 2, label: "Semiannual" }, { value: 4, label: "Quarterly" }, { value: 12, label: "Monthly" }, { value: 365, label: "Daily" }, { value: 0, label: "Continuous" }]} />
          </div>
          {form.gradient !== 0 && <p className="mt-2 text-xs text-soft">With a gradient, the net annual amount in year t is (benefit − cost) + (t − 1)·G.</p>}
          <div className="mt-3"><Button variant="primary" onClick={() => setSolved(true)}>Solve</Button></div>
        </Card>
      )}

      {result && "err" in result && <div className="mt-4"><ErrorBox message={result.err!} /></div>}
      {result && !("err" in result) && (
        <div className="mt-4 space-y-4">
          {result.conv && <p className="rounded-md bg-surface-2 p-2 text-sm">{result.conv}</p>}
          <Card><CashFlowDiagram cf={result.cf} /></Card>
          {result.kind === "single" ? (
            <Card title="Solution">
              <p className="num text-sm">{form!.goal === "present-of-future" ? `P = F(P/F, i, n) = ${money(form!.single)} × ${fixed(result.fac, 6)} = ` : `F = P(F/P, i, n) = ${money(form!.single)} × ${fixed(result.fac, 6)} = `}<b>{money(result.v)}</b></p>
              <p className="mt-1 text-xs text-soft">Excel: {form!.goal === "present-of-future" ? `=PV(${fixed(result.i, 6)},${form!.n},0,-${form!.single})` : `=FV(${fixed(result.i, 6)},${form!.n},0,-${form!.single})`}</p>
            </Card>
          ) : (<>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <Kpi primary={form!.goal === "decision-pw"} label="Present worth" value={money(result.m.pw)} />
              <Kpi primary={form!.goal === "aw"} label="Annual worth" value={money(result.m.aw)} />
              <Kpi primary={form!.goal === "fw"} label="Future worth" value={money(result.m.fw)} />
              <Kpi primary={form!.goal === "irr"} label="IRR" value={result.m.irr.status === "unique" ? pct(result.m.irr.irr) : result.m.irr.status === "multiple" ? "Multiple" : "None"} note={result.m.irr.status !== "unique" ? result.m.irr.message : undefined} />
              <Kpi primary={form!.goal === "payback"} label="Simple payback" value={result.m.payback === null ? "Not reached" : `${fixed(result.m.payback, 2)} yr`} />
            </div>
            <SolutionView sol={result.sol} cf={result.cf} i={result.i} />
            <div className="flex flex-wrap gap-2">
              <Link to="/cashflow" onClick={() => stash("cashflow", { cf: result.cf, i: result.i * 100, name: "From problem solver" })} className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-surface-2">Open in Cash Flow Studio</Link>
              <Link to="/risk" onClick={() => stash("risk", { P: form!.firstCost, A: form!.annual - form!.annualCost, S: form!.salvage, n: form!.n, i: result.i * 100 })} className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-surface-2">Sensitivity &amp; risk</Link>
              <Button onClick={() => window.print()}>Print academic solution</Button>
            </div>
          </>)}
        </div>
      )}
    </div>
  );
}
