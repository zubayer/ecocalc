import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { runCalculator } from "../registry/calculators";
import type { Calculator } from "../registry/types";
import { conceptBySlug } from "../content/academy";
import { useSettings } from "../lib/settings";
import { newId, saveProject, stash } from "../lib/projects";
import { Button, Card, DataTable, ErrorBox, Kpi, NumberField, Select, TeX, formatOutput, download } from "./ui";
import { CashFlowDiagram, Chart } from "./charts";

export default function CalculatorView({ calc, initial }: { calc: Calculator; initial?: Record<string, number> }) {
  const { s } = useSettings();
  const [v, setV] = useState<Record<string, number>>(() => ({ ...Object.fromEntries(calc.fields.map((f) => [f.key, f.default])), ...initial }));
  const [saved, setSaved] = useState("");
  const res = useMemo(() => { try { return { ok: runCalculator(calc, v) }; } catch (e) { return { err: (e as Error).message }; } }, [calc, v]);
  const concept = calc.concept ? conceptBySlug(calc.concept) : undefined;
  const r = res.ok;

  const csv = () => {
    if (!r) return;
    const lines = [["Calculator", calc.title], ...calc.fields.map((f) => [f.label, String(v[f.key])]), [], ["Output", "Value"], ...r.outputs.map((o) => [o.label, typeof o.value === "number" ? String(o.value) : String(o.value ?? "")])];
    if (r.table) lines.push([], r.table.head, ...r.table.rows.map((x) => x.map(String)));
    download(`${calc.id}.csv`, lines.map((l) => l.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"), "text/csv");
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      <Card title="Inputs" className="h-fit xl:sticky xl:top-[68px]">
        <div className="grid grid-cols-2 gap-3 xl:grid-cols-1">
          {calc.fields.map((f) => f.options ? (
            <div key={f.key} className="col-span-2 xl:col-span-1"><Select label={f.label} value={v[f.key]} options={f.options} onChange={(x) => setV((o) => ({ ...o, [f.key]: x }))} /></div>
          ) : (
            <NumberField key={f.key} label={f.label} unit={f.unit} value={v[f.key]} min={f.min} max={f.max} integer={f.integer} help={f.help} onChange={(x) => setV((o) => ({ ...o, [f.key]: x }))} />
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={() => setV(Object.fromEntries(calc.fields.map((f) => [f.key, f.default])))}>Reset</Button>
          <Button disabled={!r} onClick={async () => { await saveProject({ id: newId(), name: calc.title, kind: "calculator", folder: calc.topic, createdAt: Date.now(), updatedAt: Date.now(), data: { calc: calc.id, values: v }, history: [] }, "Created"); setSaved("Saved to Projects."); }}>Save</Button>
          <Button disabled={!r} onClick={csv}>CSV</Button>
          {r?.series && <Link to="/cashflow" onClick={() => stash("cashflow", { cf: r.series, i: v.i !== undefined ? v.i : s.marr })} className="inline-flex min-h-9 items-center rounded-md border border-line px-3 text-sm hover:bg-surface-2">Open in Cash Flow Studio</Link>}
        </div>
        {saved && <p className="mt-2 text-xs text-pos" aria-live="polite">{saved}</p>}
      </Card>

      <div className="space-y-4">
        {res.err && <ErrorBox message={res.err} />}
        {r && (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {r.outputs.map((o) => <Kpi key={o.label} label={o.label} value={formatOutput(o)} primary={o.primary} note={o.note} tone={o.kind === "money" && typeof o.value === "number" && /worth|PW|net/i.test(o.label) ? (o.value >= 0 ? "pos" : "neg") : undefined} />)}
            </div>
            {r.decision && <div className="rounded-md border border-line bg-surface px-3 py-2 text-sm"><b>Decision: </b>{r.decision}</div>}
            {s.mode !== "quick" && (
              <Card title="Formula and substitution">
                {calc.equations.map((e) => <TeX key={e} block>{e}</TeX>)}
                {r.substitution && <p className="num mt-2 rounded bg-surface-2 p-2 text-sm">{r.substitution}</p>}
                {r.notes?.map((n) => <p key={n} className="mt-2 text-sm text-soft">{n}</p>)}
                {r.excel && s.mode !== "learning" && <p className="mt-2 text-xs text-soft">Excel: <code className="font-mono">{r.excel.join("   ")}</code></p>}
                {r.excel && s.mode === "learning" && <p className="mt-2 text-xs text-soft">Spreadsheet check: <code className="font-mono">{r.excel[0]}</code></p>}
              </Card>
            )}
            {r.series && <Card><CashFlowDiagram cf={r.series} /></Card>}
            {r.chart && <Card><Chart spec={r.chart} /></Card>}
            {r.table && <Card title="Table"><DataTable head={r.table.head} rows={r.table.rows} /></Card>}
          </>
        )}
        {concept && s.mode === "learning" && (
          <Card title={`Concept: ${concept.title}`}>
            <p className="text-sm">{concept.simple}</p>
            <p className="mt-1 text-sm text-soft"><b>Analogy:</b> {concept.analogy}</p>
            <ul className="mt-2 list-disc pl-5 text-sm text-soft">{concept.mistakes.map((m) => <li key={m}>{m}</li>)}</ul>
            <Link className="mt-2 inline-block text-sm text-accent underline" to={`/academy/${concept.slug}`}>Open in the Academy</Link>
          </Card>
        )}
        {calc.studio && <p className="text-sm text-soft">More depth: <Link className="text-accent underline" to={calc.studio}>open the full workspace</Link>.</p>}
      </div>
    </div>
  );
}
