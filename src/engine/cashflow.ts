/**
 * Cash flow series analysis. A series is an array of net cash flows indexed by
 * period: cf[0] occurs at time zero (now), cf[t] at the end of period t.
 */
import { allRoots, assertFinite, assertRate, EcoError, finite, ksum } from "./core";
import { AP, PF, FP, PA } from "./factors";

export type Series = number[];

export function validateSeries(cf: Series): void {
  if (!Array.isArray(cf) || cf.length === 0) throw new EcoError("Enter at least one cash flow.");
  cf.forEach((c, t) => assertFinite(c, `Cash flow at period ${t}`));
}

export function pw(cf: Series, i: number): number {
  validateSeries(cf); assertRate(i);
  return finite(ksum(cf.map((c, t) => c * PF(i, t))), "Present worth");
}
export function fw(cf: Series, i: number): number {
  validateSeries(cf); assertRate(i);
  const N = cf.length - 1;
  return finite(ksum(cf.map((c, t) => c * FP(i, N - t))), "Future worth");
}
export function aw(cf: Series, i: number): number {
  const N = cf.length - 1;
  if (N < 1) throw new EcoError("Annual worth needs at least one period after period 0.");
  return finite(pw(cf, i) * AP(i, N), "Annual worth");
}

export interface PeriodRow { t: number; cf: number; factor: number; pv: number; runningPW: number; cumulative: number; }

export function discountTable(cf: Series, i: number): PeriodRow[] {
  validateSeries(cf); assertRate(i);
  let run = 0, cum = 0;
  return cf.map((c, t) => {
    const f = PF(i, t), v = c * f;
    run += v; cum += c;
    return { t, cf: c, factor: f, pv: v, runningPW: run, cumulative: cum };
  });
}

/** Number of sign changes in the series, ignoring zeros (Descartes' rule bound on positive roots of 1+i). */
export function signChanges(cf: Series): number {
  const nz = cf.filter((c) => c !== 0);
  let k = 0;
  for (let t = 1; t < nz.length; t++) if (Math.sign(nz[t]) !== Math.sign(nz[t - 1])) k++;
  return k;
}

/** Norstrom criterion: cumulative series starting negative with exactly one sign change ⇒ unique positive IRR. */
export function norstrom(cf: Series): boolean {
  let cum = 0;
  const cumul = cf.map((c) => (cum += c));
  return cumul[0] < 0 && signChanges(cumul) === 1;
}

export type IrrStatus = "unique" | "multiple" | "none" | "undefined";
export interface IrrResult {
  status: IrrStatus;
  roots: number[];
  /** Root to report when status is unique. */
  irr: number | null;
  signChanges: number;
  norstrom: boolean;
  message: string;
}

/** Rate grid from −99% to +1000%, dense near the usual range. */
function rateGrid(): number[] {
  const g: number[] = [];
  for (let r = -0.99; r < -0.5; r += 0.01) g.push(r);
  for (let r = -0.5; r < 1; r += 0.0025) g.push(r);
  for (let r = 1; r <= 10; r += 0.05) g.push(r);
  return g;
}

/**
 * Finds every IRR in (−99%, 1000%]. Never silently returns a single rate when
 * several exist, and reports clearly when no rate exists.
 */
export function irrAnalysis(cf: Series): IrrResult {
  validateSeries(cf);
  const sc = signChanges(cf);
  const nor = norstrom(cf);
  if (sc === 0) {
    return { status: "undefined", roots: [], irr: null, signChanges: 0, norstrom: false,
      message: "All non-zero cash flows have the same sign, so no rate of return exists." };
  }
  const f = (r: number) => ksum(cf.map((c, t) => c * Math.exp(-t * Math.log1p(r))));
  const roots = allRoots(f, rateGrid());
  if (roots.length === 0) {
    return { status: "none", roots, irr: null, signChanges: sc, norstrom: nor,
      message: "No rate between −99% and 1000% makes present worth zero. Use PW, AW or ERR/MIRR instead." };
  }
  if (roots.length === 1) {
    const note = sc > 1 && !nor ? " The series changes sign more than once, but only one rate was found in the searched range." : "";
    return { status: "unique", roots, irr: roots[0], signChanges: sc, norstrom: nor,
      message: `IRR = ${(roots[0] * 100).toFixed(4)}%.${note}` };
  }
  return { status: "multiple", roots, irr: null, signChanges: sc, norstrom: nor,
    message: `${roots.length} rates make PW zero (${roots.map((r) => (r * 100).toFixed(2) + "%").join(", ")}). IRR is ambiguous; use PW at MARR, or ERR/MIRR.` };
}

