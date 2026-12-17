/** Benefit-cost, break-even, sensitivity, decision trees, Monte Carlo and interpolation. */
import { assertFinite, assertRate, brent, EcoError, finite } from "./core";
import { PA, PF } from "./factors";

/* ---------- Benefit-cost ---------- */
export interface BcInput { pwBenefits: number; pwDisbenefits: number; pwInitial: number; pwOM: number; }
export function benefitCost(x: BcInput) {
  Object.entries(x).forEach(([k, v]) => assertFinite(v, k));
  const costs = x.pwInitial + x.pwOM;
  if (costs <= 0) throw new EcoError("Total cost must be positive.");
  if (x.pwInitial <= 0) throw new EcoError("Initial investment must be positive for the modified ratio.");
  const conventional = (x.pwBenefits - x.pwDisbenefits) / costs;
  const modified = (x.pwBenefits - x.pwDisbenefits - x.pwOM) / x.pwInitial;
  return { conventional, modified, netBenefit: x.pwBenefits - x.pwDisbenefits - costs };
}

export interface BcAlt { name: string; benefits: number; costs: number; }
/** Incremental B/C for mutually exclusive public projects (PW or AW of benefits and costs). */
export function incrementalBC(alts: BcAlt[], includeDoNothing = true) {
  if (alts.length < 1) throw new EcoError("Enter at least one alternative.");
  const list = [...alts].sort((a, b) => a.costs - b.costs);
  let def: BcAlt = includeDoNothing ? { name: "Do nothing", benefits: 0, costs: 0 } : list.shift()!;
  const steps: { challenger: string; defender: string; dB: number; dC: number; ratio: number | null; winner: string }[] = [];
  for (const ch of list) {
    const dB = ch.benefits - def.benefits, dC = ch.costs - def.costs;
    // Alternatives are sorted by cost, so ΔC ≥ 0. Equal cost: take the one with more benefit.
    const ratio: number | null = dC === 0 ? null : dB / dC;
    const accept = dC === 0 ? dB > 0 : dB / dC >= 1;
    steps.push({ challenger: ch.name, defender: def.name, dB, dC, ratio, winner: accept ? ch.name : def.name });
    if (accept) def = ch;
  }
  return { steps, best: def.name };
}

/* ---------- Break-even ---------- */
export function breakEvenQuantity(fixed: number, price: number, variable: number) {
  [fixed, price, variable].forEach((v, k) => assertFinite(v, ["Fixed cost", "Price", "Variable cost"][k]));
  if (fixed < 0) throw new EcoError("Fixed cost must be zero or more.");
  const cm = price - variable;
  if (cm <= 0) throw new EcoError("Price must exceed unit variable cost (positive contribution margin).");
  const q = fixed / cm;
  return { quantity: q, wholeUnits: Math.ceil(q - 1e-12), contributionMargin: cm, revenueAtBE: q * price };
}
export function breakEvenPrice(fixed: number, variable: number, quantity: number) {
  if (!(quantity > 0)) throw new EcoError("Quantity must be positive.");
  return variable + fixed / quantity;
}

/**
 * Generic break-even: finds x in [lo, hi] where f(x) = 0 (e.g. PW as a
 * function of one parameter). Returns null when f does not change sign.
 */
export function breakEven(f: (x: number) => number, lo: number, hi: number): number | null {
  const a = f(lo), b = f(hi);
  if (!Number.isFinite(a) || !Number.isFinite(b)) throw new EcoError("Function is not finite at the search limits.");
  if (a === 0) return lo;
  if (b === 0) return hi;
  if (a * b > 0) {
    // scan for an interior sign change
    const steps = 400;
    let x0 = lo, f0 = a;
    for (let k = 1; k <= steps; k++) {
      const x1 = lo + ((hi - lo) * k) / steps, f1 = f(x1);
      if (f0 * f1 <= 0) return brent(f, x0, x1);
      x0 = x1; f0 = f1;
    }
    return null;
  }
  return brent(f, lo, hi);
}

