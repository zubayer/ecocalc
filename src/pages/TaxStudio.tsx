import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { afterTax, depreciate, MACRS_CLASSES, type DepMethod } from "../engine/depreciation";
import { irrAnalysis, pw } from "../engine/cashflow";
import { consistencyCheck, realRate } from "../engine/inflation";
import { calculatorById } from "../registry/calculators";
import { money, pct, parseSeries } from "../lib/format";
import { Card, DataTable, ErrorBox, Kpi, NumberField, PageHeader, Select, Tabs } from "../components/ui";
import { Chart } from "../components/charts";
import CalculatorView from "../components/CalculatorView";
import CombinedModel from "./CombinedModel";

function DepCompare() {
  const [cost, setCost] = useState(100000), [salv, setSalv] = useState(10000), [life, setLife] = useState(5);
  const r = useMemo(() => {
    try {
      const methods: { m: DepMethod; label: string }[] = [{ m: "SL", label: "Straight line" }, { m: "DDB", label: "DDB (switch to SL)" }, { m: "SYD", label: "SYD" }];
      const res = methods.map((x) => ({ ...x, rows: depreciate(x.m, cost, salv, life, { switchToSL: true }) }));
      const mac = MACRS_CLASSES.includes(life) ? depreciate("MACRS", cost, 0, life) : null;
      const years = Math.max(life, mac ? mac.length : 0);
      const data = Array.from({ length: years + 1 }, (_, y) => {
        const d: Record<string, number> = { year: y };
        res.forEach((x) => { d[x.label] = y === 0 ? cost : x.rows[Math.min(y, x.rows.length) - 1].bookValue; });
        if (mac) d["MACRS"] = y === 0 ? cost : mac[Math.min(y, mac.length) - 1].bookValue;
        return d;
      });
      return { res, mac, data };
    } catch (e) { return { err: (e as Error).message }; }
  }, [cost, salv, life]);
  const labels = ["Straight line", "DDB (switch to SL)", "SYD", ...(r.mac ? ["MACRS"] : [])];
  return (
    <div className="space-y-4">
      <Card title="Compare depreciation methods">
        <div className="grid grid-cols-3 gap-3 md:max-w-xl">
          <NumberField label="Cost basis" unit="$" value={cost} onChange={setCost} />
          <NumberField label="Salvage" unit="$" value={salv} onChange={setSalv} />
          <NumberField label="Life (MACRS if 3/5/7/10/15/20)" unit="years" integer min={1} max={60} value={life} onChange={setLife} />
        </div>
      </Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {r.data && (<>
        <Card><Chart spec={{ type: "line", title: "Book value by method", data: r.data, x: "year", xLabel: "Year", yLabel: "Book value", ys: labels.map((l) => ({ key: l, label: l })), money: true }} /></Card>
        <Card title="Annual depreciation">
          <DataTable head={["Year", ...labels]} rows={r.data.slice(1).map((d, k) => [d.year, ...r.res!.map((x) => (k < x.rows.length ? money(x.rows[k].depreciation) : "—")), ...(r.mac ? [k < r.mac.length ? money(r.mac[k].depreciation) : "—"] : [])])} />
          <p className="mt-2 text-xs text-soft">Accelerated methods (DDB, SYD, MACRS) defer taxes, which raises after-tax PW even though total depreciation is the same. MACRS ignores salvage and uses class + 1 tax years.</p>
        </Card>
      </>)}
    </div>
  );
}

