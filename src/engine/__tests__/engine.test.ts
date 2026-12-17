import { describe, expect, it } from "vitest";
import { AG, AF, AP, FA, FP, PA, PA1g, PF, PG, continuous, solveI_fromPF, solveN_fromPF } from "../factors";
import { aw, discountedPayback, fw, irrAnalysis, mirr, metrics, pw, signChanges, simplePayback, solveNAnnuity, solveRateAnnuity, standardInvestment, pwFactorMethod } from "../cashflow";
import { amortization, effectiveFromNominal, nominalFromEffective, ratePerPayment, remainingBalance, loanPayment, effectiveContinuous } from "../interest";
import { MACRS_TABLE, MACRS_CLASSES, afterTax, decliningBalance, macrs, macrsDerived, straightLine, sumOfYearsDigits } from "../depreciation";
import { consistencyCheck, marketRate, realRate, toReal } from "../inflation";
import { decliningMarketValues, defenderVsChallenger, economicServiceLife, gradientCosts } from "../replacement";
import { capitalRationing, compareMutuallyExclusive, coterminate, incrementalROR, lcmAll, repeatSeries } from "../comparison";
import { benefitCost, breakEven, breakEvenLife, breakEvenQuantity, expectedValue, incrementalBC, interpolate, monteCarlo, rollback, tornado } from "../analysis";
import { EcoError, roundTo } from "../core";

/** Independent reference: brute-force summation, no closed forms. */
const refPA = (i: number, n: number) => { let s = 0; for (let t = 1; t <= n; t++) s += 1 / Math.pow(1 + i, t); return s; };
const refPG = (i: number, n: number) => { let s = 0; for (let t = 1; t <= n; t++) s += (t - 1) / Math.pow(1 + i, t); return s; };

describe("compound interest factors", () => {
  it("match standard 4-decimal table values", () => {
    expect(PF(0.1, 5)).toBeCloseTo(0.6209, 4);
    expect(FP(0.06, 10)).toBeCloseTo(1.7908, 4);
    expect(PA(0.1, 10)).toBeCloseTo(6.1446, 4);
    expect(AP(0.1, 10)).toBeCloseTo(0.16275, 5);
    expect(PG(0.1, 10)).toBeCloseTo(22.8913, 4);
    expect(AG(0.1, 10)).toBeCloseTo(3.7255, 4);
    expect(PA(0.08, 6)).toBeCloseTo(4.6229, 4);
  });
  it("agree with brute-force summation across a grid", () => {
    for (const i of [0.0001, 0.005, 0.03, 0.12, 0.5, -0.05]) for (const n of [1, 2, 7, 30, 100]) {
      expect(PA(i, n)).toBeCloseTo(refPA(i, n), 9);
      expect(PG(i, n)).toBeCloseTo(refPG(i, n), 7);
    }
  });
  it("use exact limits at zero interest", () => {
    expect(PA(0, 12)).toBe(12);
    expect(FA(0, 12)).toBe(12);
    expect(AP(0, 4)).toBe(0.25);
    expect(PG(0, 10)).toBe(45);
    expect(AG(0, 10)).toBe(4.5);
    expect(PF(0, 50)).toBe(1);
  });
  it("are continuous as i → 0 (no cancellation)", () => {
    expect(PG(1e-9, 10)).toBeCloseTo(45, 6);
    expect(PG(2e-5, 10)).toBeCloseTo(refPG(2e-5, 10), 9);
    expect(PA(1e-12, 20)).toBeCloseTo(20, 9);
  });
  it("satisfy identities", () => {
    for (const i of [0.04, 0.1, 0.25]) for (const n of [3, 10, 40]) {
      expect(AP(i, n)).toBeCloseTo(AF(i, n) + i, 12);
      expect(FA(i, n)).toBeCloseTo(PA(i, n) * FP(i, n), 9);
      expect(AG(i, n)).toBeCloseTo(1 / i - n / (FP(i, n) - 1), 10);
    }
  });
  it("handle negative rates and very large n", () => {
    expect(PF(-0.02, 5)).toBeCloseTo(1 / Math.pow(0.98, 5), 12);
    expect(PA(0.1, 10000)).toBeCloseTo(10, 9);
    expect(PF(0.1, 10000)).toBe(0);
    expect(FP(1e-6, 1)).toBeCloseTo(1.000001, 12);
  });
  it("reject invalid domains", () => {
    expect(() => PF(-1, 5)).toThrow(EcoError);
    expect(() => PA(0.1, 2.5)).toThrow(EcoError);
    expect(() => PA(NaN, 5)).toThrow(EcoError);
    expect(() => AP(0.1, 0)).toThrow(EcoError);
    expect(() => PF(0.1, -1)).toThrow(EcoError);
  });
  it("geometric gradient, including g = i", () => {
    const i = 0.1, g = 0.05, n = 8;
    let s = 0; for (let t = 1; t <= n; t++) s += Math.pow(1 + g, t - 1) / Math.pow(1 + i, t);
    expect(PA1g(g, i, n)).toBeCloseTo(s, 10);
    expect(PA1g(0.1, 0.1, 8)).toBeCloseTo(8 / 1.1, 12);
  });
  it("continuous compounding", () => {
    expect(continuous.PF(0.1, 5)).toBeCloseTo(Math.exp(-0.5), 12);
    let s = 0; for (let t = 1; t <= 6; t++) s += Math.exp(-0.08 * t);
    expect(continuous.PA(0.08, 6)).toBeCloseTo(s, 12);
  });
  it("solves unknown n and i for single payments", () => {
    expect(solveN_fromPF(1000, 2000, 0.07)).toBeCloseTo(10.2448, 4);
    expect(solveI_fromPF(1000, 2000, 10)).toBeCloseTo(Math.pow(2, 0.1) - 1, 12);
  });
});

