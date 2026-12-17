/**
 * Core numeric helpers shared by every engine module.
 * Engine functions throw EcoError for invalid domains; the UI catches it and
 * shows the message instead of a stale or non-finite result.
 */
export class EcoError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EcoError";
  }
}

export function assertFinite(x: number, name: string): void {
  if (typeof x !== "number" || !Number.isFinite(x)) throw new EcoError(`${name} must be a finite number.`);
}

export function assertRate(i: number, name = "Interest rate"): void {
  assertFinite(i, name);
  if (i <= -1) throw new EcoError(`${name} must be greater than −100%.`);
}

export function assertPeriods(n: number, name = "Number of periods", allowZero = true): void {
  assertFinite(n, name);
  if (!Number.isInteger(n)) throw new EcoError(`${name} must be a whole number.`);
  if (n < 0 || (!allowZero && n === 0)) throw new EcoError(`${name} must be ${allowZero ? "zero or more" : "at least 1"}.`);
  if (n > 100000) throw new EcoError(`${name} is too large (max 100,000).`);
}

/** Guard every result shown to the user. */
export function finite(x: number, what = "Result"): number {
  if (!Number.isFinite(x)) throw new EcoError(`${what} is not a finite number for these inputs.`);
  return x;
}

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

/** Kahan-compensated sum for long cash flow series. */
export function ksum(xs: number[]): number {
  let s = 0, c = 0;
  for (const x of xs) {
    const y = x - c;
    const t = s + y;
    c = t - s - y;
    s = t;
  }
  return s;
}

export function roundTo(x: number, digits: number): number {
  if (!Number.isFinite(x)) return x;
  const f = Math.pow(10, digits);
  // Round half away from zero, correcting binary representation error.
  return Math.sign(x) * Math.round(Math.abs(x) * f + 1e-9) / f;
}

/** Brent's method on a bracketing interval. */
export function brent(f: (x: number) => number, a: number, b: number, tol = 1e-12, maxIter = 300): number {
  let fa = f(a), fb = f(b);
  if (!Number.isFinite(fa) || !Number.isFinite(fb)) throw new EcoError("Root search hit a non-finite value.");
  if (fa === 0) return a;
  if (fb === 0) return b;
  if (fa * fb > 0) throw new EcoError("Root is not bracketed.");
  let c = a, fc = fa, d = b - a, e = d;
  for (let iter = 0; iter < maxIter; iter++) {
    if (fb * fc > 0) { c = a; fc = fa; d = b - a; e = d; }
    if (Math.abs(fc) < Math.abs(fb)) { a = b; b = c; c = a; fa = fb; fb = fc; fc = fa; }
    const tol1 = 2 * Number.EPSILON * Math.abs(b) + 0.5 * tol;
    const xm = 0.5 * (c - b);
    if (Math.abs(xm) <= tol1 || fb === 0) return b;
    if (Math.abs(e) >= tol1 && Math.abs(fa) > Math.abs(fb)) {
      const s = fb / fa;
      let p: number, q: number;
      if (a === c) { p = 2 * xm * s; q = 1 - s; }
      else {
        const qq = fa / fc, r = fb / fc;
        p = s * (2 * xm * qq * (qq - r) - (b - a) * (r - 1));
        q = (qq - 1) * (r - 1) * (s - 1);
      }
      if (p > 0) q = -q;
      p = Math.abs(p);
      if (2 * p < Math.min(3 * xm * q - Math.abs(tol1 * q), Math.abs(e * q))) { e = d; d = p / q; }
      else { d = xm; e = d; }
    } else { d = xm; e = d; }
    a = b; fa = fb;
    b += Math.abs(d) > tol1 ? d : (xm > 0 ? tol1 : -tol1);
    fb = f(b);
    if (!Number.isFinite(fb)) throw new EcoError("Root search hit a non-finite value.");
  }
  throw new EcoError("Root search did not converge.");
}

/** Find every root of f on [lo, hi] by scanning a grid for sign changes, then refining each with Brent. */
export function allRoots(f: (x: number) => number, grid: number[], tol = 1e-12): number[] {
  const roots: number[] = [];
  let x0 = grid[0], f0 = f(x0);
  if (f0 === 0) roots.push(x0);
  for (let k = 1; k < grid.length; k++) {
    const x1 = grid[k], f1 = f(x1);
    if (!Number.isFinite(f0) || !Number.isFinite(f1)) { x0 = x1; f0 = f1; continue; }
    if (f1 === 0) roots.push(x1);
    else if (f0 !== 0 && f0 * f1 < 0) roots.push(brent(f, x0, x1, tol));
    x0 = x1; f0 = f1;
  }
  return roots.filter((r, k) => k === 0 || Math.abs(r - roots[k - 1]) > 1e-9);
}
