import { useMemo, useState } from "react";
import { combinedComparisons, type CombinedInput } from "../engine/combined";
import { MACRS_CLASSES } from "../engine/depreciation";
import { money, pct } from "../lib/format";
import { toCsv } from "../lib/exporter";
import { useSettings } from "../lib/settings";
import { Button, Card, DataTable, ErrorBox, Kpi, NumberField, Select, TeX, download } from "../components/ui";
import { Chart } from "../components/charts";

/** Percent-valued fields are edited in % and stored as decimals. */
const PCT = ["revenueEscalation", "omEscalation", "inflation", "taxRate", "loanFraction", "loanRate", "marrMarket"] as const;

const DEFAULT: CombinedInput = {
  firstCost: 250000, life: 6, revenue0: 90000, revenueEscalation: 0.03, om0: 20000, omEscalation: 0.05, salvageReal: 30000,
  inflation: 0.03, taxRate: 0.25, depreciation: "MACRS", macrsClass: 5, loanFraction: 0.5, loanRate: 0.07, loanYears: 5, workingCapital: 15000, marrMarket: 0.13,
};

export default function CombinedModel() {
  const { s } = useSettings();
  const [x, setX] = useState<CombinedInput>(DEFAULT);
  const num = (k: keyof CombinedInput, label: string, unit?: string, extra: { integer?: boolean; min?: number; max?: number } = {}) => {
    const isPct = (PCT as readonly string[]).includes(k);
    const v = x[k] as number;
    return <NumberField label={label} unit={unit ?? (isPct ? "%" : "$")} {...extra} value={isPct ? +(v * 100).toFixed(8) : v} onChange={(n) => setX((o) => ({ ...o, [k]: isPct ? n / 100 : n }))} />;
  };
  const r = useMemo(() => { try { return { ok: combinedComparisons(x) }; } catch (e) { return { err: (e as Error).message }; } }, [x]);
  const c = r.ok;
  const b = c?.base;

  return (
    <div className="space-y-4">
      <Card title="Combined after-tax, inflation and loan-financing model">
        <p className="mb-3 text-xs text-soft">Enter revenue, O&M and salvage in today's (base-year) dollars. Each escalates at its own rate into actual dollars. Depreciation and loan payments are fixed in actual dollars and do not inflate. Interest is tax-deductible.</p>
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-soft">Project</h3>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {num("firstCost", "First cost (t = 0)")}
          {num("life", "Study life", "years", { integer: true, min: 1, max: 100 })}
          {num("revenue0", "Annual revenue / savings (today's $)")}
          {num("revenueEscalation", "Revenue escalation per year")}
          {num("om0", "Annual O&M cost (today's $)")}
          {num("omEscalation", "O&M escalation per year")}
          {num("salvageReal", "Salvage value (today's $)")}
          {num("workingCapital", "Working capital (t = 0, recovered at N)")}
        </div>
        <h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-soft">Taxes, inflation and MARR</h3>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {num("taxRate", "Incremental tax rate", "%", { min: 0, max: 99.99 })}
          <Select label="Depreciation" value={x.depreciation} onChange={(d) => setX({ ...x, depreciation: d })} options={[{ value: "MACRS", label: "MACRS (GDS)" }, { value: "SL", label: "Straight line to zero over life" }]} />
          {x.depreciation === "MACRS" && <Select label="MACRS class" value={x.macrsClass ?? 5} onChange={(m) => setX({ ...x, macrsClass: m })} options={MACRS_CLASSES.map((k) => ({ value: k, label: `${k}-year` }))} />}
          {num("inflation", "General inflation f")}
          {num("marrMarket", "After-tax MARR (market rate)")}
        </div>
        <h3 className="mb-2 mt-4 text-xs font-semibold uppercase tracking-wide text-soft">Loan financing</h3>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {num("loanFraction", "Share of first cost borrowed", "%", { min: 0, max: 100 })}
          {num("loanRate", "Loan interest rate (actual $)")}
          {num("loanYears", "Loan term", "years", { integer: true, min: 1 })}
        </div>
      </Card>

      {r.err && <ErrorBox message={r.err} />}
      {c && b && (<>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi primary label={`After-tax PW (actual $ at ${pct(x.marrMarket)})`} value={money(b.pwActual)} />
          <Kpi label={`Check: real $ at real MARR ${pct(b.realMarr)}`} value={money(b.pwReal)} note={Math.abs(b.pwActual - b.pwReal) < 1e-6 * Math.max(1, Math.abs(b.pwActual)) ? "Agrees ✓" : "Mismatch"} />
          <Kpi label="After-tax IRR (actual $)" value={b.irrActual.status === "unique" ? pct(b.irrActual.irr) : b.irrActual.status} note={b.irrReal.status === "unique" ? `Real IRR ${pct(b.irrReal.irr)}` : undefined} />
          <Kpi label="Decision" value={b.pwActual >= 0 ? "Accept" : "Reject"} tone={b.pwActual >= 0 ? "pos" : "neg"} />
        </div>

        <Card title="What drives the result">
          <div className="grid gap-2 md:grid-cols-3">
            <Kpi label="This project (financed, with inflation)" value={money(b.pwActual)} />
            <Kpi label="Same project, all equity (no loan)" value={money(c.unfinanced.pwActual)} note={`Financing effect ${money(c.financingEffect)}`} />
            <Kpi label="Same project, zero inflation (same real rates)" value={money(c.noInflation.pwReal)} note={`Inflation effect ${money(c.inflationEffect)}`} />
          </div>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-soft">
            <li><b>Loan:</b> {money(b.loanAmount)} borrowed, payment {money(b.loanPayment)} a year. The PW of the interest tax shield is {money(b.pwInterestTaxShield)}. {x.loanYears > x.life ? "The loan outlives the study period, so the remaining balance is repaid in the final year." : ""}</li>
            <li><b>Depreciation tax shield:</b> PW {money(b.pwDepreciationTaxShield)}. It's fixed in actual dollars, so inflation erodes its real value. That's why inflation usually lowers after-tax PW.</li>
            <li><b>Disposal:</b> salvage grows to {money(b.salvageActual)} in actual dollars against a book value of {money(b.bookValueAtN)}, so tax on disposal is {money(b.taxOnDisposal)}{b.taxOnDisposal < 0 ? " (a credit)" : ""}.</li>
            <li>A loan at a lower rate than the MARR raises equity PW, and a loan fixed in actual dollars becomes cheaper in real terms as inflation rises. Both effects increase risk; they aren't free value.</li>
          </ul>
        </Card>

        {s.mode !== "quick" && (
          <Card title="Equations">
            <TeX block>{"TI_t = R_t - C_t - D_t - I_t,\\qquad Tax_t = t\\,TI_t"}</TeX>
            <TeX block>{"ATCF_t = R_t - C_t - Tax_t - I_t - Prin_t,\\qquad R_t = R_0(1+e_R)^t,\\; C_t = C_0(1+e_C)^t"}</TeX>
            <TeX block>{"ATCF_N \\mathrel{+}= S_N - t(S_N - BV_N) + WC,\\qquad S_N = S_0(1+f)^N"}</TeX>
            <TeX block>{"ATCF^{real}_t = \\dfrac{ATCF_t}{(1+f)^t},\\qquad i' = \\dfrac{1+i}{1+f} - 1"}</TeX>
          </Card>
        )}

        <Card title="After-tax cash flow table (actual dollars)" actions={<Button onClick={() => download("combined-atcf.csv", toCsv([["Year", "Revenue", "O&M", "BTCF", "Depreciation", "Interest", "Principal", "Taxable income", "Tax", "ATCF actual", "ATCF real"], ...b.rows.map((q) => [q.year, q.revenue, q.om, q.btcf, q.depreciation, q.interest, q.principal, q.taxableIncome, q.tax, q.atcf, q.atcfReal])]), "text/csv")}>CSV</Button>}>
          <DataTable compact head={["Year", "Revenue", "O&M", "BTCF", "Depreciation", "Interest", "Principal", "Taxable income", "Tax", "ATCF (actual)", "ATCF (real)"]}
            rows={b.rows.map((q) => [q.year, money(q.revenue), money(q.om), money(q.btcf), money(q.depreciation), money(q.interest), money(q.principal), money(q.taxableIncome), money(q.tax), money(q.atcf), money(q.atcfReal)])} />
          <p className="mt-2 text-xs text-soft">Year 0 ATCF = −first cost + loan received ({money(b.loanAmount)}) − working capital. The final year includes salvage after disposal tax and recovered working capital.</p>
        </Card>
        <Card><Chart spec={{ type: "bar", title: "After-tax cash flow: actual vs real dollars", data: b.rows.map((q) => ({ year: q.year, actual: q.atcf, real: q.atcfReal })), x: "year", xLabel: "Year", yLabel: "ATCF", ys: [{ key: "actual", label: "Actual $" }, { key: "real", label: "Real (today's) $" }], money: true, refY: 0 }} /></Card>
      </>)}
    </div>
  );
}
