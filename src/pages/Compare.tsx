import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { capitalRationing, compareMutuallyExclusive, coterminate, incrementalROR, independentSelection, repeatSeries, lcmAll, type CompareMethod } from "../engine/comparison";
import { incrementalBC } from "../engine/analysis";
import { irrAnalysis, pw, aw } from "../engine/cashflow";
import { money, pct, parseSeries, num } from "../lib/format";
import { Button, Card, DataTable, ErrorBox, NumberField, PageHeader, Select, Tabs } from "../components/ui";
import { CashFlowDiagram, Chart } from "../components/charts";

interface AltText { name: string; text: string; mv: number; }
const DEFAULT_ALTS: AltText[] = [
  { name: "Machine A", text: "-10000, 4000, 4000, 4000", mv: 0 },
  { name: "Machine B", text: "-15000, 4500, 4500, 4500, 4500, 4500, 4500", mv: 0 },
];
const DEFAULT_EQUAL: AltText[] = [
  { name: "Small", text: "-20000, 6000, 6000, 6000, 6000, 6000", mv: 0 },
  { name: "Medium", text: "-35000, 10000, 10000, 10000, 10000, 10000", mv: 0 },
  { name: "Large", text: "-50000, 13500, 13500, 13500, 13500, 13500", mv: 0 },
];

function AltEditor({ alts, setAlts, showMv }: { alts: AltText[]; setAlts: (a: AltText[]) => void; showMv?: boolean }) {
  return (
    <div className="space-y-2">
      {alts.map((a, k) => {
        const p = parseSeries(a.text);
        return (
          <div key={k} className="grid gap-2 rounded-md border border-line p-2 sm:grid-cols-[150px_1fr_auto]">
            <input aria-label="Alternative name" value={a.name} onChange={(e) => setAlts(alts.map((x, j) => (j === k ? { ...x, name: e.target.value } : x)))} className="rounded border border-line bg-bg px-2 py-1 text-sm font-medium" />
            <div>
              <input aria-label={`${a.name} cash flows`} value={a.text} onChange={(e) => setAlts(alts.map((x, j) => (j === k ? { ...x, text: e.target.value } : x)))} className={`num w-full rounded border bg-bg px-2 py-1 text-sm ${p.bad !== null ? "border-neg" : "border-line"}`} />
              <span className="text-xs text-soft">{p.bad !== null ? `Not a number: ${p.bad}` : `Life ${p.values.length - 1} periods; cash flows t = 0…n, comma separated`}</span>
              {showMv && <div className="mt-1 max-w-[220px]"><NumberField label="Market value at study-period end" unit="$" value={a.mv} onChange={(v) => setAlts(alts.map((x, j) => (j === k ? { ...x, mv: v } : x)))} /></div>}
            </div>
            <Button variant="danger" disabled={alts.length <= 2} onClick={() => setAlts(alts.filter((_, j) => j !== k))}>Remove</Button>
          </div>
        );
      })}
      <Button onClick={() => setAlts([...alts, { name: `Alt ${alts.length + 1}`, text: "-10000, 3000, 3000, 3000, 3000", mv: 0 }])}>+ Alternative</Button>
    </div>
  );
}

function parseAlts(alts: AltText[]) {
  return alts.map((a) => {
    const p = parseSeries(a.text);
    if (p.bad !== null) throw new Error(`${a.name}: “${p.bad}” is not a number.`);
    if (p.values.length < 2) throw new Error(`${a.name}: enter at least two cash flows.`);
    return { name: a.name || "Unnamed", cf: p.values };
  });
}

