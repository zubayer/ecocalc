/** Replacement analysis: economic service life, marginal cost, defender vs challenger. */
import { assertFinite, assertRate, EcoError } from "./core";
import { AP, PF } from "./factors";

export interface EslInput {
  firstCost: number;
  /** Market value at end of year k (index 0 = year 1). */
  marketValues: number[];
  /** Operating & maintenance cost in year k (index 0 = year 1). */
  operatingCosts: number[];
  i: number;
}
export interface EslRow {
  year: number; marketValue: number; operating: number;
  capitalRecovery: number; euacOperating: number; euac: number; marginalCost: number;
}
export interface EslResult { rows: EslRow[]; esl: number; minEuac: number; }

/** Market values from a constant percentage decline per year. */
export function decliningMarketValues(first: number, declineRate: number, years: number): number[] {
  if (declineRate < 0 || declineRate > 1) throw new EcoError("Market value decline must be between 0% and 100%.");
  return Array.from({ length: years }, (_, k) => first * Math.pow(1 - declineRate, k + 1));
}
export function gradientCosts(first: number, gradient: number, years: number): number[] {
  return Array.from({ length: years }, (_, k) => first + k * gradient);
}

/**
 * EUAC(n) = (P − S_n)(A/P, i, n) + S_n·i + [Σ O_k (P/F, i, k)](A/P, i, n).
 * Marginal cost of year k = (S_{k−1} − S_k) + i·S_{k−1} + O_k, with S_0 = P.
 */
export function economicServiceLife(inp: EslInput): EslResult {
  const { firstCost: P, marketValues: S, operatingCosts: O, i } = inp;
  assertFinite(P, "First cost"); assertRate(i);
  if (S.length === 0 || S.length !== O.length) throw new EcoError("Enter the same number of market values and operating costs.");
  const rows: EslRow[] = [];
  let pwO = 0;
  for (let n = 1; n <= S.length; n++) {
    assertFinite(S[n - 1], `Market value year ${n}`); assertFinite(O[n - 1], `Operating cost year ${n}`);
    pwO += O[n - 1] * PF(i, n);
    const ap = AP(i, n);
    const cr = (P - S[n - 1]) * ap + S[n - 1] * i;
    const eo = pwO * ap;
    const prevS = n === 1 ? P : S[n - 2];
    rows.push({
      year: n, marketValue: S[n - 1], operating: O[n - 1], capitalRecovery: cr, euacOperating: eo, euac: cr + eo,
      marginalCost: prevS - S[n - 1] + i * prevS + O[n - 1],
    });
  }
  const best = rows.reduce((a, b) => (b.euac < a.euac - 1e-9 ? b : a));
  return { rows, esl: best.year, minEuac: best.euac };
}

export interface DefenderInput {
  /** Current market value of the defender (opportunity cost). */
  currentValue: number;
  marketValues: number[];
  operatingCosts: number[];
}
export interface ReplacementDecision {
  defender: EslResult;
  challenger: EslResult;
  decision: string;
  keepYears: number;
}

/**
 * Compares the defender (first cost = its current market value, an opportunity
 * cost) with the challenger at its economic life. If the defender's marginal
 * cost stays below the challenger's minimum EUAC, keep the defender for those
 * years; otherwise replace now.
 */
export function defenderVsChallenger(def: DefenderInput, chal: EslInput): ReplacementDecision {
  const d = economicServiceLife({ firstCost: def.currentValue, marketValues: def.marketValues, operatingCosts: def.operatingCosts, i: chal.i });
  const c = economicServiceLife(chal);
  let keep = 0;
  for (const r of d.rows) { if (r.marginalCost <= c.minEuac) keep++; else break; }
  const decision = keep === 0
    ? `Replace now: the defender's next-year marginal cost exceeds the challenger's minimum EUAC.`
    : `Keep the defender ${keep} more year${keep > 1 ? "s" : ""}: its marginal cost stays at or below the challenger's minimum EUAC; re-evaluate each year.`;
  return { defender: d, challenger: c, decision, keepYears: keep };
}
