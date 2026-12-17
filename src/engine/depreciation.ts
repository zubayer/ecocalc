/** Depreciation methods, book values and after-tax cash flow analysis. */
import { assertFinite, assertPeriods, EcoError } from "./core";

export interface DepRow { year: number; depreciation: number; accumulated: number; bookValue: number; }
export type DepMethod = "SL" | "DB" | "DDB" | "SYD" | "MACRS";

function checkAsset(cost: number, salvage: number, life: number) {
  assertFinite(cost, "Cost basis"); assertFinite(salvage, "Salvage value");
  assertPeriods(life, "Useful life", false);
  if (cost <= 0) throw new EcoError("Cost basis must be positive.");
  if (salvage < 0) throw new EcoError("Depreciation salvage must be zero or more (book value cannot go negative).");
  if (salvage > cost) throw new EcoError("Salvage value cannot exceed the cost basis.");
}

function rowsFrom(cost: number, deps: number[]): DepRow[] {
  let acc = 0;
  return deps.map((d, k) => { acc += d; return { year: k + 1, depreciation: d, accumulated: acc, bookValue: cost - acc }; });
}

export function straightLine(cost: number, salvage: number, life: number): DepRow[] {
  checkAsset(cost, salvage, life);
  const d = (cost - salvage) / life;
  return rowsFrom(cost, Array(life).fill(d));
}

export function sumOfYearsDigits(cost: number, salvage: number, life: number): DepRow[] {
  checkAsset(cost, salvage, life);
  const S = (life * (life + 1)) / 2;
  return rowsFrom(cost, Array.from({ length: life }, (_, k) => ((life - k) / S) * (cost - salvage)));
}

/**
 * Declining balance at rate R = multiplier / life. Depreciation never takes
 * book value below salvage. With switchToSL, switches to straight line on the
 * remaining depreciable amount once that gives a larger charge.
 */
export function decliningBalance(cost: number, salvage: number, life: number, multiplier = 2, switchToSL = false): DepRow[] {
  checkAsset(cost, salvage, life);
  if (!(multiplier > 0) || multiplier > life) throw new EcoError("Declining balance multiplier must be between 0 and the useful life.");
  const R = multiplier / life;
  let bv = cost;
  const deps: number[] = [];
  for (let y = 1; y <= life; y++) {
    let d = bv * R;
    if (switchToSL) {
      const sl = (bv - salvage) / (life - y + 1);
      if (sl > d) d = sl;
    }
    if (bv - d < salvage) d = Math.max(0, bv - salvage);
    deps.push(d);
    bv -= d;
  }
  return rowsFrom(cost, deps);
}

/** IRS GDS MACRS percentages, half-year convention (Publication 946, Table A-1). */
export const MACRS_TABLE: Record<number, number[]> = {
  3: [33.33, 44.45, 14.81, 7.41],
  5: [20.0, 32.0, 19.2, 11.52, 11.52, 5.76],
  7: [14.29, 24.49, 17.49, 12.49, 8.93, 8.92, 8.93, 4.46],
  10: [10.0, 18.0, 14.4, 11.52, 9.22, 7.37, 6.55, 6.55, 6.56, 6.55, 3.28],
  15: [5.0, 9.5, 8.55, 7.7, 6.93, 6.23, 5.9, 5.9, 5.91, 5.9, 5.91, 5.9, 5.91, 5.9, 5.91, 2.95],
  20: [3.75, 7.219, 6.677, 6.177, 5.713, 5.285, 4.888, 4.522, 4.462, 4.461, 4.462, 4.461, 4.462, 4.461, 4.462, 4.461, 4.462, 4.461, 4.462, 4.461, 2.231],
};
export const MACRS_CLASSES = [3, 5, 7, 10, 15, 20];

/**
 * Derives MACRS rates from first principles (200% DB for 3–10 year classes,
 * 150% DB for 15–20, half-year convention, switch to SL). Used to verify the table.
 */
export function macrsDerived(recovery: number): number[] {
  const mult = recovery >= 15 ? 1.5 : 2;
  const R = mult / recovery;
  let bv = 1;
  const out: number[] = [];
  for (let t = 1; t <= recovery + 1; t++) {
    const frac = t === 1 || t === recovery + 1 ? 0.5 : 1;
    const remaining = t === 1 ? recovery : recovery - t + 1.5;
    const db = bv * R * frac;
    const sl = t === recovery + 1 ? bv : (bv / remaining) * frac;
    const d = Math.min(bv, Math.max(db, sl));
    out.push(d * 100);
    bv -= d;
  }
  return out;
}

