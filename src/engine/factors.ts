/**
 * Discrete compound-interest factors in standard (X/Y, i, n) notation,
 * end-of-period convention. Computed in closed form with log1p/expm1 for
 * precision near i = 0; exact zero-interest limits are used when i === 0.
 */
import { assertPeriods, assertRate, assertFinite, EcoError, finite } from "./core";

export type FactorCode = "P/F" | "F/P" | "P/A" | "A/P" | "F/A" | "A/F" | "P/G" | "A/G" | "F/G";
export const FACTOR_CODES: FactorCode[] = ["P/F", "F/P", "P/A", "A/P", "F/A", "A/F", "P/G", "A/G"];

function check(i: number, n: number) {
  assertRate(i);
  assertPeriods(n);
}

/** (1+i)^n computed as exp(n·ln(1+i)). */
export const growth = (i: number, n: number) => Math.exp(n * Math.log1p(i));

export function PF(i: number, n: number): number { check(i, n); return finite(Math.exp(-n * Math.log1p(i)), "(P/F)"); }
export function FP(i: number, n: number): number { check(i, n); return finite(growth(i, n), "(F/P)"); }

export function PA(i: number, n: number): number {
  check(i, n);
  if (i === 0) return n;
  return finite(-Math.expm1(-n * Math.log1p(i)) / i, "(P/A)");
}
export function FA(i: number, n: number): number {
  check(i, n);
  if (i === 0) return n;
  return finite(Math.expm1(n * Math.log1p(i)) / i, "(F/A)");
}
export function AP(i: number, n: number): number {
  check(i, n);
  if (n === 0) throw new EcoError("(A/P) needs at least one period.");
  return finite(1 / PA(i, n), "(A/P)");
}
export function AF(i: number, n: number): number {
  check(i, n);
  if (n === 0) throw new EcoError("(A/F) needs at least one period.");
  return finite(1 / FA(i, n), "(A/F)");
}

/** Arithmetic gradient present worth factor: gradient G starts at end of period 2 (0 at period 1). */
export function PG(i: number, n: number): number {
  check(i, n);
  if (i === 0) return (n * (n - 1)) / 2;
  if (Math.abs(i) < 1e-5 && n <= 20000) {
    // Direct summation avoids cancellation in (P/A − n·P/F)/i for tiny i.
    let s = 0;
    const v = 1 / (1 + i);
    let vt = v;
    for (let t = 1; t <= n; t++) { s += (t - 1) * vt; vt *= v; }
    return s;
  }
  return finite((PA(i, n) - n * PF(i, n)) / i, "(P/G)");
}
export function AG(i: number, n: number): number {
  check(i, n);
  if (n === 0) throw new EcoError("(A/G) needs at least one period.");
  if (i === 0) return (n - 1) / 2;
  return finite(PG(i, n) / PA(i, n), "(A/G)");
}
export function FG(i: number, n: number): number { return PG(i, n) * FP(i, n); }

/** Geometric gradient: first payment A1 at end of period 1, growing at rate g per period. Returns P/A1. */
export function PA1g(g: number, i: number, n: number): number {
  check(i, n);
  assertFinite(g, "Growth rate");
  if (g <= -1) throw new EcoError("Growth rate must be greater than −100%.");
  if (Math.abs(i - g) < 1e-12) return n / (1 + i);
  const ratio = Math.exp(n * (Math.log1p(g) - Math.log1p(i)));
  return finite((1 - ratio) / (i - g), "(P/A₁, g, i, n)");
}

export function factor(code: FactorCode, i: number, n: number): number {
  switch (code) {
    case "P/F": return PF(i, n);
    case "F/P": return FP(i, n);
    case "P/A": return PA(i, n);
    case "A/P": return AP(i, n);
    case "F/A": return FA(i, n);
    case "A/F": return AF(i, n);
    case "P/G": return PG(i, n);
    case "A/G": return AG(i, n);
    case "F/G": return FG(i, n);
  }
}

/** Continuous compounding factors with nominal continuous rate r. */
export const continuous = {
  PF: (r: number, n: number) => { assertFinite(r, "Rate"); assertPeriods(n); return Math.exp(-r * n); },
  FP: (r: number, n: number) => { assertFinite(r, "Rate"); assertPeriods(n); return Math.exp(r * n); },
  PA: (r: number, n: number) => { assertFinite(r, "Rate"); assertPeriods(n); return r === 0 ? n : -Math.expm1(-r * n) / Math.expm1(r); },
  FA: (r: number, n: number) => { assertFinite(r, "Rate"); assertPeriods(n); return r === 0 ? n : Math.expm1(r * n) / Math.expm1(r); },
};

/** Excel equivalents of each factor (rate in cell i, periods in cell n). */
export const EXCEL_FACTOR: Record<FactorCode, (i: string, n: string) => string> = {
  "P/F": (i, n) => `=1/(1+${i})^${n}`,
  "F/P": (i, n) => `=(1+${i})^${n}`,
  "P/A": (i, n) => `=PV(${i},${n},-1)`,
  "A/P": (i, n) => `=PMT(${i},${n},-1)`,
  "F/A": (i, n) => `=FV(${i},${n},-1)`,
  "A/F": (i, n) => `=PMT(${i},${n},0,-1)`,
  "P/G": (i, n) => `=((1+${i})^${n}-${i}*${n}-1)/(${i}^2*(1+${i})^${n})`,
  "A/G": (i, n) => `=1/${i}-${n}/((1+${i})^${n}-1)`,
  "F/G": (i, n) => `=((1+${i})^${n}-${i}*${n}-1)/${i}^2`,
};

/** Unknown solvers for single-payment and uniform-series problems. */
export function solveN_fromPF(P: number, F: number, i: number): number {
  assertRate(i);
  if (P === 0 || F / P <= 0) throw new EcoError("P and F must be non-zero and have the same sign.");
  if (i === 0) throw new EcoError("With zero interest F always equals P, so n is undefined.");
  return Math.log(F / P) / Math.log1p(i);
}
export function solveI_fromPF(P: number, F: number, n: number): number {
  assertPeriods(n, "Number of periods", false);
  if (P === 0 || F / P <= 0) throw new EcoError("P and F must be non-zero and have the same sign.");
  return Math.pow(F / P, 1 / n) - 1;
}