describe("cash flow evaluation", () => {
  const machine = standardInvestment(50000, 12000, 6000, 6);
  it("present worth: factor method equals period-by-period discounting", () => {
    const direct = machine.reduce((s, c, t) => s + c / Math.pow(1.08, t), 0);
    expect(pw(machine, 0.08)).toBeCloseTo(direct, 8);
    expect(pwFactorMethod(50000, 12000, 6000, 0.08, 6)).toBeCloseTo(direct, 8);
    expect(direct).toBeCloseTo(9255.57, 1); // 4-decimal tables give 9255.80
  });
  it("PW, FW, AW are mutually consistent", () => {
    const P = pw(machine, 0.08);
    expect(fw(machine, 0.08)).toBeCloseTo(P * FP(0.08, 6), 8);
    expect(aw(machine, 0.08)).toBeCloseTo(P * AP(0.08, 6), 8);
  });
  it("finds a unique IRR that zeroes PW", () => {
    const r = irrAnalysis(machine);
    expect(r.status).toBe("unique");
    expect(pw(machine, r.irr!)).toBeCloseTo(0, 6);
    expect(r.irr!).toBeGreaterThan(0.08);
  });
  it("reports multiple IRRs instead of one", () => {
    const r = irrAnalysis([-1000, 2300, -1320]);
    expect(r.status).toBe("multiple");
    expect(r.roots.map((x) => roundTo(x, 8))).toEqual([0.1, 0.2]);
    expect(r.irr).toBeNull();
  });
  it("reports no IRR when none exists", () => {
    expect(irrAnalysis([-100, 50, -50]).status).toBe("none");
    expect(irrAnalysis([100, 50, 50]).status).toBe("undefined");
    expect(irrAnalysis([0, 0, 0]).status).toBe("undefined");
  });
  it("counts sign changes ignoring zeros", () => {
    expect(signChanges([-5, 0, 3, 0, -1, 2])).toBe(3);
  });
  it("MIRR matches a hand calculation", () => {
    expect(mirr([-120000, 39000, 30000, 21000, 37000, 46000], 0.1, 0.12)).toBeCloseTo(0.12610, 4);
  });
  it("payback periods", () => {
    expect(simplePayback(machine)).toBeCloseTo(4 + 2000 / 12000, 10);
    expect(simplePayback([-100, 10, 10])).toBeNull();
    const d = discountedPayback(machine, 0.08)!;
    expect(d).toBeGreaterThan(simplePayback(machine)!);
    expect(d).toBeLessThanOrEqual(6);
  });
  it("handles period-zero-only and advance/deferred flows", () => {
    expect(pw([500], 0.1)).toBe(500);
    const deferred = [0, 0, 0, 100, 100, 100];
    expect(pw(deferred, 0.1)).toBeCloseTo(100 * PA(0.1, 3) * PF(0.1, 2), 10);
    const due = [100, 100, 100];
    expect(pw(due, 0.1)).toBeCloseTo(100 * PA(0.1, 3) * 1.1, 10);
  });
  it("metrics never return NaN for valid inputs", () => {
    const m = metrics([-1000, 0, 0, 0], 0.1);
    for (const v of [m.pw, m.fw, m.aw]) expect(Number.isFinite(v!)).toBe(true);
    expect(m.irr.status === "undefined" || m.irr.status === "none").toBe(true);
  });
  it("rejects invalid series", () => {
    expect(() => pw([], 0.1)).toThrow(EcoError);
    expect(() => pw([1, NaN], 0.1)).toThrow(EcoError);
    expect(() => pw([1, Infinity], 0.1)).toThrow(EcoError);
  });
  it("solves annuity rate and life", () => {
    const rates = solveRateAnnuity(1000, 263.80, 5);
    expect(rates).toHaveLength(1);
    expect(rates[0]).toBeCloseTo(0.1, 4);
    const { exact, whole } = solveNAnnuity(1000, 263.7975, 0.1);
    expect(exact).toBeCloseTo(5, 3);
    expect(whole).toBe(5);
    expect(() => solveNAnnuity(1000, 50, 0.1)).toThrow(EcoError);
  });
  it("very large and very small magnitudes", () => {
    expect(pw([-1e12, 3e11, 3e11, 3e11, 3e11], 0.05) / 1e12).toBeCloseTo((-1 + 0.3 * PA(0.05, 4)), 10);
    expect(pw([-1e-6, 2e-6], 0.1)).toBeCloseTo(-1e-6 + 2e-6 / 1.1, 18);
  });
});