function AfterTax() {
  const [P, setP] = useState(100000), [btcfText, setBtcf] = useState("30000, 30000, 30000, 30000, 30000"), [S, setS] = useState(10000);
  const [method, setMethod] = useState<DepMethod>("MACRS"), [cls, setCls] = useState(5), [t, setT] = useState(25), [marr, setMarr] = useState(10), [wc, setWc] = useState(0), [bt, setBt] = useState(15);
  const r = useMemo(() => {
    try {
      const p = parseSeries(btcfText);
      if (p.bad !== null) throw new Error(`BTCF: “${p.bad}” is not a number.`);
      const n = p.values.length;
      if (n < 1) throw new Error("Enter at least one year of BTCF.");
      const dep = method === "MACRS" ? depreciate("MACRS", P, 0, cls) : depreciate(method, P, 0, n, { switchToSL: true });
      const res = afterTax({ firstCost: P, btcf: p.values, depreciation: dep.map((d) => d.depreciation).slice(0, n), taxRate: t / 100, salvage: S, workingCapital: wc });
      return { res, n, atPw: pw(res.series, marr / 100), btPw: pw(res.btSeries, bt / 100), atIrr: irrAnalysis(res.series), btIrr: irrAnalysis(res.btSeries) };
    } catch (e) { return { err: (e as Error).message }; }
  }, [P, btcfText, S, method, cls, t, marr, wc, bt]);
  return (
    <div className="space-y-4">
      <Card title="After-tax cash flow (ATCF) analysis">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <NumberField label="First cost" unit="$" value={P} onChange={setP} />
          <NumberField label="Salvage (market value) at end" unit="$" value={S} onChange={setS} />
          <NumberField label="Working capital (t = 0, recovered at N)" unit="$" value={wc} onChange={setWc} />
          <NumberField label="Incremental tax rate" unit="%" value={t} onChange={setT} min={0} max={99.99} />
          <Select label="Depreciation" value={method} onChange={setMethod} options={[{ value: "MACRS", label: "MACRS (GDS)" }, { value: "SL", label: "Straight line to zero" }, { value: "DDB", label: "DDB → SL" }, { value: "SYD", label: "SYD" }]} />
          {method === "MACRS" && <Select label="MACRS class" value={cls} onChange={setCls} options={MACRS_CLASSES.map((c) => ({ value: c, label: `${c}-year` }))} />}
          <NumberField label="After-tax MARR" unit="%" value={marr} onChange={setMarr} />
          <NumberField label="Before-tax MARR (for comparison)" unit="%" value={bt} onChange={setBt} />
        </div>
        <label className="mt-3 block text-sm font-medium">Before-tax cash flow, years 1…N (comma separated)
          <input value={btcfText} onChange={(e) => setBtcf(e.target.value)} className="num mt-1 w-full rounded border border-line bg-bg px-2 py-1" />
        </label>
      </Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {r.res && (<>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi primary label={`After-tax PW at ${marr}%`} value={money(r.atPw)} />
          <Kpi label="After-tax IRR" value={r.atIrr!.irr === null ? r.atIrr!.status : pct(r.atIrr!.irr)} />
          <Kpi label={`Before-tax PW at ${bt}%`} value={money(r.btPw)} />
          <Kpi label="Tax on disposal (− = credit)" value={money(r.res.taxOnDisposal)} note={`Book value ${money(r.res.bookValueAtDisposal)}; gain ${money(r.res.gainOnDisposal)}`} />
        </div>
        <Card title="ATCF table">
          <DataTable head={["Year", "BTCF", "Depreciation", "Taxable income", "Tax", "ATCF"]} rows={r.res.rows.map((x, k) => [x.year, money(x.btcf), money(x.depreciation), money(x.taxableIncome), money(x.tax), money(r.res!.series[k])])} />
          <p className="mt-2 text-xs text-soft">Final-year ATCF includes salvage {money(S)} − tax on disposal {money(r.res.taxOnDisposal)}{wc ? ` + working capital recovered ${money(wc)}` : ""}. {method === "MACRS" && cls + 1 > r.n! ? "Asset is sold before MACRS ends; remaining basis is the book value at disposal (the half-year rule for the disposal year is not applied)." : ""}</p>
        </Card>
        <Card><Chart spec={{ type: "bar", title: "Before-tax vs after-tax cash flows", data: r.res.series.map((a, k) => ({ year: k, BTCF: r.res!.btSeries[k], ATCF: a })), x: "year", xLabel: "Year", yLabel: "Cash flow", ys: [{ key: "BTCF", label: "Before tax" }, { key: "ATCF", label: "After tax" }], money: true }} /></Card>
      </>)}
    </div>
  );
}