function MutuallyExclusive() {
  const [alts, setAlts] = useState(DEFAULT_ALTS);
  const [iPct, setI] = useState(10);
  const [method, setMethod] = useState<CompareMethod>("AW");
  const [study, setStudy] = useState(4);
  const r = useMemo(() => {
    try {
      const list = parseAlts(alts);
      return { list, res: compareMutuallyExclusive(list, iPct / 100, method, study, alts.map((a) => a.mv)) };
    } catch (e) { return { err: (e as Error).message }; }
  }, [alts, iPct, method, study]);
  return (
    <div className="space-y-4">
      <Card title="Alternatives (choose one)">
        <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <NumberField label="MARR" unit="%" value={iPct} onChange={setI} />
          <Select label="Comparison basis" value={method} onChange={setMethod} options={[{ value: "AW", label: "Annual worth (repeatability)" }, { value: "PW-LCM", label: "PW over LCM of lives" }, { value: "PW-study", label: "PW over a study period (coterminated)" }]} />
          {method === "PW-study" && <NumberField label="Study period" unit="periods" integer min={1} value={study} onChange={setStudy} />}
        </div>
        <AltEditor alts={alts} setAlts={setAlts} showMv={method === "PW-study"} />
        <p className="mt-2 text-xs text-soft">Cost-only alternatives: enter costs as negatives (and salvage as positive at the last period). The best AW is then the least EUAC. Add a “Do nothing” alternative (0, 0, …) if rejecting all is feasible.</p>
      </Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {r.res && (
        <>
          <Card title="Ranking">
            <DataTable head={["Rank", "Alternative", "Life", method === "AW" ? (r.res.costOnly ? "EUAC" : "AW") : "PW", "IRR (stand-alone, info only)"]} rows={r.res.ranked.map((x, k) => [k + 1, x.name, x.life, money(r.res!.costOnly && method === "AW" ? -x.value : x.value), (() => { const a = irrAnalysis(r.list!.find((l) => l.name === x.name)!.cf); return a.irr === null ? a.status : pct(a.irr); })()])} numericFrom={2} />
            <p className="mt-2 rounded-md bg-pos/10 px-3 py-2 text-sm font-medium text-pos">Choose {r.res.best}. {r.res.rule}</p>
            {r.res.horizon && <p className="mt-1 text-xs text-soft">Common horizon: {r.res.horizon} periods.</p>}
            <p className="mt-1 text-xs text-soft">Do not choose by highest stand-alone IRR; see the Incremental tab.</p>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">{r.res.ranked.map((x) => <Card key={x.name}><CashFlowDiagram cf={x.series} title={`${x.name}${r.res!.horizon ? ` over ${r.res!.horizon} periods` : ""}`} height={180} /></Card>)}</div>
        </>
      )}
    </div>
  );
}

function Incremental() {
  const [alts, setAlts] = useState(DEFAULT_EQUAL);
  const [iPct, setI] = useState(10);
  const [dn, setDn] = useState(1);
  const r = useMemo(() => { try { return { res: incrementalROR(parseAlts(alts), iPct / 100, dn === 1) }; } catch (e) { return { err: (e as Error).message }; } }, [alts, iPct, dn]);
  return (
    <div className="space-y-4">
      <Card title="Incremental rate-of-return analysis">
        <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
          <NumberField label="MARR" unit="%" value={iPct} onChange={setI} />
          <Select label="Include do-nothing" value={dn} onChange={setDn} options={[{ value: 1, label: "Yes (revenue alternatives)" }, { value: 0, label: "No (must choose one, e.g. cost-only)" }]} />
        </div>
        <AltEditor alts={alts} setAlts={setAlts} />
        <p className="mt-2 text-xs text-soft">Alternatives must share a study period (equal lives). Use the Mutually exclusive tab's repeated or coterminated series first if lives differ.</p>
      </Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {r.res && (
        <Card title="Pairwise steps (ordered by first cost)">
          <DataTable head={["Challenger − defender", "ΔIRR", "ΔPW at MARR", "Winner"]} rows={r.res.steps.map((s) => [`${s.challenger} − ${s.defender}`, s.deltaIrr === null ? "see note" : pct(s.deltaIrr), money(s.deltaPw), s.winner])} />
          <ul className="mt-2 space-y-1 text-xs text-soft">{r.res.steps.map((s, k) => <li key={k}>{s.challenger} − {s.defender}: {s.irrStatus}</li>)}</ul>
          <p className="mt-2 rounded-md bg-pos/10 px-3 py-2 text-sm font-medium text-pos">Choose {r.res.best}. Each step accepts the larger investment only if the extra investment earns at least the MARR (ΔIRR ≥ MARR ⇔ ΔPW ≥ 0).</p>
          <p className="mt-1 text-xs text-soft">{r.res.note}</p>
        </Card>
      )}
    </div>
  );
}