describe("interest rates and loans", () => {
  it("nominal ↔ effective", () => {
    expect(effectiveFromNominal(0.12, 12)).toBeCloseTo(0.126825, 6);
    expect(nominalFromEffective(effectiveFromNominal(0.09, 4), 4)).toBeCloseTo(0.09, 12);
    expect(effectiveContinuous(0.1)).toBeCloseTo(0.105171, 6);
  });
  it("rate per payment when frequencies differ", () => {
    expect(ratePerPayment(0.12, 12, 4)).toBeCloseTo(Math.pow(1.01, 3) - 1, 12);
    expect(ratePerPayment(0.12, 12, 12)).toBeCloseTo(0.01, 12);
  });
  it("amortization pays the loan off exactly", () => {
    const rows = amortization(10000, 0.01, 12);
    expect(rows[0].payment).toBeCloseTo(888.4879, 4);
    expect(rows[11].balance).toBe(0);
    expect(rows.reduce((s, r) => s + r.principal, 0)).toBeCloseTo(10000, 6);
    expect(remainingBalance(10000, 0.01, 12, 4)).toBeCloseTo(rows[3].balance, 6);
    expect(loanPayment(1200, 0, 12)).toBe(100);
  });
});

describe("depreciation and taxes", () => {
  it("straight line", () => {
    const r = straightLine(50000, 5000, 5);
    expect(r[0].depreciation).toBe(9000);
    expect(r[4].bookValue).toBeCloseTo(5000, 9);
  });
  it("sum-of-years-digits", () => {
    const r = sumOfYearsDigits(10000, 1000, 5);
    expect(r[0].depreciation).toBeCloseTo(3000, 9);
    expect(r[4].bookValue).toBeCloseTo(1000, 9);
  });
  it("double-declining balance and salvage floor", () => {
    expect(decliningBalance(10000, 0, 5, 2).map((r) => roundTo(r.depreciation, 4))).toEqual([4000, 2400, 1440, 864, 518.4]);
    const floored = decliningBalance(10000, 2000, 5, 2);
    expect(Math.min(...floored.map((r) => r.bookValue))).toBeGreaterThanOrEqual(2000 - 1e-9);
    const sw = decliningBalance(10000, 0, 5, 2, true);
    expect(sw[4].bookValue).toBeCloseTo(0, 9);
  });
  it("MACRS tables sum to 100% and match first-principles derivation", () => {
    for (const k of MACRS_CLASSES) {
      const t = MACRS_TABLE[k];
      expect(t.length).toBe(k + 1);
      expect(t.reduce((a, b) => a + b, 0)).toBeCloseTo(100, 1);
      const d = macrsDerived(k);
      t.forEach((p, j) => expect(Math.abs(p - d[j])).toBeLessThan(0.011));
    }
    expect(macrs(100000, 5)[5].bookValue).toBeCloseTo(0, 6);
  });
  it("rejects impossible assets", () => {
    expect(() => straightLine(1000, 2000, 5)).toThrow(EcoError);
    expect(() => straightLine(1000, -1, 5)).toThrow(EcoError);
    expect(() => macrs(1000, 4)).toThrow(EcoError);
  });
  it("after-tax cash flows with disposal gain, loss and negative salvage", () => {
    const dep = straightLine(100000, 0, 5).map((r) => r.depreciation);
    const res = afterTax({ firstCost: 100000, btcf: Array(5).fill(30000), depreciation: dep, taxRate: 0.25, salvage: 10000 });
    expect(res.rows[1].atcf).toBe(27500);
    expect(res.taxOnDisposal).toBe(2500);
    expect(res.series[5]).toBe(27500 + 7500);
    const loss = afterTax({ firstCost: 100000, btcf: Array(5).fill(30000), depreciation: Array(5).fill(10000), taxRate: 0.25, salvage: 20000 });
    expect(loss.gainOnDisposal).toBe(-30000);
    expect(loss.rows[1].atcf).toBe(25000);
    expect(loss.series[5]).toBe(25000 + 20000 + 0.25 * 30000);
    const neg = afterTax({ firstCost: 1000, btcf: [500, 500], depreciation: [500, 500], taxRate: 0.3, salvage: -200 });
    expect(neg.series[2]).toBeCloseTo(500 - 0 + -200 + 60, 9);
    const wc = afterTax({ firstCost: 1000, btcf: [600, 600], depreciation: [500, 500], taxRate: 0.2, salvage: 0, workingCapital: 300 });
    expect(wc.series[0]).toBe(-1300);
    expect(wc.series[2]).toBe(600 - 20 + 300);
    expect(() => afterTax({ firstCost: 100, btcf: [10], depreciation: [200], taxRate: 0.2, salvage: 0 })).toThrow(EcoError);
  });
});

