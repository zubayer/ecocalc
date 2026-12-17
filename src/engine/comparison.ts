/** Comparing mutually exclusive alternatives, independent projects and capital budgets. */
import { assertRate, EcoError } from "./core";
import { aw, irrAnalysis, pw, validateSeries, type Series } from "./cashflow";

export interface Alternative { name: string; cf: Series; }

export function gcd(a: number, b: number): number { return b === 0 ? a : gcd(b, a % b); }
export function lcm(a: number, b: number): number { return (a * b) / gcd(a, b); }
export function lcmAll(xs: number[]): number { return xs.reduce((a, b) => lcm(a, b)); }

/** Repeat a series to cover `horizon` periods, assuming identical replacement (repeatability). */
export function repeatSeries(cf: Series, horizon: number): Series {
  const life = cf.length - 1;
  if (life < 1) throw new EcoError("Each alternative needs a life of at least one period.");
  if (horizon % life !== 0) throw new EcoError("The study period must be a multiple of the life to repeat.");
  const out = Array(horizon + 1).fill(0);
  for (let start = 0; start < horizon; start += life) cf.forEach((c, t) => { out[start + t] += c; });
  return out;
}

/** Truncate a series at the study period, adding an estimated market value at the cut. */
export function coterminate(cf: Series, study: number, marketValueAtCut = 0): Series {
  const life = cf.length - 1;
  if (study > life) {
    const rep = repeatSeries(cf, Math.ceil(study / life) * life);
    const out = rep.slice(0, study + 1);
    out[study] += marketValueAtCut;
    return out;
  }
  const out = cf.slice(0, study + 1);
  out[study] += marketValueAtCut;
  return out;
}

export type CompareMethod = "AW" | "PW-LCM" | "PW-study";
export interface RankedAlt { name: string; value: number; life: number; series: Series; }
export interface CompareResult {
  method: CompareMethod; horizon: number | null; ranked: RankedAlt[]; best: string; costOnly: boolean; rule: string;
}

/** Ranks mutually exclusive alternatives by PW or AW (higher is better; for cost-only, least negative). */
export function compareMutuallyExclusive(alts: Alternative[], i: number, method: CompareMethod, studyPeriod?: number, marketValues?: number[]): CompareResult {
  assertRate(i);
  if (alts.length < 2) throw new EcoError("Enter at least two alternatives.");
  alts.forEach((a) => validateSeries(a.cf));
  const lives = alts.map((a) => a.cf.length - 1);
  if (lives.some((l) => l < 1)) throw new EcoError("Each alternative needs a life of at least one period.");
  const costOnly = alts.every((a) => a.cf.slice(1).every((c) => c <= 0));
  let horizon: number | null = null;
  let ranked: RankedAlt[];
  if (method === "AW") {
    ranked = alts.map((a) => ({ name: a.name, value: aw(a.cf, i), life: a.cf.length - 1, series: a.cf }));
  } else if (method === "PW-LCM") {
    horizon = lcmAll(lives);
    if (horizon > 600) throw new EcoError(`The least common multiple of the lives is ${horizon} periods. Use annual worth or a study period instead.`);
    ranked = alts.map((a) => { const s = repeatSeries(a.cf, horizon!); return { name: a.name, value: pw(s, i), life: a.cf.length - 1, series: s }; });
  } else {
    if (!studyPeriod || studyPeriod < 1) throw new EcoError("Enter a study period of at least one period.");
    horizon = studyPeriod;
    ranked = alts.map((a, k) => { const s = coterminate(a.cf, studyPeriod, marketValues?.[k] ?? 0); return { name: a.name, value: pw(s, i), life: a.cf.length - 1, series: s }; });
  }
  ranked.sort((a, b) => b.value - a.value);
  const rule = method === "AW"
    ? "Choose the highest annual worth (least EUAC for cost-only). AW assumes each alternative can be repeated identically."
    : method === "PW-LCM"
      ? `Choose the highest present worth over a common ${horizon}-period horizon (least common multiple of lives, repeatability assumed).`
      : `Choose the highest present worth over the ${horizon}-period study period, using the estimated market values at the cut-off.`;
  return { method, horizon, ranked, best: ranked[0].name, costOnly, rule };
}

