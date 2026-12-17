/** Interest rate conversions, simple/compound interest and loan amortization. */
import { assertFinite, assertPeriods, assertRate, EcoError, finite } from "./core";
import { AP, PA } from "./factors";

/** Effective annual rate from nominal rate r compounded m times per year. */
export function effectiveFromNominal(r: number, m: number): number {
  assertFinite(r, "Nominal rate");
  if (!Number.isInteger(m) || m < 1) throw new EcoError("Compounding periods per year must be a whole number ≥ 1.");
  if (r / m <= -1) throw new EcoError("Rate per compounding period must exceed −100%.");
  return finite(Math.expm1(m * Math.log1p(r / m)), "Effective rate");
}
export function nominalFromEffective(ia: number, m: number): number {
  assertRate(ia, "Effective rate");
  if (!Number.isInteger(m) || m < 1) throw new EcoError("Compounding periods per year must be a whole number ≥ 1.");
  return finite(m * Math.expm1(Math.log1p(ia) / m), "Nominal rate");
}
export function effectiveContinuous(r: number): number { assertFinite(r, "Nominal rate"); return Math.expm1(r); }
export function continuousFromEffective(ia: number): number { assertRate(ia, "Effective rate"); return Math.log1p(ia); }

/**
 * Effective rate per payment period when payments occur p times a year and the
 * nominal rate r compounds m times a year (m = Infinity for continuous).
 */
export function ratePerPayment(r: number, m: number, p: number): number {
  assertFinite(r, "Nominal rate");
  if (!Number.isInteger(p) || p < 1) throw new EcoError("Payments per year must be a whole number ≥ 1.");
  if (m === Infinity) return Math.expm1(r / p);
  if (!Number.isInteger(m) || m < 1) throw new EcoError("Compounding periods per year must be a whole number ≥ 1.");
  if (r / m <= -1) throw new EcoError("Rate per compounding period must exceed −100%.");
  return Math.expm1((m / p) * Math.log1p(r / m));
}

export function simpleInterest(P: number, i: number, n: number): { interest: number; F: number } {
  assertFinite(P, "Principal"); assertRate(i); assertFinite(n, "Periods");
  if (n < 0) throw new EcoError("Periods must be zero or more.");
  const interest = P * i * n;
  return { interest, F: P + interest };
}
export function compoundInterest(P: number, i: number, n: number): { interest: number; F: number } {
  assertFinite(P, "Principal"); assertRate(i); assertFinite(n, "Periods");
  if (n < 0) throw new EcoError("Periods must be zero or more.");
  const F = P * Math.exp(n * Math.log1p(i));
  return { interest: F - P, F: finite(F) };
}

export interface AmortRow { t: number; payment: number; interest: number; principal: number; balance: number; }

export function loanPayment(P: number, i: number, n: number): number {
  assertFinite(P, "Loan amount"); assertPeriods(n, "Number of payments", false);
  return P * AP(i, n);
}

export function amortization(P: number, i: number, n: number): AmortRow[] {
  const A = loanPayment(P, i, n);
  let bal = P;
  const rows: AmortRow[] = [];
  for (let t = 1; t <= n; t++) {
    const interest = bal * i;
    const principal = A - interest;
    bal -= principal;
    if (t === n && Math.abs(bal) < 1e-6 * Math.max(1, Math.abs(P))) bal = 0;
    rows.push({ t, payment: A, interest, principal, balance: bal });
  }
  return rows;
}

/** Balance remaining immediately after payment k: A (P/A, i, n − k). */
export function remainingBalance(P: number, i: number, n: number, k: number): number {
  assertPeriods(k, "Payments made");
  if (k > n) throw new EcoError("Payments made cannot exceed the number of payments.");
  return loanPayment(P, i, n) * PA(i, n - k);
}