function Budget() {
  const [rows, setRows] = useState([
    { name: "Conveyor upgrade", cost: 60000, pw: 18000, group: "" }, { name: "Robot cell", cost: 120000, pw: 35000, group: "Automation" },
    { name: "Cobots", cost: 70000, pw: 24000, group: "Automation" }, { name: "LED retrofit", cost: 40000, pw: 15000, group: "" }, { name: "Vision QC", cost: 55000, pw: 9000, group: "" },
  ]);
  const [budget, setBudget] = useState(200000);
  const r = useMemo(() => { try { return { res: capitalRationing(rows.map((x) => ({ ...x, group: x.group || undefined })), budget) }; } catch (e) { return { err: (e as Error).message }; } }, [rows, budget]);
  return (
    <div className="space-y-4">
      <Card title="Capital budgeting under a budget limit">
        <div className="mb-3 max-w-xs"><NumberField label="Capital budget" unit="$" value={budget} onChange={setBudget} min={0} /></div>
        <div className="space-y-2">
          {rows.map((x, k) => (
            <div key={k} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_140px_140px_140px_auto]">
              <input aria-label="Project name" value={x.name} onChange={(e) => setRows(rows.map((y, j) => (j === k ? { ...y, name: e.target.value } : y)))} className="rounded border border-line bg-bg px-2 py-1 text-sm" />
              <NumberField label="First cost" unit="$" value={x.cost} onChange={(v) => setRows(rows.map((y, j) => (j === k ? { ...y, cost: v } : y)))} />
              <NumberField label="PW at MARR" unit="$" value={x.pw} onChange={(v) => setRows(rows.map((y, j) => (j === k ? { ...y, pw: v } : y)))} />
              <label className="text-[13px] font-medium">Exclusive group<input value={x.group} onChange={(e) => setRows(rows.map((y, j) => (j === k ? { ...y, group: e.target.value } : y)))} placeholder="(independent)" className="mt-1 w-full rounded border border-line bg-bg px-2 py-1.5 text-sm" /></label>
              <Button variant="danger" onClick={() => setRows(rows.filter((_, j) => j !== k))}>×</Button>
            </div>
          ))}
          <Button onClick={() => setRows([...rows, { name: `Project ${rows.length + 1}`, cost: 10000, pw: 1000, group: "" }])}>+ Project</Button>
        </div>
      </Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {r.res && (
        <Card title="Optimal portfolio">
          <p className="text-sm">Fund: <b>{r.res.chosen.join(", ") || "nothing"}</b></p>
          <p className="num text-sm">Total cost {money(r.res.totalCost)} of {money(budget)} · total PW <b>{money(r.res.totalPw)}</b> · {r.res.evaluated.toLocaleString()} combinations evaluated exhaustively.</p>
          <p className="mt-1 text-xs text-soft">Projects sharing a group name are mutually exclusive (at most one is chosen). Unspent budget is assumed to earn exactly the MARR (PW = 0).</p>
        </Card>
      )}
    </div>
  );
}

function Independent() {
  const [alts, setAlts] = useState(DEFAULT_EQUAL);
  const [iPct, setI] = useState(12);
  const r = useMemo(() => { try { return { res: independentSelection(parseAlts(alts), iPct / 100) }; } catch (e) { return { err: (e as Error).message }; } }, [alts, iPct]);
  return (
    <div className="space-y-4">
      <Card title="Independent projects (no budget limit)">
        <div className="mb-3 max-w-xs"><NumberField label="MARR" unit="%" value={iPct} onChange={setI} /></div>
        <AltEditor alts={alts} setAlts={setAlts} />
      </Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {r.res && <Card title="Accept every project with PW ≥ 0"><DataTable head={["Project", "PW", "Decision"]} rows={r.res.map((x) => [x.name, money(x.pw), x.accept ? "Accept" : "Reject"])} /></Card>}
    </div>
  );
}

function BcIncremental() {
  const [rows, setRows] = useState([{ name: "Two-lane bridge", benefits: 2_400_000, costs: 1_900_000 }, { name: "Four-lane bridge", benefits: 3_300_000, costs: 2_900_000 }, { name: "Causeway", benefits: 3_700_000, costs: 3_000_000 }]);
  const r = useMemo(() => { try { return { res: incrementalBC(rows) }; } catch (e) { return { err: (e as Error).message }; } }, [rows]);
  return (
    <div className="space-y-4">
      <Card title="Incremental benefit-cost (mutually exclusive public projects)">
        <p className="mb-2 text-xs text-soft">Enter PW (or AW) of net user benefits (benefits − disbenefits) and of agency costs, all at the same discount rate.</p>
        {rows.map((x, k) => (
          <div key={k} className="mb-2 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_180px_180px_auto]">
            <input aria-label="Project" value={x.name} onChange={(e) => setRows(rows.map((y, j) => (j === k ? { ...y, name: e.target.value } : y)))} className="rounded border border-line bg-bg px-2 py-1 text-sm" />
            <NumberField label="PW benefits" unit="$" value={x.benefits} onChange={(v) => setRows(rows.map((y, j) => (j === k ? { ...y, benefits: v } : y)))} />
            <NumberField label="PW costs" unit="$" value={x.costs} onChange={(v) => setRows(rows.map((y, j) => (j === k ? { ...y, costs: v } : y)))} />
            <Button variant="danger" onClick={() => setRows(rows.filter((_, j) => j !== k))}>×</Button>
          </div>
        ))}
        <Button onClick={() => setRows([...rows, { name: `Option ${rows.length + 1}`, benefits: 1e6, costs: 9e5 }])}>+ Option</Button>
      </Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {r.res && (
        <Card title="Result">
          <DataTable head={["Comparison", "ΔB", "ΔC", "ΔB/ΔC", "Winner"]} rows={r.res.steps.map((s) => [`${s.challenger} vs ${s.defender}`, money(s.dB), money(s.dC), s.ratio === null ? "—" : num(s.ratio, 3), s.winner])} />
          <p className="mt-2 rounded-md bg-pos/10 px-3 py-2 text-sm font-medium text-pos">Choose {r.res.best}. Accept each increment only if ΔB/ΔC ≥ 1.</p>
          <p className="mt-1 text-xs text-soft">Stand-alone B/C: {rows.map((x) => `${x.name} ${x.costs > 0 ? num(x.benefits / x.costs, 3) : "—"}`).join(" · ")} — the highest ratio is not necessarily the best choice.</p>
        </Card>
      )}
    </div>
  );
}