describe("inflation", () => {
  it("market and real rate round trip", () => {
    expect(marketRate(0.05, 0.03)).toBeCloseTo(0.0815, 12);
    expect(realRate(marketRate(0.05, 0.03), 0.03)).toBeCloseTo(0.05, 12);
    expect(toReal(1000, 0.04, 5)).toBeCloseTo(1000 / Math.pow(1.04, 5), 12);
  });
  it("actual-dollar and real-dollar PW agree", () => {
    const c = consistencyCheck([-10000, 3000, 3500, 4000, 4500], 0.12, 0.04);
    expect(c.pwActual).toBeCloseTo(c.pwReal, 8);
  });
});

describe("replacement", () => {
  const inp = { firstCost: 40000, marketValues: decliningMarketValues(40000, 0.2, 10), operatingCosts: gradientCosts(5000, 1000, 10), i: 0.15 };
  it("EUAC equals annual worth of the truncated cost series", () => {
    const r = economicServiceLife(inp);
    for (const row of r.rows) {
      const n = row.year;
      const series = [-40000, ...inp.operatingCosts.slice(0, n).map((o) => -o)];
      series[n] += inp.marketValues[n - 1];
      expect(row.euac).toBeCloseTo(-aw(series, 0.15), 6);
    }
    expect(r.minEuac).toBe(Math.min(...r.rows.map((x) => x.euac)));
  });
  it("defender vs challenger produces a keep/replace decision", () => {
    const d = defenderVsChallenger({ currentValue: 8000, marketValues: [6000, 4500, 3000], operatingCosts: [9000, 11000, 14000] }, inp);
    expect(d.keepYears).toBeGreaterThanOrEqual(0);
    expect(d.decision.length).toBeGreaterThan(10);
  });
});

