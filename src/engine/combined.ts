/**
 * Combined after-tax, inflation and loan-financing model (Newnan-style).
 *
 * Estimates are entered in base-year (real) dollars and converted to actual
 * (then-current) dollars with their own escalation rates. Depreciation and
 * loan payments are fixed in actual dollars and do not inflate. Taxes are
 * computed on actual dollars:
 *   TI_t   = Revenue_t − O&M_t − D_t − Interest_t
 *   ATCF_t = Revenue_t − O&M_t − t·TI_t − Interest_t − Principal_t
 * Year 0: −first cost + loan received − working capital.
 * Year N: + salvage − t(salvage − book value) + working capital − remaining loan balance.
 * Real ATCF_t = ATCF_t / (1 + f)^t; PW of actual $ at the market MARR equals
 * PW of real $ at the real MARR.
 */
import { assertFinite, assertPeriods, assertRate, EcoError, ksum } from "./core";
import { AP, PF } from "./factors";
import { macrs, straightLine } from "./depreciation";
import { irrAnalysis, type IrrResult } from "./cashflow";

export interface CombinedInput {
  firstCost: number;
  life: number;
  /** Year-1 revenue or savings, in base-year (real) dollars. */
  revenue0: number;
  revenueEscalation: number;
  /** Year-1 operating & maintenance cost, base-year dollars (positive number). */
  om0: number;
  omEscalation: number;
  /** Salvage in base-year dollars; it inflates at the general rate f to year N. */
  salvageReal: number;
  inflation: number;
  taxRate: number;
  depreciation: "SL" | "MACRS";
  macrsClass?: number;
  /** Fraction of first cost borrowed (0–1). */
  loanFraction: number;
  loanRate: number;
  loanYears: number;
  /** Working capital committed at year 0 (actual $), recovered untaxed at year N. */
  workingCapital: number;
  /** After-tax MARR expressed as a market (combined) rate. */
  marrMarket: number;
}

export interface CombinedRow {
  year: number; revenue: number; om: number; btcf: number; depreciation: number; interest: number; principal: number;
  taxableIncome: number; tax: number; atcf: number; atcfReal: number;
}

export interface CombinedResult {
  rows: CombinedRow[];
  actual: number[];
  real: number[];
  realMarr: number;
  pwActual: number;
  pwReal: number;
  irrActual: IrrResult;
  irrReal: IrrResult;
  loanAmount: number;
  loanPayment: number;
  salvageActual: number;
  bookValueAtN: number;
  taxOnDisposal: number;
  pwInterestTaxShield: number;
  pwDepreciationTaxShield: number;
}

export function validateCombined(x: CombinedInput): void {
  for (const [k, v] of Object.entries(x)) if (typeof v === "number") assertFinite(v, k);
  if (x.firstCost <= 0) throw new EcoError("First cost must be positive.");
  assertPeriods(x.life, "Study life", false);
  if (x.life > 100) throw new EcoError("Study life must be 100 years or fewer.");
  for (const [k, v] of [["Revenue escalation", x.revenueEscalation], ["O&M escalation", x.omEscalation], ["Inflation", x.inflation], ["Loan rate", x.loanRate], ["MARR", x.marrMarket]] as const) assertRate(v, k);
  if (x.taxRate < 0 || x.taxRate >= 1) throw new EcoError("Tax rate must be from 0% up to (not including) 100%.");
  if (x.loanFraction < 0 || x.loanFraction > 1) throw new EcoError("Borrowed fraction must be between 0% and 100%.");
  if (x.loanFraction > 0) assertPeriods(x.loanYears, "Loan term", false);
  if (x.workingCapital < 0) throw new EcoError("Working capital must be zero or more.");
  if (x.depreciation === "MACRS" && ![3, 5, 7, 10, 15, 20].includes(x.macrsClass ?? 0)) throw new EcoError("MACRS class must be 3, 5, 7, 10, 15 or 20.");
}