function Explorer() {
  const [a, setA] = useState("-10000, 4000, 4000, 4000");
  const [b, setB] = useState("-15000, 4500, 4500, 4500, 4500, 4500, 4500");
  const [iPct, setI] = useState(10);
  const r = useMemo(() => {
    try {
      const A = parseSeries(a), B = parseSeries(b);
      if (A.bad !== null || B.bad !== null || A.values.length < 2 || B.values.length < 2) throw new Error("Enter two valid series.");
      const H = lcmAll([A.values.length - 1, B.values.length - 1]);
      const ra = repeatSeries(A.values, H), rb = repeatSeries(B.values, H);
      const inc = rb.map((x, t) => x - ra[t]);
      const data = Array.from({ length: 41 }, (_, k) => { const r = k * 0.01; return { rate: k, A: pw(ra, r), B: pw(rb, r) }; });
      return { H, inc, data, awA: aw(A.values, iPct / 100), awB: aw(B.values, iPct / 100), cot: coterminate(B.values, A.values.length - 1) };
    } catch (e) { return { err: (e as Error).message }; }
  }, [a, b, iPct]);
  return (
    <div className="space-y-4">
      <Card title="Incremental cash flow and PW profiles">
        <div className="grid gap-3 md:grid-cols-3">
          <label className="text-sm">A (cash flows)<input value={a} onChange={(e) => setA(e.target.value)} className="num mt-1 w-full rounded border border-line bg-bg px-2 py-1" /></label>
          <label className="text-sm">B (cash flows)<input value={b} onChange={(e) => setB(e.target.value)} className="num mt-1 w-full rounded border border-line bg-bg px-2 py-1" /></label>
          <NumberField label="MARR" unit="%" value={iPct} onChange={setI} />
        </div>
      </Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {r.inc && (<>
        <Card><CashFlowDiagram cf={r.inc} title={`Incremental cash flow B − A over ${r.H} periods (repeatability)`} /></Card>
        <Card><Chart spec={{ type: "line", title: "PW of each alternative vs interest rate (LCM horizon)", data: r.data!, x: "rate", xLabel: "Interest rate %", yLabel: "PW", ys: [{ key: "A", label: "A" }, { key: "B", label: "B" }], money: true, refY: 0 }} />
          <p className="mt-1 text-xs text-soft">Where the curves cross is the incremental IRR (Fisher's intersection). Below it the larger-investment alternative wins. AW at MARR: A {money(r.awA)}, B {money(r.awB)}.</p></Card>
      </>)}
    </div>
  );
}

export default function Compare() {
  const [params, setParams] = useSearchParams();
  type T = "exclusive" | "incremental" | "explorer" | "independent" | "budget" | "bc";
  const tab = (params.get("tab") as T) || "exclusive";
  return (
    <div>
      <PageHeader title="Alternative Comparison Studio" subtitle="Mutually exclusive alternatives (equal or unequal lives), incremental analysis, independent projects, capital budgeting and incremental B/C." />
      <Tabs<T> tabs={[{ id: "exclusive", label: "Mutually exclusive" }, { id: "incremental", label: "Incremental IRR" }, { id: "explorer", label: "Incremental explorer" }, { id: "independent", label: "Independent" }, { id: "budget", label: "Capital budgeting" }, { id: "bc", label: "Incremental B/C" }]} value={tab} onChange={(t) => setParams({ tab: t })} />
      {tab === "exclusive" && <MutuallyExclusive />}
      {tab === "incremental" && <Incremental />}
      {tab === "explorer" && <Explorer />}
      {tab === "independent" && <Independent />}
      {tab === "budget" && <Budget />}
      {tab === "bc" && <BcIncremental />}
    </div>
  );
}
