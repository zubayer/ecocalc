import { useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CASES, caseSeries, type CaseStudy } from "../content/cases";
import { metrics } from "../engine/cashflow";
import { tornado } from "../engine/analysis";
import { PA, PF, PG } from "../engine/factors";
import { money, pct, fixed } from "../lib/format";
import { stash } from "../lib/projects";
import { Card, ErrorBox, Kpi, NumberField, PageHeader } from "../components/ui";
import { CashFlowDiagram } from "../components/charts";

export function Cases() {
  return (
    <div>
      <PageHeader title="Industrial Case Studies" subtitle="Editable, realistic engineering investment cases. All data are hypothetical and chosen for teaching." />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {CASES.map((c) => {
          const m = metrics(caseSeries(c), c.marr);
          return (
            <Link key={c.id} to={`/cases/${c.id}`} className="rounded-lg border border-line bg-surface p-3 hover:border-accent">
              <div className="text-[11px] font-medium uppercase tracking-wide text-soft">{c.sector}</div>
              <div className="text-sm font-semibold">{c.title}</div>
              <div className="mt-0.5 text-xs text-soft">{c.problem}</div>
              <div className="num mt-2 text-xs">PW at {pct(c.marr, 0)}: <b className={m.pw >= 0 ? "text-pos" : "text-neg"}>{money(m.pw, 0)}</b></div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

export function CasePage() {
  const { id } = useParams();
  const base = CASES.find((c) => c.id === id);
  const [c, setC] = useState<CaseStudy | undefined>(base);
  const r = useMemo(() => {
    if (!c) return null;
    try {
      if (![c.P, c.A, c.G, c.S, c.marr].every(Number.isFinite) || !Number.isInteger(c.n) || c.n < 1 || c.n > 100 || c.marr <= -1) throw new Error("Check the inputs (life 1–100 whole years, rate > −100%).");
      const cf = caseSeries(c);
      const m = metrics(cf, c.marr);
      const extrasPw = (c.extras ?? []).filter((e) => e.t <= c.n).reduce((s, e) => s + e.amount * PF(c.marr, e.t), 0);
      const model = (v: Record<string, number>) => -v.P + v.A * PA(v.i, c.n) + c.G * PG(v.i, c.n) + v.S * PF(v.i, c.n) + extrasPw;
      const t = tornado([{ key: "P", label: "First cost", base: c.P }, { key: "A", label: "Annual benefit", base: c.A }, { key: "S", label: "Salvage", base: c.S }, { key: "i", label: "MARR", base: c.marr }], model, 0.2);
      return { cf, m, t };
    } catch (e) { return { err: (e as Error).message }; }
  }, [c]);
  if (!c || !base) return <Card><p>Case not found. <Link className="underline" to="/cases">Back</Link></p></Card>;
  const set = (p: Partial<CaseStudy>) => setC({ ...c, ...p });
  return (
    <div className="space-y-4">
      <nav className="text-xs text-soft"><Link to="/cases" className="hover:underline">Case studies</Link> / {c.sector}</nav>
      <PageHeader title={c.title} subtitle={`${c.problem} (Hypothetical data.)`} actions={r && "cf" in r ? <Link to="/cashflow" onClick={() => stash("cashflow", { cf: r.cf, i: c.marr * 100, name: c.title })} className="rounded-md border border-line px-3 py-1.5 text-sm hover:bg-surface-2">Open in Cash Flow Studio</Link> : undefined} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Business problem and engineering assumptions">
          <ul className="list-disc space-y-1 pl-5 text-sm">{c.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
          {c.extras?.length ? <p className="mt-2 text-xs text-soft">Irregular items: {c.extras.map((e) => `${e.label} ${money(e.amount, 0)} at t = ${e.t}`).join("; ")}.</p> : null}
          <p className="mt-2 text-xs text-soft">Methods: {c.methods.join(", ")}.</p>
        </Card>
        <Card title="Edit the model">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            <NumberField label="First cost" unit="$" value={c.P} onChange={(v) => set({ P: v })} />
            <NumberField label="Annual net benefit (year 1)" unit="$" value={c.A} onChange={(v) => set({ A: v })} />
            <NumberField label="Gradient per year" unit="$" value={c.G} onChange={(v) => set({ G: v })} />
            <NumberField label="Salvage" unit="$" value={c.S} onChange={(v) => set({ S: v })} />
            <NumberField label="Life" unit="years" integer min={1} max={100} value={c.n} onChange={(v) => set({ n: v })} />
            <NumberField label="MARR" unit="%" value={+(c.marr * 100).toFixed(6)} onChange={(v) => set({ marr: v / 100 })} />
          </div>
          <button className="mt-2 text-xs text-accent underline" onClick={() => setC(base)}>Reset to case values</button>
        </Card>
      </div>
      {r && "err" in r && <ErrorBox message={r.err!} />}
      {r && "cf" in r && r.cf && (<>
        <Card><CashFlowDiagram cf={r.cf} /></Card>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Kpi primary label="Present worth" value={money(r.m!.pw)} />
          <Kpi label="Annual worth" value={money(r.m!.aw)} />
          <Kpi label="IRR" value={r.m!.irr.status === "unique" ? pct(r.m!.irr.irr) : r.m!.irr.status} />
          <Kpi label="Simple payback" value={r.m!.payback === null ? "Not reached" : `${fixed(r.m!.payback, 2)} yr`} />
          <Kpi label="Discounted payback" value={r.m!.discountedPayback === null ? "Not reached" : `${fixed(r.m!.discountedPayback, 2)} yr`} />
        </div>
        <Card title="Sensitivity (±20%)">
          <table className="num w-full text-sm"><thead><tr className="text-left text-soft"><th>Input</th><th className="text-right">PW at −20%</th><th className="text-right">PW at +20%</th><th className="text-right">Swing</th></tr></thead>
            <tbody>{r.t!.bars.map((b) => <tr key={b.key} className="border-t border-line"><td className="py-1">{b.label}</td><td className="text-right">{money(b.low, 0)}</td><td className="text-right">{money(b.high, 0)}</td><td className="text-right">{money(b.swing, 0)}</td></tr>)}</tbody></table>
        </Card>
        <Card title="Decision interpretation">
          <p className="text-sm"><b>Mathematical conclusion:</b> at a MARR of {pct(c.marr)} the project's PW is {money(r.m!.pw)}, so it is {r.m!.pw >= 0 ? "economically justified" : "not economically justified"} on the stated estimates. The most influential estimate is <b>{r.t!.bars[0].label.toLowerCase()}</b>; {r.t!.bars.some((b) => Math.sign(b.low) !== Math.sign(b.high)) ? "a ±20% error in it can reverse the decision, so refine it before committing." : "the decision holds across ±20% changes in each estimate."}</p>
          <p className="mt-2 text-sm"><b>Practical engineering considerations</b> (not in the numbers): {c.practical.join("; ")}.</p>
        </Card>
      </>)}
    </div>
  );
}
