import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { monteCarlo, oneWay, rollback, tornado, twoWay, type Dist, type TreeNode } from "../engine/analysis";
import { PA, PF } from "../engine/factors";
import { calculatorById } from "../registry/calculators";
import { money, num, pct } from "../lib/format";
import { unstash } from "../lib/projects";
import { Button, Card, ErrorBox, Kpi, NumberField, PageHeader, Select, Tabs } from "../components/ui";
import { Chart, ExportPng } from "../components/charts";
import CalculatorView from "../components/CalculatorView";

interface Base { P: number; A: number; S: number; n: number; i: number; }
const PARAMS = [{ key: "P", label: "First cost" }, { key: "A", label: "Annual net cash flow" }, { key: "S", label: "Salvage" }, { key: "i", label: "MARR" }, { key: "n", label: "Life" }] as const;
/** PW of −P + A(P/A) + S(P/F). Life is rounded to whole periods; i is in percent. */
const model = (v: Record<string, number>) => { const n = Math.max(1, Math.round(v.n)); const i = v.i / 100; return -v.P + v.A * PA(i, n) + v.S * PF(i, n); };

function BaseInputs({ b, set }: { b: Base; set: (b: Base) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
      <NumberField label="First cost P" unit="$" value={b.P} onChange={(v) => set({ ...b, P: v })} />
      <NumberField label="Annual net cash flow A" unit="$" value={b.A} onChange={(v) => set({ ...b, A: v })} />
      <NumberField label="Salvage S" unit="$" value={b.S} onChange={(v) => set({ ...b, S: v })} />
      <NumberField label="Life n" unit="years" integer min={1} max={200} value={b.n} onChange={(v) => set({ ...b, n: v })} />
      <NumberField label="MARR i" unit="%" value={b.i} onChange={(v) => set({ ...b, i: v })} />
    </div>
  );
}
const validBase = (b: Base) => [b.P, b.A, b.S, b.n, b.i].every(Number.isFinite) && b.i > -100 && Number.isInteger(b.n) && b.n >= 1;

function TornadoSvg({ base, bars }: { base: number; bars: { label: string; low: number; high: number; lowInput: number; highInput: number; key: string }[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const W = 760, rowH = 34, H = bars.length * rowH + 40, left = 170, right = 16;
  const all = bars.flatMap((b) => [b.low, b.high]).concat(base);
  const lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const x = (v: number) => left + ((v - lo) / span) * (W - left - right);
  const label = (v: number, edge: number, inside: boolean, anchorEnd: boolean, y: number) => (
    <text x={inside ? (anchorEnd ? edge - 5 : edge + 5) : anchorEnd ? edge + 5 : edge - 5} y={y + 16} textAnchor={inside === anchorEnd ? "end" : "start"} fontSize={11} fill={inside ? "#fff" : "var(--soft)"}>{money(v, 0)}</text>
  );
  return (
    <div ref={ref}>
      <div className="mb-1 flex items-center justify-between"><h3 className="text-sm font-medium">Tornado diagram (PW)</h3><ExportPng targetRef={ref} name="tornado" /></div>
      <svg data-export viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: W }} role="img" aria-label="Tornado diagram">
        {lo < 0 && hi > 0 && <line x1={x(0)} x2={x(0)} y1={10} y2={H - 20} stroke="var(--neg)" strokeWidth={1} />}
        {bars.map((b, k) => {
          const y = 14 + k * rowH;
          const l = Math.min(b.low, b.high), h = Math.max(b.low, b.high);
          const wl = x(base) - x(l), wh = x(h) - x(base);
          return (
            <g key={b.key}>
              <text x={left - 10} y={y + 16} textAnchor="end" fontSize={12} fill="var(--ink)">{b.label}</text>
              <rect x={x(l)} y={y + 2} width={Math.max(1, wl)} height={rowH - 10} fill="var(--chart-2)"><title>{`${b.label}: PW from ${money(l)} to ${money(base)}`}</title></rect>
              <rect x={x(base)} y={y + 2} width={Math.max(1, wh)} height={rowH - 10} fill="var(--chart-1)"><title>{`${b.label}: PW from ${money(base)} to ${money(h)}`}</title></rect>
              {label(l, x(l), wl > 70, false, y)}
              {label(h, x(h), wh > 70, true, y)}
            </g>
          );
        })}
        <line x1={x(base)} x2={x(base)} y1={10} y2={H - 20} stroke="var(--ink)" strokeDasharray="4 3" />
        <text x={x(base)} y={H - 6} textAnchor="middle" fontSize={11} fill="var(--soft)">base {money(base, 0)}</text>
      </svg>
    </div>
  );
}

