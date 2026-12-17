import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { metrics, pwProfile, pw, type Metrics } from "../engine/cashflow";
import { PF } from "../engine/factors";
import { solvePresentWorth } from "../registry/solution";
import { money, num, pct, parseNumber, parseSeries, fixed } from "../lib/format";
import { getProject, newId, saveProject, unstash, type Project } from "../lib/projects";
import { exportCashflowXlsx, toCsv, type Txn } from "../lib/exporter";
import { useSettings } from "../lib/settings";
import { Button, Card, DataTable, ErrorBox, Kpi, NumberField, PageHeader, Select, Tabs, download } from "../components/ui";
import { CashFlowDiagram, Chart, SignedBars } from "../components/charts";
import { SolutionView } from "../components/SolutionView";

export const CATEGORIES = ["Investment", "Revenue", "Savings", "Operating cost", "Maintenance", "Replacement", "Salvage", "Working capital", "Taxes", "Other"] as const;
const OUTFLOW = new Set(["Investment", "Operating cost", "Maintenance", "Replacement", "Taxes"]);

const id = () => Math.random().toString(36).slice(2, 9);
const fromSeries = (cf: number[]): Txn[] => cf.map((c, t) => ({ id: id(), t, category: t === 0 && c < 0 ? "Investment" : c < 0 ? "Operating cost" : "Savings", label: "", amount: c })).filter((x) => x.amount !== 0);

export const TEMPLATES: Record<string, { label: string; i: number; txns: () => Txn[] }> = {
  machine: { label: "Machine purchase", i: 8, txns: () => [{ id: id(), t: 0, category: "Investment", label: "Machine", amount: -50000 }, ...Array.from({ length: 6 }, (_, k) => ({ id: id(), t: k + 1, category: "Savings", label: "Net savings", amount: 12000 })), { id: id(), t: 6, category: "Salvage", label: "Salvage", amount: 6000 }] },
  gradient: { label: "Rising savings", i: 10, txns: () => [{ id: id(), t: 0, category: "Investment", label: "", amount: -40000 }, ...Array.from({ length: 7 }, (_, k) => ({ id: id(), t: k + 1, category: "Savings", label: "", amount: 5000 + 2000 * k }))] },
  lease: { label: "Lease vs buy gap", i: 6, txns: () => [{ id: id(), t: 0, category: "Investment", label: "Buy instead of lease", amount: -30000 }, ...Array.from({ length: 5 }, (_, k) => ({ id: id(), t: k + 1, category: "Savings", label: "Lease avoided", amount: 6500 }))] },
  expansion: { label: "Plant expansion with working capital", i: 12, txns: () => [{ id: id(), t: 0, category: "Investment", label: "Equipment", amount: -200000 }, { id: id(), t: 0, category: "Working capital", label: "Inventory", amount: -30000 }, ...Array.from({ length: 8 }, (_, k) => ({ id: id(), t: k + 1, category: "Revenue", label: "Contribution", amount: 75000 })), ...Array.from({ length: 8 }, (_, k) => ({ id: id(), t: k + 1, category: "Operating cost", label: "Labor & energy", amount: -22000 - 1000 * k })), { id: id(), t: 4, category: "Replacement", label: "Overhaul", amount: -25000 }, { id: id(), t: 8, category: "Working capital", label: "Recovered", amount: 30000 }, { id: id(), t: 8, category: "Salvage", label: "", amount: 40000 }] },
  nonconventional: { label: "Mine with cleanup (multiple IRR)", i: 15, txns: () => [{ id: id(), t: 0, category: "Investment", label: "", amount: -1000 }, { id: id(), t: 1, category: "Revenue", label: "", amount: 2300 }, { id: id(), t: 2, category: "Other", label: "Site restoration", amount: -1320 }] },
};

interface Model { name: string; i: number; txns: Txn[]; N: number; escalation: number; }

function seriesOf(m: Model): number[] {
  const N = Math.max(m.N, ...m.txns.map((x) => x.t), 0);
  const cf = Array(N + 1).fill(0);
  for (const x of m.txns) {
    const esc = (x.category === "Operating cost" || x.category === "Maintenance") && m.escalation ? Math.pow(1 + m.escalation / 100, x.t) : 1;
    cf[x.t] += x.amount * esc;
  }
  return cf;
}