/** MACRS ignores salvage: the full basis is recovered over recovery + 1 tax years. */
export function macrs(cost: number, recovery: number): DepRow[] {
  assertFinite(cost, "Cost basis");
  if (cost <= 0) throw new EcoError("Cost basis must be positive.");
  const t = MACRS_TABLE[recovery];
  if (!t) throw new EcoError("MACRS recovery period must be 3, 5, 7, 10, 15 or 20 years.");
  return rowsFrom(cost, t.map((p) => (cost * p) / 100));
}

export function depreciate(method: DepMethod, cost: number, salvage: number, life: number, opts: { multiplier?: number; switchToSL?: boolean } = {}): DepRow[] {
  switch (method) {
    case "SL": return straightLine(cost, salvage, life);
    case "SYD": return sumOfYearsDigits(cost, salvage, life);
    case "DB": return decliningBalance(cost, salvage, life, opts.multiplier ?? 1.5, opts.switchToSL ?? false);
    case "DDB": return decliningBalance(cost, salvage, life, 2, opts.switchToSL ?? false);
    case "MACRS": return macrs(cost, life);
  }
}

export interface AtcfInput {
  firstCost: number;
  /** Before-tax operating cash flow for years 1..N (revenue/savings minus costs). */
  btcf: number[];
  /** Depreciation charges by year (index 0 = year 1). Shorter arrays are padded with zero. */
  depreciation: number[];
  taxRate: number;
  /** Market value received at the end of year N. May be negative (removal cost). */
  salvage: number;
  workingCapital?: number;
}

export interface AtcfRow {
  year: number; btcf: number; depreciation: number; taxableIncome: number; tax: number; atcf: number;
}
export interface AtcfResult {
  rows: AtcfRow[];
  bookValueAtDisposal: number;
  gainOnDisposal: number;
  taxOnDisposal: number;
  series: number[];
  btSeries: number[];
}

/**
 * Newnan-style after-tax table. Gain (or loss) on disposal = salvage − book value
 * and is taxed (or credited) at the same incremental rate. Working capital
 * leaves at year 0 and returns untaxed in year N.
 */
export function afterTax(inp: AtcfInput): AtcfResult {
  const { firstCost, btcf, depreciation, taxRate, salvage } = inp;
  const wc = inp.workingCapital ?? 0;
  assertFinite(firstCost, "First cost"); assertFinite(taxRate, "Tax rate"); assertFinite(salvage, "Salvage"); assertFinite(wc, "Working capital");
  if (taxRate < 0 || taxRate >= 1) throw new EcoError("Tax rate must be from 0% up to (not including) 100%.");
  const N = btcf.length;
  if (N < 1) throw new EcoError("Enter at least one year of operating cash flow.");
  btcf.forEach((x, k) => assertFinite(x, `BTCF in year ${k + 1}`));
  const dep = Array.from({ length: N }, (_, k) => depreciation[k] ?? 0);
  const totalDep = dep.reduce((a, b) => a + b, 0);
  if (totalDep > firstCost + 1e-6) throw new EcoError("Total depreciation exceeds the first cost.");
  const bookValue = firstCost - totalDep;
  const gain = salvage - bookValue;
  const taxOnDisposal = gain * taxRate;
  const rows: AtcfRow[] = [{ year: 0, btcf: -firstCost - wc, depreciation: 0, taxableIncome: 0, tax: 0, atcf: -firstCost - wc }];
  for (let y = 1; y <= N; y++) {
    const b = btcf[y - 1], d = dep[y - 1], ti = b - d, tax = ti * taxRate;
    rows.push({ year: y, btcf: b, depreciation: d, taxableIncome: ti, tax, atcf: b - tax });
  }
  const series = rows.map((r) => r.atcf);
  series[N] += salvage - taxOnDisposal + wc;
  const btSeries = rows.map((r) => r.btcf);
  btSeries[N] += salvage + wc;
  return { rows, bookValueAtDisposal: bookValue, gainOnDisposal: gain, taxOnDisposal, series, btSeries };
}