function Inflation() {
  const [text, setText] = useState("-100000, 30000, 32000, 34000, 36000, 38000");
  const [market, setMarket] = useState(12), [f, setF] = useState(4), [kind, setKind] = useState<"actual" | "real">("actual");
  const r = useMemo(() => {
    try {
      const p = parseSeries(text);
      if (p.bad !== null) throw new Error(`“${p.bad}” is not a number.`);
      const actual = kind === "actual" ? p.values : p.values.map((x, n) => x * Math.pow(1 + f / 100, n));
      const c = consistencyCheck(actual, market / 100, f / 100);
      return { actual, ...c };
    } catch (e) { return { err: (e as Error).message }; }
  }, [text, market, f, kind]);
  return (
    <div className="space-y-4">
      <Card title="Actual-dollar vs real-dollar analysis">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Select label="Cash flows are in" value={kind} onChange={setKind} options={[{ value: "actual", label: "Actual (then-current) dollars" }, { value: "real", label: "Real (base-year) dollars" }]} />
          <NumberField label="Market rate i" unit="%" value={market} onChange={setMarket} />
          <NumberField label="General inflation f" unit="%" value={f} onChange={setF} />
          <div className="rounded-md bg-surface-2 p-2 text-sm">Real rate i′ = {Number.isFinite(market) && Number.isFinite(f) && f > -100 ? pct(realRate(market / 100, f / 100), 4) : "—"}</div>
        </div>
        <label className="mt-3 block text-sm font-medium">Cash flows t = 0…n<input value={text} onChange={(e) => setText(e.target.value)} className="num mt-1 w-full rounded border border-line bg-bg px-2 py-1" /></label>
      </Card>
      {"err" in r && <ErrorBox message={r.err!} />}
      {!("err" in r) && (<>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Kpi primary label="PW: actual $ at market rate" value={money(r.pwActual)} />
          <Kpi label="PW: real $ at real rate" value={money(r.pwReal)} />
          <Kpi label="Consistency check" value={Math.abs(r.pwActual - r.pwReal) < 1e-6 * Math.max(1, Math.abs(r.pwActual)) ? "Agree ✓" : "Mismatch"} />
        </div>
        <Card><Chart spec={{ type: "bar", title: "Actual vs real dollars", data: r.actual.map((a, n) => ({ n, actual: a, real: r.real[n] })), x: "n", xLabel: "Year", yLabel: "Amount", ys: [{ key: "actual", label: "Actual $" }, { key: "real", label: "Real $" }], money: true }} />
          <p className="mt-1 text-xs text-soft">Mixing them (actual dollars at the real rate, or real dollars at the market rate) is the most common inflation error. Use the calculator library for differential inflation and purchasing power.</p></Card>
      </>)}
    </div>
  );
}

export default function TaxStudio() {
  const [params, setParams] = useSearchParams();
  type T = "depreciation" | "aftertax" | "combined" | "inflation" | "replacement" | "defender";
  const tab = (params.get("tab") as T) || "depreciation";
  return (
    <div>
      <PageHeader title="Tax, Depreciation & Inflation Studio" subtitle="Depreciation methods and MACRS, after-tax cash flows with disposal taxation, a combined after-tax + inflation + loan model, inflation consistency, and replacement analysis." />
      <Tabs<T> tabs={[{ id: "depreciation", label: "Depreciation" }, { id: "aftertax", label: "After-tax analysis" }, { id: "combined", label: "Tax + inflation + loan" }, { id: "inflation", label: "Inflation" }, { id: "replacement", label: "Economic service life" }, { id: "defender", label: "Defender vs challenger" }]} value={tab} onChange={(t) => setParams({ tab: t })} />
      {tab === "depreciation" && <DepCompare />}
      {tab === "aftertax" && <AfterTax />}
      {tab === "combined" && <CombinedModel />}
      {tab === "inflation" && <Inflation />}
      {tab === "replacement" && <CalculatorView calc={calculatorById("economic-life")!} />}
      {tab === "defender" && <CalculatorView calc={calculatorById("defender-challenger")!} />}
    </div>
  );
}