function Generator({ onAdd }: { onAdd: (t: Txn[]) => void }) {
  const [kind, setKind] = useState<"single" | "uniform" | "arith" | "geom">("uniform");
  const [cat, setCat] = useState<string>("Savings");
  const [a, setA] = useState(10000), [g, setG] = useState(500), [from, setFrom] = useState(1), [to, setTo] = useState(5);
  const ok = Number.isFinite(a) && Number.isInteger(from) && Number.isInteger(to) && from >= 0 && to >= from && to <= 600 && (kind === "single" || kind === "uniform" || Number.isFinite(g));
  const sign = OUTFLOW.has(cat) ? -1 : 1;
  const make = (): Txn[] => {
    if (kind === "single") return [{ id: id(), t: from, category: cat, label: "", amount: sign < 0 ? -Math.abs(a) : a }];
    return Array.from({ length: to - from + 1 }, (_, k) => {
      const v = kind === "uniform" ? a : kind === "arith" ? a + k * g : a * Math.pow(1 + g / 100, k);
      return { id: id(), t: from + k, category: cat, label: kind === "uniform" ? "Uniform" : kind === "arith" ? "Arithmetic gradient" : "Geometric gradient", amount: sign < 0 ? -Math.abs(v) : v };
    });
  };
  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
      <Select label="Generator" value={kind} onChange={setKind} options={[{ value: "single", label: "Single amount" }, { value: "uniform", label: "Recurring (uniform)" }, { value: "arith", label: "Arithmetic gradient" }, { value: "geom", label: "Geometric gradient" }]} />
      <Select label="Category" value={cat} onChange={setCat} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
      <NumberField label={kind === "single" ? "Amount" : "First amount"} unit="$" value={a} onChange={setA} />
      {(kind === "arith" || kind === "geom") && <NumberField label={kind === "arith" ? "Change G per period" : "Growth g"} unit={kind === "arith" ? "$" : "%"} value={g} onChange={setG} />}
      <NumberField label={kind === "single" ? "Period" : "From period"} value={from} onChange={setFrom} integer min={0} />
      {kind !== "single" && <NumberField label="To period" value={to} onChange={setTo} integer min={0} />}
      <div className="col-span-2 flex items-end sm:col-span-3 lg:col-span-6">
        <Button variant="primary" disabled={!ok} onClick={() => onAdd(make())}>Add {kind === "single" ? "amount" : `${Math.max(0, to - from + 1)} amounts`}</Button>
        <span className="ml-3 text-xs text-soft">{OUTFLOW.has(cat) ? "Outflow category: amounts are entered as costs (negative)." : "Inflow category: amounts are positive unless you type a negative."}</span>
      </div>
    </div>
  );
}