/** Smallest whole life n (≤ maxN) at which PW of −P + A(P/A) + S(P/F) becomes ≥ 0. */
export function breakEvenLife(P: number, A: number, S: number, i: number, maxN = 200): number | null {
  assertRate(i);
  for (let n = 1; n <= maxN; n++) if (-P + A * PA(i, n) + S * PF(i, n) >= 0) return n;
  return null;
}

/* ---------- Sensitivity ---------- */
export interface SensParam { key: string; label: string; base: number; }
export interface TornadoBar { key: string; label: string; low: number; high: number; swing: number; lowInput: number; highInput: number; }

/** One-way sensitivity: vary each parameter ±pct around base; others at base. */
export function tornado(params: SensParam[], model: (v: Record<string, number>) => number, pct: number): { base: number; bars: TornadoBar[] } {
  const baseVals = Object.fromEntries(params.map((p) => [p.key, p.base]));
  const base = finite(model(baseVals), "Base output");
  const bars = params.map((p) => {
    const lowInput = p.base * (1 - pct), highInput = p.base * (1 + pct);
    const low = finite(model({ ...baseVals, [p.key]: lowInput }));
    const high = finite(model({ ...baseVals, [p.key]: highInput }));
    return { key: p.key, label: p.label, low, high, swing: Math.abs(high - low), lowInput, highInput };
  });
  bars.sort((a, b) => b.swing - a.swing);
  return { base, bars };
}

export function oneWay(param: SensParam, model: (v: Record<string, number>) => number, baseVals: Record<string, number>, from: number, to: number, steps = 20) {
  return Array.from({ length: steps + 1 }, (_, k) => {
    const pct = from + ((to - from) * k) / steps;
    const x = param.base * (1 + pct);
    return { pct, x, y: model({ ...baseVals, [param.key]: x }) };
  });
}

export function twoWay(px: SensParam, py: SensParam, model: (v: Record<string, number>) => number, baseVals: Record<string, number>, pct: number, steps = 8) {
  const xs = Array.from({ length: steps + 1 }, (_, k) => -pct + (2 * pct * k) / steps);
  return {
    xs, ys: xs,
    grid: xs.map((dy) => xs.map((dx) => model({ ...baseVals, [px.key]: px.base * (1 + dx), [py.key]: py.base * (1 + dy) }))),
  };
}

/* ---------- Decision trees ---------- */
export type TreeNode =
  | { kind: "decision"; label: string; children: { label: string; cost?: number; node: TreeNode }[] }
  | { kind: "chance"; label: string; children: { label: string; p: number; node: TreeNode }[] }
  | { kind: "terminal"; label: string; value: number };

export interface Rolled { value: number; best?: string; }

/** Roll back a decision tree: expected value at chance nodes, max (net of branch cost) at decision nodes. */
export function rollback(node: TreeNode): Rolled {
  if (node.kind === "terminal") { assertFinite(node.value, `Outcome ${node.label}`); return { value: node.value }; }
  if (node.kind === "chance") {
    const ps = node.children.reduce((s, c) => s + c.p, 0);
    if (node.children.some((c) => c.p < 0) || Math.abs(ps - 1) > 1e-6) throw new EcoError(`Probabilities at "${node.label}" must be non-negative and sum to 1 (they sum to ${ps.toFixed(4)}).`);
    return { value: node.children.reduce((s, c) => s + c.p * rollback(c.node).value, 0) };
  }
  let best = -Infinity, bestLabel = "";
  for (const c of node.children) {
    const v = rollback(c.node).value - (c.cost ?? 0);
    if (v > best) { best = v; bestLabel = c.label; }
  }
  return { value: best, best: bestLabel };
}

export function expectedValue(outcomes: { p: number; value: number }[]) {
  const ps = outcomes.reduce((s, o) => s + o.p, 0);
  if (outcomes.some((o) => o.p < 0) || Math.abs(ps - 1) > 1e-6) throw new EcoError(`Probabilities must be non-negative and sum to 1 (they sum to ${ps.toFixed(4)}).`);
  const ev = outcomes.reduce((s, o) => s + o.p * o.value, 0);
  const variance = outcomes.reduce((s, o) => s + o.p * (o.value - ev) ** 2, 0);
  return { ev, sd: Math.sqrt(variance) };
}

