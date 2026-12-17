import { describe, expect, it } from "vitest";
import { combinedModel, combinedComparisons, type CombinedInput } from "../combined";
import { afterTax, straightLine } from "../depreciation";
import { pw } from "../cashflow";
import { PF } from "../factors";
import { EcoError } from "../core";

const base: CombinedInput = {
  firstCost: 100000, life: 5, revenue0: 40000, revenueEscalation: 0, om0: 10000, omEscalation: 0, salvageReal: 10000,
  inflation: 0, taxRate: 0.25, depreciation: "SL", loanFraction: 0, loanRate: 0.08, loanYears: 5, workingCapital: 0, marrMarket: 0.1,
};

describe("combined after-tax + inflation + loan model", () => {
  it("reduces to the plain after-tax model with no inflation and no loan", () => {
    const c = combinedModel(base);
    const a = afterTax({ firstCost: 100000, btcf: Array(5).fill(30000), depreciation: straightLine(100000, 0, 5).map((r) => r.depreciation), taxRate: 0.25, salvage: 10000 });
    c.actual.forEach((v, k) => expect(v).toBeCloseTo(a.series[k], 8));
    expect(c.pwActual).toBeCloseTo(pw(a.series, 0.1), 8);
  });

  it("actual dollars at the market rate and real dollars at the real rate give the same PW", () => {
    const c = combinedModel({ ...base, inflation: 0.04, revenueEscalation: 0.05, omEscalation: 0.06, marrMarket: 0.144, loanFraction: 0.6, depreciation: "MACRS", macrsClass: 5 });
    expect(c.realMarr).toBeCloseTo(1.144 / 1.04 - 1, 12);
    expect(c.pwActual).toBeCloseTo(c.pwReal, 6);
  });

  it("escalates revenue and O&M at their own rates and salvage at general inflation", () => {
    const c = combinedModel({ ...base, inflation: 0.03, revenueEscalation: 0.05, omEscalation: 0.08 });
    expect(c.rows[2].revenue).toBeCloseTo(40000 * 1.05 ** 2, 8);
    expect(c.rows[2].om).toBeCloseTo(10000 * 1.08 ** 2, 8);
    expect(c.salvageActual).toBeCloseTo(10000 * 1.03 ** 5, 8);
    expect(c.rows[3].depreciation).toBe(20000); // depreciation does not inflate
  });

  it("without taxes, real PW does not depend on inflation (no loan, everything inflating at f)", () => {
    const r = 0.08;
    const mk = (f: number) => combinedModel({ ...base, taxRate: 0, inflation: f, revenueEscalation: f, omEscalation: f, marrMarket: (1 + r) * (1 + f) - 1 }).pwReal;
    expect(mk(0.06)).toBeCloseTo(mk(0), 6);
  });

  it("with taxes, inflation lowers real PW because depreciation is fixed in actual dollars", () => {
    const r = 0.08;
    const mk = (f: number) => combinedModel({ ...base, inflation: f, revenueEscalation: f, omEscalation: f, marrMarket: (1 + r) * (1 + f) - 1 }).pwReal;
    expect(mk(0.06)).toBeLessThan(mk(0));
  });

  it("borrowing at the MARR adds exactly the PW of the interest tax shield", () => {
    const fin = { ...base, loanFraction: 0.5, loanRate: 0.1, loanYears: 5 };
    const c = combinedComparisons(fin);
    expect(c.financingEffect).toBeCloseTo(c.base.pwInterestTaxShield, 6);
    const noTax = combinedComparisons({ ...fin, taxRate: 0 });
    expect(noTax.financingEffect).toBeCloseTo(0, 6);
  });

  it("repays the whole loan, including a balance still owed at the end of the study", () => {
    const c = combinedModel({ ...base, loanFraction: 0.8, loanRate: 0.07, loanYears: 10 });
    const principal = c.rows.reduce((s, r) => s + r.principal, 0);
    expect(principal).toBeCloseTo(80000, 6);
    expect(c.rows[1].interest).toBeCloseTo(80000 * 0.07, 8);
  });

  it("taxes the disposal gain on actual salvage against book value", () => {
    const c = combinedModel({ ...base, depreciation: "MACRS", macrsClass: 7, inflation: 0.03 });
    expect(c.bookValueAtN).toBeGreaterThan(0); // MACRS 7-year not finished in 5 years
    expect(c.taxOnDisposal).toBeCloseTo(0.25 * (c.salvageActual - c.bookValueAtN), 8);
  });

  it("depreciation tax shield PW is t·Σ D_t (P/F)", () => {
    const c = combinedModel(base);
    expect(c.pwDepreciationTaxShield).toBeCloseTo([1, 2, 3, 4, 5].reduce((s, k) => s + 0.25 * 20000 * PF(0.1, k), 0), 8);
  });

  it("rejects invalid inputs", () => {
    expect(() => combinedModel({ ...base, loanFraction: 1.2 })).toThrow(EcoError);
    expect(() => combinedModel({ ...base, taxRate: 1 })).toThrow(EcoError);
    expect(() => combinedModel({ ...base, inflation: -1 })).toThrow(EcoError);
    expect(() => combinedModel({ ...base, depreciation: "MACRS", macrsClass: 4 })).toThrow(EcoError);
    expect(() => combinedModel({ ...base, life: 0 })).toThrow(EcoError);
  });
});