export default function CashFlowStudio() {
  const { s } = useSettings();
  const [params] = useSearchParams();
  const [model, setModel] = useState<Model>(() => {
    const st = unstash<{ cf: number[]; i: number; name?: string }>("cashflow");
    if (st) return { name: st.name ?? "Imported cash flow", i: st.i, txns: fromSeries(st.cf), N: st.cf.length - 1, escalation: 0 };
    return { name: "Machine purchase", i: TEMPLATES.machine.i, txns: TEMPLATES.machine.txns(), N: 6, escalation: 0 };
  });
  const [project, setProject] = useState<Project | null>(null);
  const [tab, setTab] = useState<"model" | "solution" | "charts">("model");
  const [bulk, setBulk] = useState("");
  const [bulkErr, setBulkErr] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    const pid = params.get("project");
    if (pid) void getProject(pid).then((p) => { if (p && p.kind === "cashflow") { setProject(p); setModel(p.data as unknown as Model); } });
  }, [params]);

  const cf = useMemo(() => seriesOf(model), [model]);
  const i = model.i / 100;
  const result = useMemo((): { m: Metrics; sol: ReturnType<typeof solvePresentWorth> } | { err: string } => {
    try {
      if (!Number.isFinite(model.i)) throw new Error("Enter an interest rate.");
      if (model.i <= -100) throw new Error("Interest rate must exceed −100%.");
      if (model.txns.some((x) => !Number.isFinite(x.amount) || !Number.isInteger(x.t) || x.t < 0)) throw new Error("Every transaction needs a whole, non-negative period and a numeric amount.");
      if (cf.length > 601) throw new Error("Use 600 periods or fewer.");
      return { m: metrics(cf, i), sol: solvePresentWorth(cf, i) };
    } catch (e) { return { err: (e as Error).message }; }
  }, [cf, i, model]);

  const update = (p: Partial<Model>) => setModel((m) => ({ ...m, ...p }));
  const setTxn = (tid: string, p: Partial<Txn>) => update({ txns: model.txns.map((x) => (x.id === tid ? { ...x, ...p } : x)) });
  const editNet = (t: number, v: number) => {
    const inT = model.txns.filter((x) => x.t === t);
    if (inT.length === 1) return setTxn(inT[0].id, { amount: v });
    const others = inT.filter((x) => x.label !== "Diagram adjustment").reduce((a, x) => a + x.amount, 0);
    const adj = inT.find((x) => x.label === "Diagram adjustment");
    const rest = model.txns.filter((x) => x !== adj);
    update({ txns: [...rest, { id: adj?.id ?? id(), t, category: "Other", label: "Diagram adjustment", amount: v - others }] });
  };

  const save = async () => {
    const p: Project = project ?? { id: newId(), name: model.name, kind: "cashflow", folder: "", createdAt: Date.now(), updatedAt: Date.now(), data: {}, history: [] };
    const next = await saveProject({ ...p, name: model.name, data: model as unknown as Record<string, unknown> }, `PW ${"m" in result ? money(result.m.pw) : "—"} at ${model.i}%`);
    setProject(next); setMsg(`Saved “${next.name}”.`);
  };

  const applyBulk = () => {
    const { values, bad } = parseSeries(bulk);
    if (bad !== null) return setBulkErr(`Not a number: “${bad}”`);
    if (!values.length) return setBulkErr("Paste at least one value.");
    setBulkErr(""); update({ txns: fromSeries(values), N: values.length - 1 });
  };
  const importCsv = async (file: File) => {
    const text = await file.text();
    const lines = text.split(/\r?\n/).map((l) => l.split(",").map((c) => c.trim().replace(/^"|"$/g, ""))).filter((r) => r.some(Boolean));
    const header = lines[0].map((h) => h.toLowerCase());
    const hasHeader = header.some((h) => /period|amount|category|cash/.test(h));
    const body = hasHeader ? lines.slice(1) : lines;
    const tI = header.findIndex((h) => /period|^t$|year/.test(h)), aI = header.findIndex((h) => /amount|cash|flow|value/.test(h)), cI = header.findIndex((h) => /category|type/.test(h)), lI = header.findIndex((h) => /label|desc/.test(h));
    try {
      let txns: Txn[];
      if (hasHeader && tI >= 0 && aI >= 0) {
        txns = body.map((r, k) => {
          const t = parseNumber(r[tI]), a = parseNumber(r[aI]);
          if (!Number.isInteger(t) || t < 0 || !Number.isFinite(a)) throw new Error(`Row ${k + 2}: needs a whole period and a numeric amount.`);
          const c = cI >= 0 && CATEGORIES.includes(r[cI] as never) ? r[cI] : a < 0 ? "Other" : "Other";
          return { id: id(), t, category: c, label: lI >= 0 ? r[lI] : "", amount: a };
        });
      } else {
        const vals = body.map((r) => parseNumber(r[r.length - 1]));
        if (vals.some((v) => !Number.isFinite(v))) throw new Error("Every row must end with a number (the cash flow).");
        txns = fromSeries(vals);
      }
      update({ txns, N: Math.max(...txns.map((x) => x.t), 0) }); setMsg(`Imported ${txns.length} transactions.`);
    } catch (e) { setMsg((e as Error).message); }
  };

  const ok = "m" in result ? result : null;
  const byPeriod = cf.map((c, t) => ({ t, txns: model.txns.filter((x) => x.t === t), net: c }));
  const catPw = CATEGORIES.map((c) => ({ c, v: model.txns.filter((x) => x.category === c).reduce((a, x) => a + x.amount * (((c === "Operating cost" || c === "Maintenance") && model.escalation) ? Math.pow(1 + model.escalation / 100, x.t) : 1) * (Number.isFinite(i) && i > -1 ? PF(i, x.t) : NaN), 0) })).filter((x) => x.v !== 0);

  return (
    <div>
      <PageHeader title="Cash Flow Studio" subtitle="Model any cash flow: several transactions per period, generators, templates, CSV import. Everything updates instantly."
        actions={<>
          <input aria-label="Project name" value={model.name} onChange={(e) => update({ name: e.target.value })} className="rounded-md border border-line bg-surface px-2 py-1.5 text-sm" />
          <Button onClick={save}>Save project</Button>
          <Button disabled={!ok} onClick={() => exportCashflowXlsx(model.name, cf, model.i, model.txns)}>Excel (formulas)</Button>
          <Button disabled={!ok} onClick={() => download(`${model.name}.csv`, toCsv([["Period", "Net cash flow", "P/F", "Present value"], ...cf.map((c, t) => [t, c, PF(i, t), c * PF(i, t)])]), "text/csv")}>CSV</Button>
          <Button onClick={() => window.print()}>Print / PDF</Button>
        </>} />
      {msg && <p className="mb-3 text-sm text-pos" aria-live="polite">{msg}</p>}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <Card>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <NumberField label="Interest rate (MARR) per period" unit="%" value={model.i} onChange={(v) => update({ i: v })} />
              <NumberField label="Study period N" unit="periods" value={model.N} integer min={0} max={600} onChange={(v) => Number.isInteger(v) && v >= 0 && v <= 600 && update({ N: v })} help="Extends automatically to the last transaction" />
              <NumberField label="O&M cost escalation" unit="% / period" value={model.escalation} onChange={(v) => Number.isFinite(v) && v > -100 && update({ escalation: v })} help="Applied to operating & maintenance (actual dollars)" />
              <Select label="Template" value="" onChange={(k: string) => { if (k) { const tp = TEMPLATES[k]; const tx = tp.txns(); setModel({ name: tp.label, i: tp.i, txns: tx, N: Math.max(...tx.map((x) => x.t)), escalation: 0 }); setProject(null); } }} options={[{ value: "", label: "Load a template…" }, ...Object.entries(TEMPLATES).map(([k, v]) => ({ value: k, label: v.label }))]} />
            </div>
          </Card>

          {"err" in result && <ErrorBox message={result.err} />}
          {ok && (
            <div className="grid grid-cols-2 gap-2 xl:hidden" aria-label="Key results">
              <Kpi primary label={`PW at ${pct(i)}`} value={money(ok.m.pw)} />
              <Kpi label="IRR" value={ok.m.irr.status === "unique" ? pct(ok.m.irr.irr) : ok.m.irr.status === "multiple" ? "Multiple" : "None"} />
              <Kpi label="Annual worth" value={ok.m.aw === null ? "n/a" : money(ok.m.aw)} />
              <Kpi label="Decision" value={ok.m.pw >= 0 ? "Accept" : "Reject"} tone={ok.m.pw >= 0 ? "pos" : "neg"} />
            </div>
          )}
          <Card><CashFlowDiagram cf={cf} onEdit={editNet} i={Number.isFinite(i) && i > -1 ? i : undefined} /></Card>

          <Tabs tabs={[{ id: "model", label: "Transactions" }, { id: "solution", label: "Solution & methods" }, { id: "charts", label: "Analytical charts" }]} value={tab} onChange={setTab} />

          {tab === "model" && (
            <div className="space-y-4">
              <Card title="Add with a generator"><Generator onAdd={(t) => update({ txns: [...model.txns, ...t] })} /></Card>
              <Card title={`Transactions by period (${model.txns.length})`} actions={<Button variant="danger" onClick={() => update({ txns: [] })}>Clear all</Button>}>
                <div className="max-h-[520px] overflow-auto">
                  <table className="num w-full text-sm">
                    <thead className="sticky top-0 bg-surface text-xs text-soft"><tr><th className="py-1 text-left">t</th><th className="text-left">Category</th><th className="text-left">Label</th><th className="text-right">Amount</th><th /></tr></thead>
                    <tbody>
                      {byPeriod.map((p) => (
                        <FragmentRows key={p.t} p={p} setTxn={setTxn} remove={(tid) => update({ txns: model.txns.filter((x) => x.id !== tid) })} add={() => update({ txns: [...model.txns, { id: id(), t: p.t, category: "Other", label: "", amount: 0 }] })} />
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="mt-2 text-xs text-soft">Signs: receipts positive, payments negative. Period 0 (highlighted) is the present. Escalation, if set, multiplies O&M amounts by (1 + e)^t.</p>
              </Card>
              <Card title="Bulk text or CSV input">
                <div className="grid gap-3 md:grid-cols-2">
                  <div>
                    <label className="text-sm font-medium" htmlFor="bulk">Paste net cash flows, period 0 first</label>
                    <textarea id="bulk" value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={"-50000\n12000\n12000\n…"} className="num mt-1 h-28 w-full rounded-md border border-line bg-bg p-2 text-sm" />
                    {bulkErr && <p className="text-xs text-neg">{bulkErr}</p>}
                    <Button className="mt-1" onClick={applyBulk}>Replace model with these values</Button>
                  </div>
                  <div>
                    <label className="text-sm font-medium" htmlFor="csvfile">Import CSV</label>
                    <p className="text-xs text-soft">Either columns <code>period,category,label,amount</code> with a header, or one net cash flow per row.</p>
                    <input id="csvfile" type="file" accept=".csv,text/csv" className="mt-2 text-sm" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importCsv(f); }} />
                  </div>
                </div>
              </Card>
            </div>
          )}
          {tab === "solution" && ok && <SolutionView sol={ok.sol} cf={cf} i={i} />}
          {tab === "charts" && ok && <Charts cf={cf} i={i} m={ok.m} catPw={catPw} />}
        </div>

        <aside className="space-y-3 xl:sticky xl:top-[68px] xl:h-fit">
          {ok ? <Results m={ok.m} i={i} marrPct={model.i} /> : <Card><p className="text-sm text-soft">Results appear when the inputs are valid.</p></Card>}
          {s.mode === "learning" && <Card><p className="text-xs text-soft">Tip: click any arrow in the diagram to change that period's net cash flow. The faint bars beside each arrow show its present value at the MARR.</p></Card>}
        </aside>
      </div>
    </div>
  );
}

function FragmentRows({ p, setTxn, remove, add }: { p: { t: number; txns: Txn[]; net: number }; setTxn: (id: string, x: Partial<Txn>) => void; remove: (id: string) => void; add: () => void }) {
  return (
    <>
      {p.txns.map((x, k) => (
        <tr key={x.id} className={p.t === 0 ? "bg-accent-soft/50" : ""}>
          <td className="py-0.5 pr-2 align-middle text-soft">{k === 0 ? p.t : ""}</td>
          <td className="pr-2"><select aria-label={`Category, period ${p.t}`} value={x.category} onChange={(e) => setTxn(x.id, { category: e.target.value })} className="w-full rounded border border-line bg-bg px-1 py-0.5 text-xs">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></td>
          <td className="pr-2"><input aria-label={`Label, period ${p.t}`} value={x.label} onChange={(e) => setTxn(x.id, { label: e.target.value })} className="w-full rounded border border-line bg-bg px-1 py-0.5 text-xs" /></td>
          <td className="pr-1"><AmountCell value={x.amount} label={`Amount, period ${p.t}`} onChange={(v) => setTxn(x.id, { amount: v })} /></td>
          <td><button aria-label="Delete transaction" onClick={() => remove(x.id)} className="px-1.5 text-soft hover:text-neg">×</button></td>
        </tr>
      ))}
      <tr className="border-b border-line">
        <td className="py-1 text-soft">{p.txns.length === 0 ? p.t : ""}</td>
        <td colSpan={2}><button onClick={add} className="text-xs text-accent hover:underline">+ add to period {p.t}</button></td>
        <td className={`py-1 pr-1 text-right text-xs font-semibold ${p.net < 0 ? "text-neg" : ""}`}>Net {money(p.net)}</td><td />
      </tr>
    </>
  );
}

function AmountCell({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  const [t, setT] = useState(String(value));
  useEffect(() => { if (parseNumber(t) !== value) setT(String(value)); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const bad = !Number.isFinite(parseNumber(t));
  return <input aria-label={label} aria-invalid={bad} inputMode="decimal" value={t} onChange={(e) => { setT(e.target.value); onChange(parseNumber(e.target.value)); }} className={`num w-28 rounded border bg-bg px-1 py-0.5 text-right text-xs ${bad ? "border-neg" : "border-line"}`} />;
}

function Results({ m, i, marrPct }: { m: Metrics; i: number; marrPct: number }) {
  const irr = m.irr;
  return (
    <>
      <Kpi primary label={`Present worth at ${pct(i)}`} value={money(m.pw)} />
      <div className="grid grid-cols-2 gap-2">
        <Kpi label={`Annual worth (${m.N} periods)`} value={m.aw === null ? "n/a" : money(m.aw)} tone={(m.aw ?? 0) >= 0 ? "pos" : "neg"} />
        <Kpi label={`Future worth at ${m.N}`} value={money(m.fw)} tone={m.fw >= 0 ? "pos" : "neg"} />
        <Kpi label="IRR" value={irr.status === "unique" ? pct(irr.irr) : irr.status === "multiple" ? "Multiple" : "None"} note={irr.status === "multiple" ? irr.roots.map((r) => pct(r)).join(", ") : undefined} />
        <Kpi label="MIRR (at MARR)" value={m.mirr === null ? "n/a" : pct(m.mirr)} />
        <Kpi label="Simple payback" value={m.payback === null ? "Not reached" : fixed(m.payback, 2)} />
        <Kpi label="Discounted payback" value={m.discountedPayback === null ? "Not reached" : fixed(m.discountedPayback, 2)} />
      </div>
      <Card>
        <h3 className="text-sm font-semibold">Decision</h3>
        <p className={`mt-1 text-sm font-medium ${m.pw >= 0 ? "text-pos" : "text-neg"}`}>{m.pw >= 0 ? "Accept" : "Reject"}: PW {m.pw >= 0 ? "≥" : "<"} 0 at MARR {num(marrPct, 4)}%.</p>
        <p className="mt-1 text-xs text-soft">Decision rule: for a single (independent) investment, accept when PW ≥ 0 at the MARR. {irr.message}{irr.signChanges > 1 ? ` The series changes sign ${irr.signChanges} times${irr.norstrom ? ", but Norstrom's criterion guarantees a unique positive IRR" : ""}.` : ""}</p>
      </Card>
    </>
  );
}

function Charts({ cf, i, m, catPw }: { cf: number[]; i: number; m: Metrics; catPw: { c: string; v: number }[] }) {
  const hi = Math.max(0.3, (m.irr.roots.length ? Math.max(...m.irr.roots) : 0) * 1.5, i * 2);
  let profile: { rate: number; pw: number }[] = [];
  try { profile = pwProfile(cf, Math.max(-0.5, Math.min(0, i - 0.1)), hi, 80); } catch { profile = []; }
  let cum = 0;
  const rows = cf.map((c, t) => { cum += c; return { t, cumulative: cum, runningPW: 0, pv: c * PF(i, t) }; });
  let r = 0; rows.forEach((x) => { r += x.pv; x.runningPW = r; });
  const annual = m.aw;
  return (
    <div className="space-y-4">
      <Card><SignedBars data={rows.map((x) => ({ t: x.t, pv: x.pv }))} x="t" y="pv" title="Discounted cash flow diagram (present values)" xLabel="Period" yLabel="Present value" /></Card>
      <Card><Chart spec={{ type: "line", title: "Cumulative cash flow and running present worth", data: rows, x: "t", xLabel: "Period", yLabel: "Amount", ys: [{ key: "cumulative", label: "Cumulative (undiscounted)" }, { key: "runningPW", label: "Running PW" }], money: true, refY: 0 }} /></Card>
      <Card>
        <Chart spec={{ type: "line", title: "Present worth profile (PW vs interest rate)", data: profile.map((p) => ({ rate: Number((p.rate * 100).toFixed(2)), pw: p.pw })), x: "rate", xLabel: "Interest rate %", yLabel: "PW", ys: [{ key: "pw", label: "PW" }], money: true, refY: 0 }} />
        <p className="mt-1 text-xs text-soft">The curve crosses zero at each IRR{m.irr.roots.length ? ` (${m.irr.roots.map((x) => pct(x)).join(", ")})` : " — here it never does"}. At the MARR ({pct(i)}) PW = {money(pw(cf, i))}.</p>
      </Card>
      {annual !== null && <Card><Chart spec={{ type: "bar", title: "Annual equivalent cash flow", data: Array.from({ length: m.N }, (_, k) => ({ t: k + 1, aw: annual })), x: "t", xLabel: "Period", yLabel: "AW", ys: [{ key: "aw", label: "Annual worth" }], money: true }} /></Card>}
      {catPw.length > 0 && <Card title="Present worth by category"><DataTable head={["Category", "PW at MARR"]} rows={catPw.map((x) => [x.c, money(x.v)])} /></Card>}
    </div>
  );
}