export function combinedModel(x: CombinedInput): CombinedResult {
  validateCombined(x);
  const N = x.life, f = x.inflation, t = x.taxRate;
  const dep = x.depreciation === "SL" ? straightLine(x.firstCost, 0, N).map((r) => r.depreciation) : macrs(x.firstCost, x.macrsClass!).map((r) => r.depreciation);
  const D = Array.from({ length: N }, (_, k) => dep[k] ?? 0);
  const bookValue = x.firstCost - D.reduce((a, b) => a + b, 0);

  const B = x.loanFraction * x.firstCost;
  const A = B > 0 ? B * AP(x.loanRate, x.loanYears) : 0;
  let bal = B;

  const salvageActual = x.salvageReal * Math.pow(1 + f, N);
  const taxOnDisposal = t * (salvageActual - bookValue);
  const rows: CombinedRow[] = [{ year: 0, revenue: 0, om: 0, btcf: -x.firstCost, depreciation: 0, interest: 0, principal: 0, taxableIncome: 0, tax: 0, atcf: -x.firstCost + B - x.workingCapital, atcfReal: -x.firstCost + B - x.workingCapital }];
  const interestTax: number[] = [0];
  for (let y = 1; y <= N; y++) {
    const revenue = x.revenue0 * Math.pow(1 + x.revenueEscalation, y);
    const om = x.om0 * Math.pow(1 + x.omEscalation, y);
    const btcf = revenue - om;
    let interest = 0, principal = 0;
    if (B > 0 && y <= x.loanYears) {
      interest = bal * x.loanRate;
      principal = A - interest;
      if (y === x.loanYears) principal = bal; // clear rounding
      bal -= principal;
    }
    if (y === N && B > 0 && bal > 1e-9) { principal += bal; bal = 0; } // loan outlives the study: repay balance at N
    const ti = btcf - D[y - 1] - interest;
    const tax = t * ti;
    let atcf = btcf - tax - interest - principal;
    if (y === N) atcf += salvageActual - taxOnDisposal + x.workingCapital;
    interestTax.push(t * interest);
    rows.push({ year: y, revenue, om, btcf, depreciation: D[y - 1], interest, principal, taxableIncome: ti, tax, atcf, atcfReal: atcf / Math.pow(1 + f, y) });
  }
  const actual = rows.map((r) => r.atcf);
  const real = rows.map((r) => r.atcfReal);
  const realMarr = (1 + x.marrMarket) / (1 + f) - 1;
  const pwActual = ksum(actual.map((c, k) => c * PF(x.marrMarket, k)));
  const pwReal = ksum(real.map((c, k) => c * PF(realMarr, k)));
  if (!Number.isFinite(pwActual) || !Number.isFinite(pwReal)) throw new EcoError("Present worth is not finite for these inputs.");
  return {
    rows, actual, real, realMarr, pwActual, pwReal,
    irrActual: irrAnalysis(actual), irrReal: irrAnalysis(real),
    loanAmount: B, loanPayment: A, salvageActual, bookValueAtN: bookValue, taxOnDisposal,
    pwInterestTaxShield: ksum(interestTax.map((c, k) => c * PF(x.marrMarket, k))),
    pwDepreciationTaxShield: ksum(D.map((d, k) => t * d * PF(x.marrMarket, k + 1))),
  };
}

/** Same project without the loan, and with no inflation (same real MARR), for comparison. */
export function combinedComparisons(x: CombinedInput) {
  const base = combinedModel(x);
  const unfinanced = combinedModel({ ...x, loanFraction: 0 });
  const noInflation = combinedModel({ ...x, inflation: 0, revenueEscalation: (1 + x.revenueEscalation) / (1 + x.inflation) - 1, omEscalation: (1 + x.omEscalation) / (1 + x.inflation) - 1, marrMarket: base.realMarr, loanRate: (1 + x.loanRate) / (1 + x.inflation) - 1 });
  return { base, unfinanced, noInflation, financingEffect: base.pwActual - unfinanced.pwActual, inflationEffect: base.pwReal - noInflation.pwReal };
}
