import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { factor, FACTOR_CODES, EXCEL_FACTOR, type FactorCode } from "../engine/factors";
import { interpolate } from "../engine/analysis";
import { FACTORS, factorInfo, findFactor, type Sym } from "../registry/formulas";
import { fixed, money, num } from "../lib/format";
import { exportFactorTableXlsx, toCsv } from "../lib/exporter";
import { Button, Card, DataTable, ErrorBox, NumberField, PageHeader, Select, Tabs, TeX, cx, download } from "../components/ui";
import { CashFlowDiagram, Chart } from "../components/charts";

const SYMS: { value: Sym; label: string }[] = [{ value: "P", label: "P — present amount" }, { value: "F", label: "F — future amount" }, { value: "A", label: "A — uniform series" }, { value: "G", label: "G — arithmetic gradient" }];

function diagramFor(code: FactorCode, n: number, amt: number): number[] {
  const info = factorInfo(code);
  const len = Math.min(n, 30) + 1;
  if (info.diagram === "single") return Array.from({ length: len }, (_, t) => (code === "P/F" ? (t === len - 1 ? amt : 0) : t === 0 ? -amt : 0));
  if (info.diagram === "gradient") return Array.from({ length: len }, (_, t) => (t === 0 ? 0 : (t - 1) * amt));
  return Array.from({ length: len }, (_, t) => (t === 0 ? (code === "A/P" ? -amt * 4 : 0) : amt));
}

function Finder({ initial }: { initial?: FactorCode }) {
  const init = initial ? factorInfo(initial) : undefined;
  const [given, setGiven] = useState<Sym>(init?.given ?? "A");
  const [find, setFind] = useState<Sym>(init?.find ?? "P");
  const [iPct, setI] = useState(8), [n, setN] = useState(10), [amt, setAmt] = useState(1000);
  const f = findFactor(given, find);
  const ok = Number.isFinite(iPct) && iPct > -100 && Number.isInteger(n) && n >= 1 && n <= 1000 && Number.isFinite(amt);
  let val = NaN, err = "";
  if (f && ok) { try { val = factor(f.code, iPct / 100, n); } catch (e) { err = (e as Error).message; } }
  const rev = f ? factorInfo(f.reverse) : null;
  return (
    <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
      <Card title="What do you have, and what do you need?" className="h-fit">
        <div className="space-y-3">
          <Select label="Given" value={given} onChange={setGiven} options={SYMS} />
          <Select label="Find" value={find} onChange={setFind} options={SYMS.filter((s) => s.value !== "G")} />
          <NumberField label="Interest rate i" unit="%" value={iPct} onChange={setI} />
          <NumberField label="Number of periods n" integer min={1} value={n} onChange={setN} />
          <NumberField label={`Given amount ${given}`} unit="$" value={amt} onChange={setAmt} />
          <p className="text-xs text-soft">Payment timing: end-of-period. For beginning-of-period payments use the annuity-due calculator.</p>
        </div>
      </Card>
      <div className="space-y-4">
        {!f && <ErrorBox message={given === find ? "Given and find are the same quantity." : `No single standard factor converts ${given} directly to ${find}. Chain factors, e.g. ${given === "G" ? "G → P with (P/G), then P → F with (F/P)" : "via P"}.`} />}
        {err && <ErrorBox message={err} />}
        {f && (
          <>
            <Card title={`Recommended factor: (${f.code}, i, n) — ${f.name}`}>
              <TeX block>{f.latex}</TeX>
              {ok && !err && (
                <div className="num mt-2 rounded bg-surface-2 p-2 text-sm">
                  ({f.code}, {fixed(iPct, 2)}%, {n}) = <b>{fixed(val, 6)}</b> &nbsp;→&nbsp; {f.find} = {money(amt)} × {fixed(val, 6)} = <b>{money(amt * val)}</b>
                </div>
              )}
              <dl className="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[140px_1fr]">
                <dt className="text-soft">Variables</dt><dd>P present (t = 0) · F future (t = n) · A equal end-of-period amount, t = 1…n · G gradient · i rate per period · n periods</dd>
                <dt className="text-soft">Conditions</dt><dd>{f.conditions.join("; ")}</dd>
                <dt className="text-soft">Excel</dt><dd><code className="font-mono text-xs">{EXCEL_FACTOR[f.code](String(iPct / 100), String(n))}</code> (or {f.excel})</dd>
                <dt className="text-soft">Common mistakes</dt><dd><ul className="list-disc pl-4">{f.mistakes.map((m) => <li key={m}>{m}</li>)}</ul></dd>
                <dt className="text-soft">Reverse</dt><dd>{rev && rev.code !== f.code ? `(${rev.code}) — ${rev.name}; (${rev.code}) = 1/(${f.code})` : "No simple reciprocal"}</dd>
                <dt className="text-soft">Related</dt><dd>{f.related.map((r) => `(${r})`).join(", ")}</dd>
              </dl>
            </Card>
            <Card><CashFlowDiagram cf={diagramFor(f.code, n, Math.abs(amt) || 1)} title={`Cash flow pattern for (${f.code})`} height={170} /></Card>
          </>
        )}
      </div>
    </div>
  );
}

