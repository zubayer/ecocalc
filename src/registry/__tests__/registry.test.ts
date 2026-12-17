import { describe, expect, it } from "vitest";
import { CALCULATORS, runCalculator } from "../calculators";
import { decompose, solvePresentWorth } from "../solution";
import { pw } from "../../engine/cashflow";
import { EcoError } from "../../engine/core";
import { FACTORS, findFactor } from "../formulas";
import { factor } from "../../engine/factors";

const defaults = (id: string) => Object.fromEntries(CALCULATORS.find((c) => c.id === id)!.fields.map((f) => [f.key, f.default]));

describe("calculator registry", () => {
  it("has unique ids", () => {
    expect(new Set(CALCULATORS.map((c) => c.id)).size).toBe(CALCULATORS.length);
  });
  it.each(CALCULATORS.map((c) => [c.id]))("%s runs on its defaults with finite outputs", (id) => {
    const c = CALCULATORS.find((x) => x.id === id)!;
    const r = runCalculator(c, defaults(id));
    expect(r.outputs.length).toBeGreaterThan(0);
    for (const o of r.outputs) if (typeof o.value === "number") expect(Number.isFinite(o.value)).toBe(true);
    expect(JSON.stringify(r)).not.toMatch(/NaN|Infinity/);
  });
  it("rejects invalid and missing inputs instead of returning results", () => {
    const c = CALCULATORS.find((x) => x.id === "investment-pw")!;
    expect(() => runCalculator(c, { ...defaults("investment-pw"), i: NaN })).toThrow(EcoError);
    expect(() => runCalculator(c, { ...defaults("investment-pw"), n: 2.5 })).toThrow(EcoError);
    expect(() => runCalculator(c, { ...defaults("investment-pw"), i: -150 })).toThrow(EcoError);
    const p = CALCULATORS.find((x) => x.id === "perpetuity")!;
    expect(() => runCalculator(p, { A: 100, i: 5, g: 6 })).toThrow(EcoError);
  });
  it("investment-pw matches the textbook machine example", () => {
    const r = runCalculator(CALCULATORS.find((x) => x.id === "investment-pw")!, defaults("investment-pw"));
    expect(r.outputs[0].value as number).toBeCloseTo(9255.57, 1);
  });
});

describe("solution engine", () => {
  it("factor decomposition equals direct PW for many series", () => {
    const cases = [
      [-50000, 12000, 12000, 12000, 12000, 12000, 18000],
      [-40000, 5000, 7000, 9000, 11000, 13000],
      [0, 0, 0, 100, 100, 100],
      [100, 100, 100, 0],
      [-1000, 2300, -1320],
      [-5, 1, 1, 2, 2, 2, 0, 3],
    ];
    for (const cf of cases) for (const i of [0, 0.05, 0.12]) {
      const sum = decompose(cf, i).reduce((s, t) => s + t.value, 0);
      expect(sum).toBeCloseTo(pw(cf, i), 8);
    }
  });
  it("four methods cross-check", () => {
    const s = solvePresentWorth([-50000, 12000, 12000, 12000, 12000, 12000, 18000], 0.08);
    expect(s.consistent).toBe(true);
    expect(s.methods).toHaveLength(4);
    expect(s.decision).toMatch(/Accept/);
    expect(s.methods[0].lines!.join(" ")).toContain("(P/A, 8.00%, 6)");
  });
});

describe("formula finder", () => {
  it("maps every given/find pair to a factor with consistent values", () => {
    expect(findFactor("A", "P")!.code).toBe("P/A");
    expect(findFactor("F", "A")!.code).toBe("A/F");
    for (const f of FACTORS) expect(Number.isFinite(factor(f.code, 0.1, 10))).toBe(true);
  });
});
