/** Formula registry: Newnan-style factor notation, equations and teaching notes. */
import type { FactorCode } from "../engine/factors";

export type Sym = "P" | "F" | "A" | "G";
export interface FactorInfo {
  code: FactorCode;
  name: string;
  given: Sym;
  find: Sym;
  latex: string;
  excel: string;
  conditions: string[];
  mistakes: string[];
  related: FactorCode[];
  reverse: FactorCode;
  diagram: "single" | "uniform" | "gradient";
}

export const FACTORS: FactorInfo[] = [
  { code: "P/F", name: "Single-payment present worth", given: "F", find: "P", latex: "P = F\\,(1+i)^{-n}", excel: "=PV(i,n,0,-F)",
    conditions: ["F occurs once, at the end of period n", "P is at time 0"], mistakes: ["Using n = number of payments instead of the period index of F", "Mixing nominal and effective rates"],
    related: ["F/P", "P/A"], reverse: "F/P", diagram: "single" },
  { code: "F/P", name: "Single-payment compound amount", given: "P", find: "F", latex: "F = P\\,(1+i)^{n}", excel: "=FV(i,n,0,-P)",
    conditions: ["P at time 0", "F at the end of period n"], mistakes: ["Using simple interest (1 + in) instead of compounding"], related: ["P/F", "F/A"], reverse: "P/F", diagram: "single" },
  { code: "P/A", name: "Uniform-series present worth", given: "A", find: "P", latex: "P = A\\,\\dfrac{(1+i)^{n}-1}{i\\,(1+i)^{n}}", excel: "=PV(i,n,-A)",
    conditions: ["n equal payments A at the ends of periods 1…n", "P falls one period before the first A"], mistakes: ["Applying it to payments that start at time 0 (annuity due) without shifting", "Counting deferred periods as payments"],
    related: ["A/P", "P/F", "P/G"], reverse: "A/P", diagram: "uniform" },
  { code: "A/P", name: "Capital recovery", given: "P", find: "A", latex: "A = P\\,\\dfrac{i\\,(1+i)^{n}}{(1+i)^{n}-1}", excel: "=PMT(i,n,-P)",
    conditions: ["Spreads a time-0 amount into n end-of-period equal amounts"], mistakes: ["Confusing with A/F (sinking fund): A/P = A/F + i"], related: ["P/A", "A/F"], reverse: "P/A", diagram: "uniform" },
  { code: "F/A", name: "Uniform-series compound amount", given: "A", find: "F", latex: "F = A\\,\\dfrac{(1+i)^{n}-1}{i}", excel: "=FV(i,n,-A)",
    conditions: ["F coincides with the last payment A"], mistakes: ["Placing F one period after the last payment"], related: ["A/F", "F/P"], reverse: "A/F", diagram: "uniform" },
  { code: "A/F", name: "Sinking fund", given: "F", find: "A", latex: "A = F\\,\\dfrac{i}{(1+i)^{n}-1}", excel: "=PMT(i,n,0,-F)",
    conditions: ["Equal deposits accumulate to F at the time of the last deposit"], mistakes: ["Using A/P instead"], related: ["F/A", "A/P"], reverse: "F/A", diagram: "uniform" },
  { code: "P/G", name: "Arithmetic gradient present worth", given: "G", find: "P", latex: "P = G\\,\\dfrac{(1+i)^{n}-in-1}{i^{2}(1+i)^{n}}", excel: "=G*((1+i)^n-i*n-1)/(i^2*(1+i)^n)",
    conditions: ["Gradient is 0 at period 1, G at period 2, …, (n−1)G at period n", "The base amount is handled separately with P/A"], mistakes: ["Forgetting the base uniform series", "Starting the gradient at period 1"],
    related: ["A/G", "P/A"], reverse: "P/G", diagram: "gradient" },
  { code: "A/G", name: "Arithmetic gradient uniform series", given: "G", find: "A", latex: "A = G\\left[\\dfrac{1}{i}-\\dfrac{n}{(1+i)^{n}-1}\\right]", excel: "=G*(1/i-n/((1+i)^n-1))",
    conditions: ["Converts a gradient (0, G, 2G, …) into an equivalent uniform series"], mistakes: ["Adding it to the wrong base amount"], related: ["P/G", "A/P"], reverse: "A/G", diagram: "gradient" },
];

export const factorInfo = (code: FactorCode) => FACTORS.find((f) => f.code === code)!;

/** Formula finder: given and find symbols → factor. */
export function findFactor(given: Sym, find: Sym): FactorInfo | null {
  return FACTORS.find((f) => f.given === given && f.find === find) ?? null;
}
