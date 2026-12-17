import { useMemo, useState } from "react";
import { metrics, discountTable } from "../engine/cashflow";
import { solvePresentWorth } from "../registry/solution";
import { money, pct, fixed, parseSeries } from "../lib/format";
import { exportCashflowXlsx, toCsv } from "../lib/exporter";
import { Button, Card, DataTable, ErrorBox, NumberField, PageHeader, TeX, download } from "../components/ui";
import { CashFlowDiagram } from "../components/charts";

export default function ExportCenter() {
  const [title, setTitle] = useState("Equipment investment evaluation");
  const [text, setText] = useState("-50000, 12000, 12000, 12000, 12000, 12000, 18000");
  const [iPct, setI] = useState(8);
  const [author, setAuthor] = useState("");
  const r = useMemo(() => {
    try {
      const p = parseSeries(text);
      if (p.bad !== null) throw new Error(`“${p.bad}” is not a number.`);
      if (p.values.length < 2) throw new Error("Enter at least two cash flows.");
      if (!(iPct > -100)) throw new Error("Interest rate must exceed −100%.");
      const i = iPct / 100;
      return { cf: p.values, i, m: metrics(p.values, i), sol: solvePresentWorth(p.values, i, title) };
    } catch (e) { return { err: (e as Error).message }; }
  }, [text, iPct, title]);
  const ok = r.cf ? r : null;
  const textReport = () => ok && [
    `${title}`, author ? `Prepared by: ${author}` : "", `Date: ${new Date().toLocaleDateString()}`, "",
    "INPUTS", `MARR: ${pct(ok.i, 4)}`, ...ok.cf.map((c, t) => `t=${t}: ${money(c)}`), "",
    "EQUATION", ok.sol.substitution.replace(/\\[a-z]+|[{}]/g, " ").replace(/\s+/g, " "), "",
    "STEPS", ...ok.sol.steps, "", "RESULTS", `PW = ${money(ok.m.pw)}`, `AW = ${money(ok.m.aw)}`, `FW = ${money(ok.m.fw)}`, `IRR: ${ok.m.irr.message}`, "",
    "DECISION", ok.sol.decision, "", "ASSUMPTIONS", ...ok.sol.assumptions.map((a) => "- " + a),
  ].filter((l) => l !== null).join("\n");
  return (
    <div>
      <PageHeader title="Export & Reporting Center" subtitle="Excel workbooks with live formulas, CSV tables, JSON project files, chart images, and a printable professional report (use your browser's Save as PDF)." />
      <Card className="no-print mb-4" title="Report inputs">
        <div className="grid gap-3 md:grid-cols-4">
          <label className="text-sm md:col-span-2">Title<input value={title} onChange={(e) => setTitle(e.target.value)} className="mt-1 w-full rounded border border-line bg-bg px-2 py-1.5" /></label>
          <label className="text-sm">Prepared by<input value={author} onChange={(e) => setAuthor(e.target.value)} className="mt-1 w-full rounded border border-line bg-bg px-2 py-1.5" /></label>
          <NumberField label="MARR" unit="%" value={iPct} onChange={setI} />
          <label className="text-sm md:col-span-4">Cash flows t = 0…n<input value={text} onChange={(e) => setText(e.target.value)} className="num mt-1 w-full rounded border border-line bg-bg px-2 py-1.5" /></label>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="primary" disabled={!ok} onClick={() => window.print()}>Print / save as PDF</Button>
          <Button disabled={!ok} onClick={() => ok && exportCashflowXlsx(title, ok.cf, iPct)}>Excel workbook (formulas)</Button>
          <Button disabled={!ok} onClick={() => ok && download(`${title}.csv`, toCsv([["t", "Cash flow", "P/F", "PV", "Running PW"], ...discountTable(ok.cf, ok.i).map((x) => [x.t, x.cf, x.factor, x.pv, x.runningPW])]), "text/csv")}>CSV table</Button>
          <Button disabled={!ok} onClick={() => ok && download(`${title}.json`, JSON.stringify({ format: "ecocalc-analysis", version: 1, title, marr: iPct, cashflows: ok.cf, results: { pw: ok.m.pw, aw: ok.m.aw, fw: ok.m.fw, irr: ok.m.irr } }, null, 2), "application/json")}>JSON</Button>
          <Button disabled={!ok} onClick={() => ok && download(`${title}.txt`, textReport() || "", "text/plain")}>Plain-text solution sheet</Button>
          <Button disabled={!ok} onClick={() => ok && download(`${title}-equation.tex`, `% ${title}\n\\[ ${ok.sol.general} \\]\n\\[ ${ok.sol.substitution} \\]\n`, "text/plain")}>Equations (LaTeX)</Button>
        </div>
        <p className="mt-2 text-xs text-soft">Chart images: use the “PNG” button above any chart or diagram in the app. Saved projects export from the Projects page.</p>
      </Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {ok && (
        <article className="mx-auto max-w-4xl space-y-4 rounded-lg border border-line bg-surface p-6 print:border-0 print:p-0">
          <header className="border-b border-line pb-3">
            <h1 className="text-2xl font-semibold">{title}</h1>
            <p className="text-sm text-soft">Engineering economic evaluation · {new Date().toLocaleDateString()}{author ? ` · Prepared by ${author}` : ""} · EcoCalc Studio</p>
          </header>
          <section><h2 className="mb-1 font-semibold">1. Summary</h2><p className="text-sm">At a MARR of {pct(ok.i)}, the present worth is <b>{money(ok.m.pw)}</b> (annual worth {money(ok.m.aw)}). {ok.sol.decision}</p></section>
          <section><h2 className="mb-1 font-semibold">2. Inputs and cash flow diagram</h2><CashFlowDiagram cf={ok.cf} height={180} /></section>
          <section><h2 className="mb-1 font-semibold">3. Equations</h2><TeX block>{ok.sol.general}</TeX><TeX block>{ok.sol.substitution}</TeX></section>
          <section><h2 className="mb-1 font-semibold">4. Calculation steps</h2><ol className="num list-decimal pl-5 text-sm">{ok.sol.steps.map((s) => <li key={s}>{s}</li>)}</ol></section>
          <section className="print-break"><h2 className="mb-1 font-semibold">5. Period-by-period discounting</h2><DataTable head={["t", "Cash flow", "(P/F, i, t)", "Present value", "Running PW"]} rows={discountTable(ok.cf, ok.i).map((x) => [x.t, money(x.cf), fixed(x.factor, 5), money(x.pv), money(x.runningPW)])} /></section>
          <section><h2 className="mb-1 font-semibold">6. Results</h2>
            <ul className="num text-sm"><li>PW = {money(ok.m.pw)}</li><li>AW = {money(ok.m.aw)}</li><li>FW = {money(ok.m.fw)}</li><li>IRR: {ok.m.irr.message}</li><li>MIRR (at MARR): {ok.m.mirr === null ? "n/a" : pct(ok.m.mirr)}</li><li>Simple payback: {ok.m.payback === null ? "not reached" : fixed(ok.m.payback, 2)}; discounted payback: {ok.m.discountedPayback === null ? "not reached" : fixed(ok.m.discountedPayback, 2)}</li></ul>
            <p className="mt-1 text-xs text-soft">Cross-check: {ok.sol.methods.length} independent methods agree within {money(ok.sol.maxDiscrepancy, 6)}.</p></section>
          <section><h2 className="mb-1 font-semibold">7. Decision reasoning</h2><p className="text-sm">{ok.sol.interpretation} Decision rule: accept a single investment when PW ≥ 0 at the MARR. {ok.sol.decision}</p></section>
          <section><h2 className="mb-1 font-semibold">8. Assumptions and limitations</h2><ul className="list-disc pl-5 text-sm">{ok.sol.assumptions.map((a) => <li key={a}>{a}</li>)}</ul></section>
        </article>
      )}
    </div>
  );
}