function Heatmap({ xs, grid, xl, yl }: { xs: number[]; grid: number[][]; xl: string; yl: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const n = xs.length, cell = 46, L = 70, T = 20, W = L + n * cell + 10, H = T + n * cell + 50;
  const max = Math.max(...grid.flat().map(Math.abs), 1);
  const color = (v: number) => { const a = Math.min(1, Math.abs(v) / max); return v >= 0 ? `color-mix(in srgb, var(--pos) ${15 + a * 75}%, var(--surface))` : `color-mix(in srgb, var(--neg) ${15 + a * 75}%, var(--surface))`; };
  return (
    <div ref={ref} className="overflow-x-auto">
      <div className="mb-1 flex items-center justify-between"><h3 className="text-sm font-medium">Two-way sensitivity heatmap (PW)</h3><ExportPng targetRef={ref} name="heatmap" /></div>
      <svg data-export viewBox={`0 0 ${W} ${H}`} width={W} className="max-w-full" role="img" aria-label="Sensitivity heatmap">
        {grid.map((row, j) => row.map((v, k) => (
          <g key={`${j}-${k}`}>
            <rect x={L + k * cell} y={T + (n - 1 - j) * cell} width={cell - 2} height={cell - 2} rx={3} fill={color(v)}><title>{`${xl} ${pct(xs[k], 0)}, ${yl} ${pct(xs[j], 0)}: PW ${money(v)}`}</title></rect>
            <text x={L + k * cell + cell / 2 - 1} y={T + (n - 1 - j) * cell + cell / 2 + 3} textAnchor="middle" fontSize={9} fill="var(--ink)">{num(v / 1000, 1)}k</text>
          </g>
        )))}
        {xs.map((x, k) => <text key={"x" + k} x={L + k * cell + cell / 2} y={T + n * cell + 14} textAnchor="middle" fontSize={10} fill="var(--soft)">{x > 0 ? "+" : ""}{Math.round(x * 100)}%</text>)}
        {xs.map((y, j) => <text key={"y" + j} x={L - 6} y={T + (n - 1 - j) * cell + cell / 2 + 3} textAnchor="end" fontSize={10} fill="var(--soft)">{y > 0 ? "+" : ""}{Math.round(y * 100)}%</text>)}
        <text x={L + (n * cell) / 2} y={H - 8} textAnchor="middle" fontSize={11} fill="var(--ink)">{xl} (change from base)</text>
        <text x={14} y={T + (n * cell) / 2} textAnchor="middle" fontSize={11} fill="var(--ink)" transform={`rotate(-90 14 ${T + (n * cell) / 2})`}>{yl}</text>
      </svg>
    </div>
  );
}

function Sensitivity({ b }: { b: Base }) {
  const [range, setRange] = useState(20);
  const [px, setPx] = useState<string>("A"), [py, setPy] = useState<string>("P");
  const r = useMemo(() => {
    try {
      if (!validBase(b)) throw new Error("Check the base inputs.");
      if (!(range > 0 && range < 100)) throw new Error("Range must be between 0 and 100%.");
      const params = PARAMS.map((p) => ({ key: p.key, label: p.label, base: b[p.key as keyof Base] }));
      const t = tornado(params, model, range / 100);
      const bv = { P: b.P, A: b.A, S: b.S, n: b.n, i: b.i };
      const spider = Array.from({ length: 21 }, (_, k) => {
        const p = -range / 100 + (2 * range / 100 * k) / 20;
        const row: Record<string, number> = { pct: Math.round(p * 100) };
        params.forEach((q) => { row[q.label] = oneWay(q, model, bv, p, p, 1)[0].y; });
        return row;
      });
      const X = params.find((p) => p.key === px)!, Y = params.find((p) => p.key === py)!;
      const tw = twoWay(X, Y, model, bv, range / 100, 8);
      return { t, spider, tw, X, Y, params };
    } catch (e) { return { err: (e as Error).message }; }
  }, [b, range, px, py]);
  return (
    <div className="space-y-4">
      <Card><div className="max-w-xs"><NumberField label="Vary each input by ±" unit="%" value={range} onChange={setRange} /></div></Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {r.t && (<>
        <Card>
          <TornadoSvg base={r.t.base} bars={r.t.bars} />
          <p className="mt-1 text-xs text-soft">Inputs ranked by PW swing. The most influential: <b>{r.t.bars[0].label}</b>. {r.t.bars.some((x) => Math.min(x.low, x.high) < 0) && r.t.base >= 0 ? "Bars crossing the red zero line can flip the decision within the tested range." : ""} Life is rounded to whole years.</p>
        </Card>
        <Card><Chart spec={{ type: "line", title: "Spider plot: PW vs % change in each input", data: r.spider!, x: "pct", xLabel: "% change from base", yLabel: "PW", ys: r.params!.map((p) => ({ key: p.label, label: p.label })), money: true, refY: 0 }} /></Card>
        <Card>
          <div className="mb-3 grid max-w-md grid-cols-2 gap-3">
            <Select label="Horizontal input" value={px} onChange={setPx} options={PARAMS.map((p) => ({ value: p.key, label: p.label }))} />
            <Select label="Vertical input" value={py} onChange={setPy} options={PARAMS.map((p) => ({ value: p.key, label: p.label }))} />
          </div>
          <Heatmap xs={r.tw!.xs} grid={r.tw!.grid} xl={r.X!.label} yl={r.Y!.label} />
          <p className="mt-1 text-xs text-soft">Green: PW ≥ 0 (accept); red: PW &lt; 0. The boundary between colours is the two-way break-even line.</p>
        </Card>
      </>)}
    </div>
  );
}

function MonteCarloTab({ b }: { b: Base }) {
  const [aMin, setAMin] = useState(b.A * 0.7), [aMode, setAMode] = useState(b.A), [aMax, setAMax] = useState(b.A * 1.15);
  const [pMin, setPMin] = useState(b.P * 0.95), [pMax, setPMax] = useState(b.P * 1.15);
  const [sMean, setSMean] = useState(b.S), [sSd, setSSd] = useState(Math.abs(b.S) * 0.3);
  const [trials, setTrials] = useState(10000), [seed, setSeed] = useState(2026);
  const [run, setRun] = useState(0);
  const r = useMemo(() => {
    try {
      if (!validBase(b)) throw new Error("Check the base inputs.");
      const d: Record<string, Dist> = { A: { type: "triangular", min: aMin, mode: aMode, max: aMax }, P: { type: "uniform", min: pMin, max: pMax }, S: { type: "normal", mean: sMean, sd: sSd }, n: { type: "fixed", value: b.n }, i: { type: "fixed", value: b.i } };
      return { mc: monteCarlo(d, model, trials, seed + run) };
    } catch (e) { return { err: (e as Error).message }; }
  }, [b, aMin, aMode, aMax, pMin, pMax, sMean, sSd, trials, seed, run]);
  const mc = r.mc;
  return (
    <div className="space-y-4">
      <Card title="Input distributions">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
          <NumberField label="A: min" unit="$" value={aMin} onChange={setAMin} />
          <NumberField label="A: most likely" unit="$" value={aMode} onChange={setAMode} />
          <NumberField label="A: max" unit="$" value={aMax} onChange={setAMax} />
          <NumberField label="P: min (uniform)" unit="$" value={pMin} onChange={setPMin} />
          <NumberField label="P: max" unit="$" value={pMax} onChange={setPMax} />
          <NumberField label="S: mean (normal)" unit="$" value={sMean} onChange={setSMean} />
          <NumberField label="S: std dev" unit="$" value={sSd} onChange={setSSd} />
          <NumberField label="Trials" integer min={100} max={200000} value={trials} onChange={setTrials} />
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <div className="w-32"><NumberField label="Random seed" integer value={seed} onChange={setSeed} /></div>
          <Button onClick={() => setRun((x) => x + 1)}>Re-run with next seed</Button>
          <span className="text-xs text-soft">Annual cash flow: triangular · first cost: uniform · salvage: normal · life and MARR fixed at base. Inputs are sampled independently.</span>
        </div>
      </Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {mc && (<>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Kpi primary label="Expected PW (mean)" value={money(mc.mean)} />
          <Kpi label="Std deviation" value={money(mc.sd)} />
          <Kpi label="P(PW < 0)" value={pct(mc.pNegative, 2)} tone={mc.pNegative > 0.2 ? "neg" : "pos"} />
          <Kpi label="5th percentile" value={money(mc.p5)} />
          <Kpi label="95th percentile" value={money(mc.p95)} />
        </div>
        <Card><Chart spec={{ type: "bar", title: "Distribution of present worth", data: mc.histogram.map((h) => ({ pw: Math.round((h.x0 + h.x1) / 2), count: h.count })), x: "pw", xLabel: "PW (bin midpoint, $)", yLabel: "Trials", ys: [{ key: "count", label: "Trials" }] }} /></Card>
        <Card><Chart spec={{ type: "line", title: "Cumulative probability of PW", data: Array.from({ length: 51 }, (_, k) => { const idx = Math.min(mc.values.length - 1, Math.floor((k / 50) * (mc.values.length - 1))); return { pw: Math.round(mc.values[idx]), p: k / 50 }; }), x: "pw", xLabel: "PW ($)", yLabel: "P(PW ≤ x)", ys: [{ key: "p", label: "Cumulative probability" }] }} />
          <p className="mt-1 text-xs text-soft">Median {money(mc.p50)}; range {money(mc.min)} to {money(mc.max)}. Monte Carlo estimates have sampling error (≈ {money(mc.sd / Math.sqrt(trials))} on the mean).</p></Card>
      </>)}
    </div>
  );
}

interface Opt { label: string; cost: number; outcomes: { label: string; p: number; value: number }[]; }
function DecisionTree() {
  const [opts, setOpts] = useState<Opt[]>([
    { label: "Build large plant", cost: 0, outcomes: [{ label: "High demand", p: 0.6, value: 900000 }, { label: "Low demand", p: 0.4, value: -300000 }] },
    { label: "Build small plant", cost: 0, outcomes: [{ label: "High demand", p: 0.6, value: 450000 }, { label: "Low demand", p: 0.4, value: 50000 }] },
    { label: "Do nothing", cost: 0, outcomes: [{ label: "—", p: 1, value: 0 }] },
  ]);
  const r = useMemo(() => {
    try {
      const tree: TreeNode = { kind: "decision", label: "Decision", children: opts.map((o) => ({ label: o.label, cost: o.cost, node: { kind: "chance", label: o.label, children: o.outcomes.map((x) => ({ label: x.label, p: x.p, node: { kind: "terminal", label: x.label, value: x.value } })) } })) };
      const res = rollback(tree);
      const evs = opts.map((o) => o.outcomes.reduce((s, x) => s + x.p * x.value, 0) - o.cost);
      return { res, evs };
    } catch (e) { return { err: (e as Error).message }; }
  }, [opts]);
  const set = (k: number, p: Partial<Opt>) => setOpts(opts.map((o, j) => (j === k ? { ...o, ...p } : o)));
  const rows = opts.reduce((s, o) => s + o.outcomes.length, 0);
  const H = Math.max(160, rows * 34 + 20), W = 680;
  let yCursor = 16;
  return (
    <div className="space-y-4">
      <Card title="Decision tree (one decision, chance outcomes)">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Decision tree">
          <rect x={10} y={H / 2 - 12} width={24} height={24} fill="var(--brand)" />
          {opts.map((o, k) => {
            const ys = o.outcomes.map(() => (yCursor += 34) - 34 + 10);
            const cy = (ys[0] + ys[ys.length - 1]) / 2;
            const best = r.res?.best === o.label;
            return (
              <g key={k}>
                <line x1={34} y1={H / 2} x2={230} y2={cy} stroke={best ? "var(--accent)" : "var(--soft)"} strokeWidth={best ? 3 : 1.5} />
                <text x={120} y={(H / 2 + cy) / 2 - 6} fontSize={11} fill="var(--ink)">{o.label}{o.cost ? ` (−${money(o.cost, 0)})` : ""}</text>
                <circle cx={240} cy={cy} r={10} fill="var(--chart-3)" />
                <text x={240} y={cy - 14} textAnchor="middle" fontSize={10} fill="var(--soft)">EV {r.evs ? money(r.evs[k], 0) : "—"}</text>
                {o.outcomes.map((x, j) => (
                  <g key={j}>
                    <line x1={250} y1={cy} x2={470} y2={ys[j]} stroke="var(--soft)" />
                    <text x={330} y={(cy + ys[j]) / 2 - 3} fontSize={10} fill="var(--soft)">{x.label} p={x.p}</text>
                    <path d={`M470 ${ys[j]} l14 -8 v16 z`} fill="var(--soft)" />
                    <text x={490} y={ys[j] + 4} fontSize={11} fill={x.value >= 0 ? "var(--pos)" : "var(--neg)"}>{money(x.value, 0)}</text>
                  </g>
                ))}
              </g>
            );
          })}
        </svg>
        <p className="text-xs text-soft">■ decision node · ● chance node · ▶ outcome (PW). Rollback: expected value at chance nodes, best value at the decision node.</p>
      </Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {r.res && <div className="rounded-md bg-pos/10 px-3 py-2 text-sm font-medium text-pos">Best: {r.res.best} with expected value {money(r.res.value)}. Expected value ignores risk attitude; compare the spread of outcomes too.</div>}
      <Card title="Edit the tree">
        {opts.map((o, k) => (
          <div key={k} className="mb-3 rounded-md border border-line p-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_160px_auto]">
              <input aria-label="Option" value={o.label} onChange={(e) => set(k, { label: e.target.value })} className="rounded border border-line bg-bg px-2 py-1 text-sm font-medium" />
              <NumberField label="Branch cost" unit="$" value={o.cost} onChange={(v) => set(k, { cost: v })} />
              <Button variant="danger" disabled={opts.length <= 1} onClick={() => setOpts(opts.filter((_, j) => j !== k))}>Remove</Button>
            </div>
            {o.outcomes.map((x, j) => (
              <div key={j} className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-[1fr_110px_160px_auto]">
                <input aria-label="Outcome" value={x.label} onChange={(e) => set(k, { outcomes: o.outcomes.map((y, q) => (q === j ? { ...y, label: e.target.value } : y)) })} className="rounded border border-line bg-bg px-2 py-1 text-sm" />
                <NumberField label="Probability" value={x.p} min={0} max={1} onChange={(v) => set(k, { outcomes: o.outcomes.map((y, q) => (q === j ? { ...y, p: v } : y)) })} />
                <NumberField label="Outcome PW" unit="$" value={x.value} onChange={(v) => set(k, { outcomes: o.outcomes.map((y, q) => (q === j ? { ...y, value: v } : y)) })} />
                <Button variant="ghost" disabled={o.outcomes.length <= 1} onClick={() => set(k, { outcomes: o.outcomes.filter((_, q) => q !== j) })}>×</Button>
              </div>
            ))}
            <Button variant="ghost" className="mt-1 text-xs" onClick={() => set(k, { outcomes: [...o.outcomes, { label: "Outcome", p: 0, value: 0 }] })}>+ outcome</Button>
          </div>
        ))}
        <Button onClick={() => setOpts([...opts, { label: `Option ${opts.length + 1}`, cost: 0, outcomes: [{ label: "Outcome", p: 1, value: 0 }] }])}>+ Option</Button>
      </Card>
    </div>
  );
}

export default function RiskLab() {
  const [params, setParams] = useSearchParams();
  const [b, setB] = useState<Base>(() => unstash<Base>("risk") ?? { P: 50000, A: 12000, S: 6000, n: 6, i: 8 });
  type T = "sensitivity" | "breakeven" | "montecarlo" | "scenarios" | "tree";
  const tab = (params.get("tab") as T) || "sensitivity";
  return (
    <div>
      <PageHeader title="Risk & Decision Laboratory" subtitle="Which assumptions matter, where the decision flips, and how likely a loss is." />
      {(tab === "sensitivity" || tab === "montecarlo") && <Card className="mb-4" title="Base case: PW = −P + A(P/A, i, n) + S(P/F, i, n)"><BaseInputs b={b} set={setB} />{validBase(b) && <p className="num mt-2 text-sm">Base PW = <b>{money(model(b as unknown as Record<string, number>))}</b></p>}</Card>}
      <Tabs<T> tabs={[{ id: "sensitivity", label: "Sensitivity" }, { id: "breakeven", label: "Break-even" }, { id: "montecarlo", label: "Monte Carlo" }, { id: "scenarios", label: "Scenarios" }, { id: "tree", label: "Decision tree" }]} value={tab} onChange={(t) => setParams({ tab: t })} />
      {tab === "sensitivity" && <Sensitivity b={b} />}
      {tab === "breakeven" && <div className="space-y-6"><CalculatorView calc={calculatorById("breakeven-investment")!} initial={{ P: b.P, A: b.A, S: b.S, i: b.i, n: b.n }} /><CalculatorView calc={calculatorById("breakeven-quantity")!} /></div>}
      {tab === "montecarlo" && <MonteCarloTab key={JSON.stringify(b)} b={b} />}
      {tab === "scenarios" && <CalculatorView calc={calculatorById("expected-pw")!} />}
      {tab === "tree" && <DecisionTree />}
    </div>
  );
}