function Tables() {
  const [from, setFrom] = useState(5), [to, setTo] = useState(12), [step, setStep] = useState(1);
  const [nMax, setNMax] = useState(25), [prec, setPrec] = useState(4);
  const [codes, setCodes] = useState<FactorCode[]>(["P/F", "F/P", "P/A", "A/P", "F/A", "A/F", "P/G", "A/G"]);
  const [rate, setRate] = useState(8);
  const [orient, setOrient] = useState<"factors" | "rates">("factors");
  const valid = [from, to, step, nMax, prec].every(Number.isFinite) && step > 0 && to >= from && from > -100 && nMax >= 1 && nMax <= 500 && Number.isInteger(nMax) && (to - from) / step <= 60;
  const rates = valid ? Array.from({ length: Math.floor((to - from) / step + 1e-9) + 1 }, (_, k) => +(from + k * step).toFixed(6)) : [];
  const table = useMemo(() => {
    if (!valid) return null;
    if (orient === "factors") {
      const head = ["n", ...codes.map((c) => `(${c})`)];
      const rows = Array.from({ length: nMax }, (_, k) => [k + 1, ...codes.map((c) => fixed(factor(c, rate / 100, k + 1), prec))]);
      return { head, rows, title: `Compound interest factors, i = ${rate}%` };
    }
    const c = codes[0] ?? "P/A";
    return { head: ["n", ...rates.map((r) => `${r}%`)], rows: Array.from({ length: nMax }, (_, k) => [k + 1, ...rates.map((r) => fixed(factor(c, r / 100, k + 1), prec))]), title: `(${c}, i, n) across interest rates` };
  }, [valid, orient, codes, nMax, rate, prec, rates.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="space-y-4">
      <Card title="Generate an interest table">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
          <Select label="Orientation" value={orient} onChange={setOrient} options={[{ value: "factors", label: "One rate, all factors" }, { value: "rates", label: "One factor, many rates" }]} />
          {orient === "factors" ? <NumberField label="Interest rate" unit="%" value={rate} onChange={setRate} /> : (<>
            <NumberField label="Rate from" unit="%" value={from} onChange={setFrom} />
            <NumberField label="Rate to" unit="%" value={to} onChange={setTo} />
            <NumberField label="Step" unit="%" value={step} onChange={setStep} />
          </>)}
          <NumberField label="Periods up to" integer min={1} max={500} value={nMax} onChange={setNMax} />
          <NumberField label="Decimals" integer min={0} max={10} value={prec} onChange={setPrec} />
        </div>
        <fieldset className="mt-3"><legend className="text-[13px] font-medium">{orient === "factors" ? "Factors" : "Factor (first selected)"}</legend>
          <div className="mt-1 flex flex-wrap gap-2">{FACTOR_CODES.map((c) => (
            <button key={c} aria-pressed={codes.includes(c)} onClick={() => setCodes(orient === "rates" ? [c] : codes.includes(c) ? codes.filter((x) => x !== c) : [...codes, c])} className={cx("rounded-full border px-2.5 py-1 font-mono text-xs", codes.includes(c) ? "border-accent bg-accent-soft text-accent" : "border-line")}>({c})</button>
          ))}</div>
        </fieldset>
        {!valid && <div className="mt-2"><ErrorBox message="Check the ranges: rates > −100%, step > 0, at most 61 rate columns, 1–500 periods." /></div>}
      </Card>
      {table && (
        <Card title={table.title} actions={<><Button onClick={() => download("factor-table.csv", toCsv([table.head, ...table.rows]), "text/csv")}>CSV</Button><Button onClick={() => exportFactorTableXlsx("factor-table", table.head, table.rows)}>Excel</Button></>}>
          <DataTable compact head={table.head} rows={table.rows} />
          <p className="mt-2 text-xs text-soft">Generated from the closed-form equations (exact to display precision). Original tables, not copied from any textbook.</p>
        </Card>
      )}
    </div>
  );
}

function Interp() {
  const [code, setCode] = useState<FactorCode>("P/A");
  const [lo, setLo] = useState(7), [hi, setHi] = useState(8), [x, setX] = useState(7.5), [n, setN] = useState(10), [dec, setDec] = useState(4);
  const r = useMemo(() => {
    try {
      if (!(hi > lo)) throw new Error("Upper rate must exceed lower rate.");
      if (!Number.isInteger(n) || n < 1) throw new Error("n must be a whole number ≥ 1.");
      const round = (v: number) => Number(v.toFixed(dec));
      const y0 = round(factor(code, lo / 100, n)), y1 = round(factor(code, hi / 100, n));
      const est = interpolate(lo, y0, hi, y1, x), exact = factor(code, x / 100, n);
      const data = Array.from({ length: 41 }, (_, k) => { const r = lo - (hi - lo) * 0.5 + ((hi - lo) * 2 * k) / 40; return { rate: +r.toFixed(3), exact: factor(code, r / 100, n), chord: interpolate(lo, y0, hi, y1, r) }; });
      return { y0, y1, est, exact, data };
    } catch (e) { return { err: (e as Error).message }; }
  }, [code, lo, hi, x, n, dec]);
  return (
    <div className="grid gap-4 xl:grid-cols-[320px_minmax(0,1fr)]">
      <Card title="Linear interpolation between table values" className="h-fit">
        <div className="space-y-3">
          <Select label="Factor" value={code} onChange={setCode} options={FACTOR_CODES.map((c) => ({ value: c, label: `(${c})` }))} />
          <NumberField label="Lower tabulated rate i₁" unit="%" value={lo} onChange={setLo} />
          <NumberField label="Upper tabulated rate i₂" unit="%" value={hi} onChange={setHi} />
          <NumberField label="Target rate i" unit="%" value={x} onChange={setX} />
          <NumberField label="n" integer min={1} value={n} onChange={setN} />
          <NumberField label="Table decimals" integer min={2} max={8} value={dec} onChange={setDec} />
        </div>
      </Card>
      <div className="space-y-4">
        {"err" in r && <ErrorBox message={r.err!} />}
        {"est" in r && r.est !== undefined && (<>
          <Card title="Calculation">
            <TeX block>{"y = y_1 + \\dfrac{(i - i_1)(y_2 - y_1)}{i_2 - i_1}"}</TeX>
            <TeX block>{`y = ${r.y0} + \\dfrac{(${x} - ${lo})(${r.y1} - ${r.y0})}{${hi} - ${lo}} = ${fixed(r.est, dec + 2)}`}</TeX>
            <div className="mt-2 grid grid-cols-2 gap-2 text-sm md:grid-cols-4">
              <div className="rounded bg-surface-2 p-2">Lower value<br /><b className="num">{r.y0}</b></div>
              <div className="rounded bg-surface-2 p-2">Upper value<br /><b className="num">{r.y1}</b></div>
              <div className="rounded bg-surface-2 p-2">Interpolated (approximate)<br /><b className="num">{fixed(r.est, dec + 2)}</b></div>
              <div className="rounded bg-surface-2 p-2">Exact<br /><b className="num">{fixed(r.exact!, dec + 2)}</b></div>
            </div>
            <p className="num mt-2 text-sm">Approximation error = {fixed(r.est - r.exact!, dec + 3)} ({num(((r.est - r.exact!) / r.exact!) * 100, 4)}%). {(x < lo || x > hi) ? "Warning: target is outside the interval — this is extrapolation." : "Factors are curved in i, so the straight-line chord is only approximate."}</p>
          </Card>
          <Card><Chart spec={{ type: "line", title: "Exact factor curve vs interpolation chord", data: r.data!, x: "rate", xLabel: "Interest rate %", yLabel: `(${code})`, ys: [{ key: "exact", label: "Exact" }, { key: "chord", label: "Linear interpolation" }] }} /></Card>
        </>)}
      </div>
    </div>
  );
}

function RelationshipMap() {
  const [sel, setSel] = useState<FactorCode | null>("P/A");
  const pos: Record<Sym, [number, number]> = { P: [90, 70], F: [410, 70], A: [250, 220], G: [90, 220] };
  const edges: { code: FactorCode; from: Sym; to: Sym; bend: number }[] = [
    { code: "F/P", from: "P", to: "F", bend: -30 }, { code: "P/F", from: "F", to: "P", bend: -30 },
    { code: "A/P", from: "P", to: "A", bend: -25 }, { code: "P/A", from: "A", to: "P", bend: -25 },
    { code: "A/F", from: "F", to: "A", bend: 25 }, { code: "F/A", from: "A", to: "F", bend: 25 },
    { code: "P/G", from: "G", to: "P", bend: 0 }, { code: "A/G", from: "G", to: "A", bend: 0 },
  ];
  const info = sel ? FACTORS.find((f) => f.code === sel) : null;
  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_360px]">
      <Card title="How P, F, A and G connect (click a factor)">
        <svg viewBox="0 0 500 290" className="w-full" role="img" aria-label="Factor relationship map">
          <defs><marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="var(--soft)" /></marker></defs>
          {edges.map((e) => {
            const [x1, y1] = pos[e.from], [x2, y2] = pos[e.to];
            const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy);
            const cx2 = mx + (-dy / L) * e.bend, cy2 = my + (dx / L) * e.bend;
            const shrink = 30 / L;
            const sx = x1 + dx * shrink, sy = y1 + dy * shrink, ex = x2 - dx * shrink, ey = y2 - dy * shrink;
            const active = sel === e.code;
            return (
              <g key={e.code} onClick={() => setSel(e.code)} style={{ cursor: "pointer" }}>
                <path d={`M${sx} ${sy} Q${cx2} ${cy2} ${ex} ${ey}`} fill="none" stroke={active ? "var(--accent)" : "var(--soft)"} strokeWidth={active ? 3 : 1.5} markerEnd="url(#arr)" />
                <rect x={cx2 - 22} y={cy2 - 10} width={44} height={18} rx={4} fill={active ? "var(--accent)" : "var(--surface-2)"} />
                <text x={cx2} y={cy2 + 3} textAnchor="middle" fontSize={11} fontFamily="monospace" fill={active ? "#fff" : "var(--ink)"}>{e.code}</text>
              </g>
            );
          })}
          {(Object.keys(pos) as Sym[]).map((s) => (
            <g key={s}><circle cx={pos[s][0]} cy={pos[s][1]} r={26} fill="var(--brand)" /><text x={pos[s][0]} y={pos[s][1] + 6} textAnchor="middle" fontSize={20} fontWeight={700} fill="#fff">{s}</text></g>
          ))}
        </svg>
        <p className="text-xs text-soft">i and n parameterize every arrow. Reciprocal pairs: (P/F)·(F/P) = 1, (P/A)·(A/P) = 1, (F/A)·(A/F) = 1. Also (A/P) = (A/F) + i and (F/A) = (P/A)(F/P).</p>
      </Card>
      {info && <Card title={`(${info.code}) ${info.name}`}><TeX block>{info.latex}</TeX><p className="text-sm text-soft">Given {info.given}, find {info.find}. {info.conditions[0]}.</p></Card>}
    </div>
  );
}

export default function FactorLab() {
  const [params, setParams] = useSearchParams();
  type T = "finder" | "tables" | "interp" | "map";
  const initial = params.get("factor") as FactorCode | null;
  const tab = (params.get("tab") as T) || "finder";
  return (
    <div>
      <PageHeader title="Formula & Factor Laboratory" subtitle="Newnan-style (X/Y, i, n) factors: find the right one, generate original tables, interpolate and see how they relate." />
      <Tabs<T> tabs={[{ id: "finder", label: "Formula finder" }, { id: "tables", label: "Factor tables" }, { id: "interp", label: "Interpolation" }, { id: "map", label: "Relationship map" }]} value={tab} onChange={(t) => setParams({ tab: t })} />
      {tab === "finder" && <Finder initial={initial && FACTOR_CODES.includes(initial) ? initial : undefined} />}
      {tab === "tables" && <Tables />}
      {tab === "interp" && <Interp />}
      {tab === "map" && <RelationshipMap />}
    </div>
  );
}