describe("alternative comparison", () => {
  const A = { name: "A", cf: [-10000, 4000, 4000, 4000] };
  const B = { name: "B", cf: [-15000, 4500, 4500, 4500, 4500, 4500, 4500] };
  it("LCM repetition equals AW ranking", () => {
    expect(lcmAll([3, 6])).toBe(6);
    const rep = repeatSeries(A.cf, 6);
    expect(rep).toEqual([-10000, 4000, 4000, -6000, 4000, 4000, 4000]);
    const byAw = compareMutuallyExclusive([A, B], 0.1, "AW");
    const byPw = compareMutuallyExclusive([A, B], 0.1, "PW-LCM");
    expect(byAw.best).toBe(byPw.best);
    expect(byPw.ranked[0].value).toBeCloseTo(byAw.ranked[0].value * PA(0.1, 6), 6);
  });
  it("coterminated study period", () => {
    expect(coterminate(B.cf, 3, 9000)).toEqual([-15000, 4500, 4500, 13500]);
  });
  it("incremental analysis does not pick the highest stand-alone IRR", () => {
    const X = { name: "X", cf: [-1000, 1500] };      // IRR 50%
    const Y = { name: "Y", cf: [-10000, 12000] };    // IRR 20%, ΔIRR of Y−X = 16.67%
    expect(irrAnalysis(X.cf).irr!).toBeGreaterThan(irrAnalysis(Y.cf).irr!);
    const r = incrementalROR([X, Y], 0.1, true);
    expect(r.best).toBe("Y");
    expect(r.steps[1].deltaIrr!).toBeCloseTo(10500 / 9000 - 1, 6);
    expect(() => incrementalROR([A, B], 0.1, true)).toThrow(EcoError);
  });
  it("capital rationing respects budget and exclusive groups", () => {
    const res = capitalRationing([
      { name: "P1", cost: 50, pw: 20 }, { name: "P2", cost: 30, pw: 15 }, { name: "P3", cost: 40, pw: 18, group: "g" }, { name: "P4", cost: 20, pw: 12, group: "g" },
    ], 100);
    expect(res.totalCost).toBeLessThanOrEqual(100);
    expect(res.chosen).toEqual(["P1", "P2", "P4"]);
    expect(res.totalPw).toBe(47);
  });
});