/* ---------- Monte Carlo ---------- */
export type Dist =
  | { type: "fixed"; value: number }
  | { type: "uniform"; min: number; max: number }
  | { type: "triangular"; min: number; mode: number; max: number }
  | { type: "normal"; mean: number; sd: number };

/** Mulberry32 seeded PRNG so runs are reproducible. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sample(d: Dist, u: () => number): number {
  switch (d.type) {
    case "fixed": return d.value;
    case "uniform": return d.min + (d.max - d.min) * u();
    case "triangular": {
      const { min: a, mode: c, max: b } = d;
      const r = u(), fc = (c - a) / (b - a);
      return r < fc ? a + Math.sqrt(r * (b - a) * (c - a)) : b - Math.sqrt((1 - r) * (b - a) * (b - c));
    }
    case "normal": {
      let u1 = u(); while (u1 === 0) u1 = u();
      return d.mean + d.sd * Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u());
    }
  }
}

export function validateDist(d: Dist, name: string) {
  if (d.type === "uniform" && !(d.max >= d.min)) throw new EcoError(`${name}: max must be ≥ min.`);
  if (d.type === "triangular" && !(d.min <= d.mode && d.mode <= d.max && d.max > d.min)) throw new EcoError(`${name}: need min ≤ most likely ≤ max, with max > min.`);
  if (d.type === "normal" && !(d.sd >= 0)) throw new EcoError(`${name}: standard deviation must be ≥ 0.`);
}

export interface McResult {
  values: number[]; mean: number; sd: number; pNegative: number; p5: number; p50: number; p95: number; min: number; max: number;
  histogram: { x0: number; x1: number; count: number }[];
}

export function monteCarlo(dists: Record<string, Dist>, model: (v: Record<string, number>) => number, trials: number, seed = 12345): McResult {
  if (!Number.isInteger(trials) || trials < 100 || trials > 200000) throw new EcoError("Trials must be a whole number from 100 to 200,000.");
  Object.entries(dists).forEach(([k, d]) => validateDist(d, k));
  const u = rng(seed);
  const values: number[] = [];
  for (let k = 0; k < trials; k++) {
    const v: Record<string, number> = {};
    for (const [key, d] of Object.entries(dists)) v[key] = sample(d, u);
    const y = model(v);
    if (Number.isFinite(y)) values.push(y);
  }
  if (values.length === 0) throw new EcoError("No trial produced a finite result.");
  const sorted = [...values].sort((a, b) => a - b);
  const q = (p: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * (sorted.length - 1))))];
  const mean = values.reduce((s, x) => s + x, 0) / values.length;
  const sd = Math.sqrt(values.reduce((s, x) => s + (x - mean) ** 2, 0) / Math.max(1, values.length - 1));
  const min = sorted[0], max = sorted[sorted.length - 1];
  const bins = 30, w = (max - min) / bins || 1;
  const histogram = Array.from({ length: bins }, (_, k) => ({ x0: min + k * w, x1: min + (k + 1) * w, count: 0 }));
  for (const x of values) histogram[Math.min(bins - 1, Math.floor((x - min) / w))].count++;
  return { values: sorted, mean, sd, pNegative: values.filter((x) => x < 0).length / values.length, p5: q(0.05), p50: q(0.5), p95: q(0.95), min, max, histogram };
}

/* ---------- Interpolation ---------- */
export function interpolate(x0: number, y0: number, x1: number, y1: number, x: number): number {
  [x0, y0, x1, y1, x].forEach((v) => assertFinite(v, "Interpolation input"));
  if (x1 === x0) throw new EcoError("The two known points need different x values.");
  return y0 + ((x - x0) * (y1 - y0)) / (x1 - x0);
}