export interface IncrementStep {
  challenger: string; defender: string; increment: Series; deltaIrr: number | null; irrStatus: string; deltaPw: number; winner: string;
}
export interface IncrementalResult { steps: IncrementStep[]; best: string; note: string; }

/**
 * Incremental rate-of-return analysis for equal-life (or pre-equalised) alternatives.
 * Alternatives are ordered by first cost; each challenger is accepted when its
 * increment over the current defender earns at least MARR. When ΔIRR is not
 * unique, the incremental PW at MARR decides (equivalent rule).
 */
export function incrementalROR(alts: Alternative[], marr: number, includeDoNothing: boolean): IncrementalResult {
  assertRate(marr, "MARR");
  const N = alts[0]?.cf.length;
  if (!N || alts.some((a) => a.cf.length !== N)) throw new EcoError("Incremental analysis needs equal study periods. Equalise the lives first (repeat or coterminate).");
  const list = [...alts].sort((a, b) => -a.cf[0] - -b.cf[0]);
  const steps: IncrementStep[] = [];
  let def: Alternative = includeDoNothing ? { name: "Do nothing", cf: Array(N).fill(0) } : list.shift()!;
  for (const ch of list) {
    const inc = ch.cf.map((c, t) => c - def.cf[t]);
    const a = irrAnalysis(inc);
    const dpw = pw(inc, marr);
    const accept = dpw >= 0;
    steps.push({
      challenger: ch.name, defender: def.name, increment: inc, deltaIrr: a.irr, irrStatus: a.message, deltaPw: dpw,
      winner: accept ? ch.name : def.name,
    });
    if (accept) def = ch;
  }
  return {
    steps, best: def.name,
    note: "Never choose by the highest stand-alone IRR. Each extra dollar of investment must itself earn at least MARR.",
  };
}

export interface Project { name: string; cost: number; pw: number; group?: string; }
export interface PortfolioResult { chosen: string[]; totalCost: number; totalPw: number; evaluated: number; }

/**
 * Capital rationing by exhaustive enumeration (≤ 20 projects). Projects sharing
 * a non-empty `group` are mutually exclusive; others are independent.
 */
export function capitalRationing(projects: Project[], budget: number): PortfolioResult {
  if (projects.length === 0) throw new EcoError("Enter at least one project.");
  if (projects.length > 20) throw new EcoError("Enumeration is limited to 20 projects.");
  if (!(budget >= 0)) throw new EcoError("Budget must be zero or more.");
  let best = { mask: 0, pw: 0, cost: 0 };
  const total = 1 << projects.length;
  for (let mask = 1; mask < total; mask++) {
    let cost = 0, val = 0, ok = true;
    const groups = new Set<string>();
    for (let k = 0; k < projects.length && ok; k++) {
      if (!(mask & (1 << k))) continue;
      const p = projects[k];
      if (p.group) { if (groups.has(p.group)) ok = false; groups.add(p.group); }
      cost += p.cost; val += p.pw;
    }
    if (!ok || cost > budget + 1e-9) continue;
    if (val > best.pw + 1e-9 || (Math.abs(val - best.pw) <= 1e-9 && cost < best.cost)) best = { mask, pw: val, cost };
  }
  return {
    chosen: projects.filter((_, k) => best.mask & (1 << k)).map((p) => p.name),
    totalCost: best.cost, totalPw: best.pw, evaluated: total - 1,
  };
}

/** Independent projects: accept every project with PW ≥ 0 at MARR. */
export function independentSelection(alts: Alternative[], i: number) {
  return alts.map((a) => { const v = pw(a.cf, i); return { name: a.name, pw: v, accept: v >= 0 }; });
}