describe("benefit-cost, break-even, sensitivity, risk", () => {
  it("B/C ratios", () => {
    const r = benefitCost({ pwBenefits: 500, pwDisbenefits: 50, pwInitial: 300, pwOM: 60 });
    expect(r.conventional).toBeCloseTo(450 / 360, 12);
    expect(r.modified).toBeCloseTo(390 / 300, 12);
    const inc = incrementalBC([{ name: "S", benefits: 120, costs: 100 }, { name: "L", benefits: 180, costs: 170 }]);
    expect(inc.best).toBe("S");
  });
  it("break-even", () => {
    expect(breakEvenQuantity(50000, 50, 30).quantity).toBe(2500);
    expect(() => breakEvenQuantity(1, 10, 10)).toThrow(EcoError);
    const cf = standardInvestment(50000, 12000, 6000, 6);
    const ber = breakEven((r) => pw(cf, r), 0, 1)!;
    expect(ber).toBeCloseTo(irrAnalysis(cf).irr!, 8);
    const beA = breakEven((A) => pwFactorMethod(50000, A, 6000, 0.08, 6), 0, 50000)!;
    expect(pwFactorMethod(50000, beA, 6000, 0.08, 6)).toBeCloseTo(0, 6);
    expect(breakEvenLife(50000, 12000, 0, 0.08)).toBe(6);
  });
  it("tornado ranks the most influential input first", () => {
    const model = (v: Record<string, number>) => -v.P + v.A * PA(0.08, 6);
    const t = tornado([{ key: "P", label: "First cost", base: 50000 }, { key: "A", label: "Annual savings", base: 12000 }], model, 0.2);
    expect(t.bars[0].key).toBe("A");
  });
  it("decision tree rollback and EV", () => {
    const tree = { kind: "decision" as const, label: "Invest?", children: [
      { label: "Invest", cost: 100, node: { kind: "chance" as const, label: "Demand", children: [
        { label: "High", p: 0.6, node: { kind: "terminal" as const, label: "H", value: 300 } },
        { label: "Low", p: 0.4, node: { kind: "terminal" as const, label: "L", value: 50 } }] } },
      { label: "Don't", node: { kind: "terminal" as const, label: "0", value: 0 } }] };
    const r = rollback(tree);
    expect(r.value).toBeCloseTo(100, 12);
    expect(r.best).toBe("Invest");
    expect(expectedValue([{ p: 0.5, value: 10 }, { p: 0.5, value: 20 }]).ev).toBe(15);
    expect(() => expectedValue([{ p: 0.5, value: 1 }])).toThrow(EcoError);
  });
  it("Monte Carlo is reproducible and sensible", () => {
    const model = (v: Record<string, number>) => -50000 + v.A * PA(0.08, 6);
    const a = monteCarlo({ A: { type: "triangular", min: 8000, mode: 12000, max: 14000 } }, model, 100000, 7);
    const b = monteCarlo({ A: { type: "triangular", min: 8000, mode: 12000, max: 14000 } }, model, 100000, 7);
    expect(a.mean).toBe(b.mean);
    expect(a.pNegative).toBeGreaterThan(0);
    expect(a.pNegative).toBeLessThan(1);
    const meanA = (8000 + 12000 + 14000) / 3;
    expect(Math.abs(a.mean - model({ A: meanA }))).toBeLessThan(80); // ≈4 standard errors
    const fixed = monteCarlo({ A: { type: "fixed", value: 12000 } }, model, 200);
    expect(fixed.sd).toBeCloseTo(0, 6);
  });
  it("factor-table interpolation and its error", () => {
    const approx = interpolate(0.07, PA(0.07, 10), 0.08, PA(0.08, 10), 0.075);
    const exact = PA(0.075, 10);
    expect(Math.abs(approx - exact)).toBeLessThan(0.01);
    expect(approx).toBeGreaterThan(exact); // P/A is convex in i, so chord lies above
    expect(() => interpolate(1, 2, 1, 3, 1)).toThrow(EcoError);
  });
  it("rounding accuracy", () => {
    expect(roundTo(1.005, 2)).toBe(1.01);
    expect(roundTo(-2.675, 2)).toBe(-2.68);
    expect(roundTo(9255.795, 2)).toBe(9255.8);
  });
});