/**
 * Modified IRR: negative flows discounted to time 0 at the finance rate,
 * positive flows compounded to period N at the reinvestment rate.
 */
export function mirr(cf: Series, financeRate: number, reinvestRate: number): number {
  validateSeries(cf); assertRate(financeRate, "Finance rate"); assertRate(reinvestRate, "Reinvestment rate");
  const N = cf.length - 1;
  if (N < 1) throw new EcoError("MIRR needs at least two periods.");
  const pvNeg = ksum(cf.map((c, t) => (c < 0 ? c * PF(financeRate, t) : 0)));
  const fvPos = ksum(cf.map((c, t) => (c > 0 ? c * FP(reinvestRate, N - t) : 0)));
  if (pvNeg === 0) throw new EcoError("MIRR needs at least one negative cash flow.");
  if (fvPos === 0) throw new EcoError("MIRR needs at least one positive cash flow.");
  return finite(Math.pow(fvPos / -pvNeg, 1 / N) - 1, "MIRR");
}

/** External rate of return (Newnan approach): both moves use the external rate e. */
export function err(cf: Series, externalRate: number): number {
  return mirr(cf, externalRate, externalRate);
}

/** Simple payback with linear interpolation inside the period where the cumulative turns non-negative. */
export function simplePayback(cf: Series): number | null {
  validateSeries(cf);
  let cum = cf[0];
  if (cum >= 0) return 0;
  for (let t = 1; t < cf.length; t++) {
    const prev = cum;
    cum += cf[t];
    if (cum >= 0) return cf[t] === 0 ? t : t - 1 + -prev / cf[t];
  }
  return null;
}

/** Discounted payback at rate i, same interpolation convention. */
export function discountedPayback(cf: Series, i: number): number | null {
  const rows = discountTable(cf, i);
  if (rows[0].runningPW >= 0) return 0;
  for (let t = 1; t < rows.length; t++) {
    if (rows[t].runningPW >= 0) return t - 1 + -rows[t - 1].runningPW / rows[t].pv;
  }
  return null;
}

export interface Metrics {
  pw: number; fw: number; aw: number | null; irr: IrrResult; mirr: number | null;
  payback: number | null; discountedPayback: number | null; N: number;
}

export function metrics(cf: Series, i: number): Metrics {
  const N = cf.length - 1;
  let m: number | null = null;
  try { m = mirr(cf, i, i); } catch { m = null; }
  return {
    pw: pw(cf, i), fw: fw(cf, i), aw: N >= 1 ? aw(cf, i) : null, irr: irrAnalysis(cf), mirr: m,
    payback: simplePayback(cf), discountedPayback: discountedPayback(cf, i), N,
  };
}

/** PW as a function of rate for profile charts. */
export function pwProfile(cf: Series, from: number, to: number, steps = 60): { rate: number; pw: number }[] {
  const out: { rate: number; pw: number }[] = [];
  for (let k = 0; k <= steps; k++) {
    const r = from + ((to - from) * k) / steps;
    if (r <= -1) continue;
    out.push({ rate: r, pw: pw(cf, r) });
  }
  return out;
}

/** Solve the interest rate i that satisfies P = A (P/A, i, n). Returns all valid rates. */
export function solveRateAnnuity(P: number, A: number, n: number): number[] {
  if (P <= 0 || A <= 0) throw new EcoError("P and A must both be positive.");
  const cf = [-P, ...Array(n).fill(A)];
  return irrAnalysis(cf).roots;
}

/** Smallest n with A (P/A, i, n) ≥ P; also the exact fractional n. */
export function solveNAnnuity(P: number, A: number, i: number): { exact: number; whole: number } {
  assertRate(i);
  if (P <= 0 || A <= 0) throw new EcoError("P and A must both be positive.");
  if (i === 0) return { exact: P / A, whole: Math.ceil(P / A - 1e-12) };
  const x = 1 - (P * i) / A;
  if (x <= 0) throw new EcoError("The payment never recovers P at this rate (A ≤ P·i).");
  const exact = -Math.log(x) / Math.log1p(i);
  return { exact, whole: Math.ceil(exact - 1e-12) };
}

/** Build a series from an initial cost, uniform annual amount, salvage and life. */
export function standardInvestment(first: number, annual: number, salvage: number, n: number): Series {
  return Array.from({ length: n + 1 }, (_, t) => (t === 0 ? -first : annual + (t === n ? salvage : 0)));
}

export const pwFactorMethod = (first: number, annual: number, salvage: number, i: number, n: number) =>
  -first + annual * PA(i, n) + salvage * PF(i, n);
