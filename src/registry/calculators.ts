/**
 * Calculator registry. Every calculator follows the same schema (fields,
 * compute, equations) and calls the shared engine, so no maths is duplicated here.
 */
import { EcoError } from "../engine/core";
import { AF, AG, AP, FA, FP, PA, PA1g, PF, PG, solveI_fromPF, solveN_fromPF } from "../engine/factors";
import { discountedPayback, err, irrAnalysis, mirr, pw, simplePayback, solveNAnnuity, solveRateAnnuity, standardInvestment } from "../engine/cashflow";
import { amortization, compoundInterest, effectiveContinuous, effectiveFromNominal, nominalFromEffective, ratePerPayment, remainingBalance, simpleInterest } from "../engine/interest";
import { afterTax, depreciate, macrs, straightLine, type DepMethod } from "../engine/depreciation";
import { escalate, marketRate, purchasingPower, realRate, toActual, toReal } from "../engine/inflation";
import { decliningMarketValues, defenderVsChallenger, economicServiceLife, gradientCosts } from "../engine/replacement";
import { benefitCost, breakEven, breakEvenLife, breakEvenPrice, breakEvenQuantity, expectedValue } from "../engine/analysis";
import { compareMutuallyExclusive } from "../engine/comparison";
import { fixed, money, pct } from "../lib/format";
import type { Calculator, CalcResult, Field } from "./types";

const R = (x: number) => x / 100;
const f = {
  i: (d = 8, label = "Interest rate i"): Field => ({ key: "i", label, unit: "%", default: d, min: -99.99 }),
  n: (d = 10, label = "Number of periods n"): Field => ({ key: "n", label, unit: "periods", default: d, min: 0, max: 1000, integer: true }),
  money: (key: string, label: string, d: number, min?: number): Field => ({ key, label, unit: "$", default: d, min }),
};
const fs = (i: number) => fixed(i * 100, 2) + "%";

function singleFactor(code: "P/F" | "F/P" | "P/A" | "A/P" | "F/A" | "A/F", given: string, find: string, compute: (i: number, n: number) => number, latex: string, excel: (a: number, i: number, n: number) => string): Calculator {
  return {
    id: code.replace("/", "").toLowerCase(), topic: "Time value of money",
    title: `${find} given ${given}: (${code}, i, n)`,
    summary: `Converts ${given} to its equivalent ${find} using the ${code} factor.`,
    fields: [f.money("amt", `Given ${given}`, 10000), f.i(), f.n()],
    equations: [latex],
    concept: "time-value-of-money",
    compute: (v) => {
      const i = R(v.i), fac = compute(i, v.n), out = v.amt * fac;
      return {
        outputs: [{ label: find, value: out, kind: "money", primary: true }, { label: `(${code}, ${fs(i)}, ${v.n})`, value: fac, kind: "factor" }],
        substitution: `${find} = ${money(v.amt)} × (${code}, ${fs(i)}, ${v.n}) = ${money(v.amt)} × ${fixed(fac, 6)} = ${money(out)}`,
        excel: [excel(v.amt, i, v.n)],
      };
    },
  };
}

function scheduleChart<T extends Record<string, number>>(title: string, rows: T[], x: keyof T & string, ys: { key: keyof T & string; label: string }[], xLabel: string, yLabel: string) {
  return { type: "line" as const, title, data: rows, x, xLabel, yLabel, ys, money: true };
}

export const CALCULATORS: Calculator[] = [
  /* ---------------- A. Time value of money ---------------- */
  singleFactor("P/F", "F", "P", PF, "P = F(1+i)^{-n}", (a, i, n) => `=PV(${i},${n},0,-${a})`),
  singleFactor("F/P", "P", "F", FP, "F = P(1+i)^{n}", (a, i, n) => `=FV(${i},${n},0,-${a})`),
  singleFactor("P/A", "A", "P", PA, "P = A\\dfrac{(1+i)^n-1}{i(1+i)^n}", (a, i, n) => `=PV(${i},${n},-${a})`),
  singleFactor("A/P", "P", "A", AP, "A = P\\dfrac{i(1+i)^n}{(1+i)^n-1}", (a, i, n) => `=PMT(${i},${n},-${a})`),
  singleFactor("F/A", "A", "F", FA, "F = A\\dfrac{(1+i)^n-1}{i}", (a, i, n) => `=FV(${i},${n},-${a})`),
  singleFactor("A/F", "F", "A", AF, "A = F\\dfrac{i}{(1+i)^n-1}", (a, i, n) => `=PMT(${i},${n},0,-${a})`),
  {
    id: "arithmetic-gradient", topic: "Time value of money", title: "Arithmetic gradient series",
    summary: "Base amount A₁ in period 1 that changes by G each period. Splits into a uniform series plus a gradient.",
    fields: [f.money("A1", "Base amount A₁ (period 1)", 5000), f.money("G", "Gradient G per period", 1000), f.i(10), f.n(6)],
    equations: ["P = A_1(P/A,i,n) + G(P/G,i,n)", "A = A_1 + G(A/G,i,n)"], concept: "gradients",
    compute: (v) => {
      const i = R(v.i), n = v.n, pa = PA(i, n), pg = PG(i, n), P = v.A1 * pa + v.G * pg;
      const series = [0, ...Array.from({ length: n }, (_, k) => v.A1 + k * v.G)];
      return {
        outputs: [{ label: "Present worth P", value: P, kind: "money", primary: true }, { label: "Equivalent uniform A", value: n ? v.A1 + v.G * AG(i, n) : null, kind: "money" }, { label: "Future worth F", value: P * FP(i, n), kind: "money" }],
        substitution: `P = ${money(v.A1)}(P/A, ${fs(i)}, ${n}) + ${money(v.G)}(P/G, ${fs(i)}, ${n}) = ${money(v.A1)}(${fixed(pa, 4)}) + ${money(v.G)}(${fixed(pg, 4)}) = ${money(P)}`,
        notes: ["The gradient is zero in period 1, G in period 2 and (n − 1)G in period n."], series,
        excel: [`=PV(i,n,-A1) + G*((1+i)^n-i*n-1)/(i^2*(1+i)^n)`],
      };
    },
  },
  {
    id: "geometric-gradient", topic: "Time value of money", title: "Geometric gradient series",
    summary: "First payment A₁ grows by a constant percentage g each period.",
    fields: [f.money("A1", "First payment A₁", 10000), { key: "g", label: "Growth rate g", unit: "%", default: 5, min: -99.99 }, f.i(10), f.n(8)],
    equations: ["P = A_1\\dfrac{1-\\left(\\frac{1+g}{1+i}\\right)^n}{i-g}\\quad(i\\ne g)", "P = \\dfrac{nA_1}{1+i}\\quad(i=g)"], concept: "gradients",
    compute: (v) => {
      const i = R(v.i), g = R(v.g), fac = PA1g(g, i, v.n), P = v.A1 * fac;
      return {
        outputs: [{ label: "Present worth P", value: P, kind: "money", primary: true }, { label: "(P/A₁, g, i, n)", value: fac, kind: "factor" }, { label: "Last payment", value: v.n ? v.A1 * Math.pow(1 + g, v.n - 1) : null, kind: "money" }],
        substitution: `P = ${money(v.A1)} × ${fixed(fac, 6)} = ${money(P)}`,
        series: [0, ...Array.from({ length: v.n }, (_, k) => v.A1 * Math.pow(1 + g, k))],
      };
    },
  },
  {
    id: "deferred-annuity", topic: "Time value of money", title: "Deferred annuity",
    summary: "n equal payments whose first payment comes after a deferral of d periods.",
    fields: [f.money("A", "Payment A", 2000), { key: "d", label: "First payment at end of period", unit: "periods", default: 4, min: 1, integer: true, max: 500 }, f.i(8), f.n(5, "Number of payments")],
    equations: ["P = A(P/A,i,n)(P/F,i,d-1)"], concept: "time-value-of-money",
    compute: (v) => {
      const i = R(v.i), defer = v.d - 1, P = v.A * PA(i, v.n) * PF(i, defer);
      const series = Array(v.d + v.n).fill(0).map((_, t) => (t >= v.d ? v.A : 0));
      return {
        outputs: [{ label: "Present worth at t = 0", value: P, kind: "money", primary: true }, { label: `Value at t = ${defer} (one period before first payment)`, value: v.A * PA(i, v.n), kind: "money" }],
        substitution: `P = ${money(v.A)}(P/A, ${fs(i)}, ${v.n})(P/F, ${fs(i)}, ${defer}) = ${money(P)}`,
        notes: ["P/A places its result one period before the first payment, so it is then moved back d − 1 periods."], series,
      };
    },
  },
  {
    id: "annuity-due", topic: "Time value of money", title: "Annuity due (beginning-of-period payments)",
    summary: "Equal payments at the start of each period (t = 0 … n − 1).",
    fields: [f.money("A", "Payment A", 1000), f.i(6), f.n(10)],
    equations: ["P = A(P/A,i,n)(1+i) = A + A(P/A,i,n-1)", "F = A(F/A,i,n)(1+i)"], concept: "time-value-of-money",
    compute: (v) => {
      const i = R(v.i), P = v.A * PA(i, v.n) * (1 + i), F = v.A * FA(i, v.n) * (1 + i);
      return {
        outputs: [{ label: "Present worth P (t = 0)", value: P, kind: "money", primary: true }, { label: "Future worth F (t = n)", value: F, kind: "money" }],
        substitution: `P = ${money(v.A)} + ${money(v.A)}(P/A, ${fs(i)}, ${v.n - 1}) = ${money(v.A + v.A * PA(i, Math.max(0, v.n - 1)))}`,
        excel: [`=PV(${i},${v.n},-${v.A},0,1)`], series: Array.from({ length: v.n + 1 }, (_, t) => (t < v.n ? v.A : 0)),
      };
    },
  },
  {
    id: "perpetuity", topic: "Time value of money", title: "Perpetuity",
    summary: "Present worth of an infinite uniform (optionally growing) series.",
    fields: [f.money("A", "Annual amount A", 5000), f.i(5), { key: "g", label: "Growth rate g (0 for level)", unit: "%", default: 0 }],
    equations: ["P = A / i", "P = A_1/(i-g)\\quad(g<i)"], concept: "capitalized-cost",
    compute: (v) => {
      const i = R(v.i), g = R(v.g);
      if (i <= 0) throw new EcoError("A perpetuity needs a positive interest rate.");
      if (g >= i) throw new EcoError("Growth rate must be below the interest rate, or the present worth is infinite.");
      const P = v.A / (i - g);
      return { outputs: [{ label: "Present worth", value: P, kind: "money", primary: true }], substitution: `P = ${money(v.A)} / (${fs(i)} − ${fs(g)}) = ${money(P)}` };
    },
  },
  {
    id: "capitalized-cost", topic: "Time value of money", title: "Capitalized cost",
    summary: "Present worth of a perpetual facility: first cost, recurring annual cost and a periodic replacement.",
    fields: [f.money("P", "First cost", 500000), f.money("A", "Annual operating cost", 20000), f.money("X", "Periodic replacement cost", 100000), { key: "k", label: "Replacement every", unit: "years", default: 20, min: 1, integer: true }, f.i(6)],
    equations: ["CC = P + \\dfrac{A}{i} + \\dfrac{X(A/F,i,k)}{i}"], concept: "capitalized-cost",
    compute: (v) => {
      const i = R(v.i);
      if (i <= 0) throw new EcoError("Capitalized cost needs a positive interest rate.");
      const af = AF(i, v.k), cc = v.P + v.A / i + (v.X * af) / i;
      return {
        outputs: [{ label: "Capitalized cost", value: cc, kind: "money", primary: true }, { label: "Equivalent annual cost (CC × i)", value: cc * i, kind: "money" }],
        substitution: `CC = ${money(v.P)} + ${money(v.A)}/${fixed(i, 4)} + ${money(v.X)}(${fixed(af, 6)})/${fixed(i, 4)} = ${money(cc)}`,
      };
    },
  },
  {
    id: "unknown-n-single", topic: "Time value of money", title: "Unknown n (single payment)",
    summary: "How many periods for P to grow to F at rate i.",
    fields: [f.money("P", "Present amount P", 1000, 0), f.money("F", "Future amount F", 2000, 0), f.i(7)],
    equations: ["n = \\dfrac{\\ln(F/P)}{\\ln(1+i)}"], concept: "time-value-of-money",
    compute: (v) => {
      const n = solveN_fromPF(v.P, v.F, R(v.i));
      return { outputs: [{ label: "Exact n", value: n, kind: "periods", primary: true }, { label: "Whole periods needed", value: Math.ceil(n - 1e-12), kind: "periods" }], excel: [`=NPER(${R(v.i)},0,-${v.P},${v.F})`] };
    },
  },
  {
    id: "unknown-i-single", topic: "Time value of money", title: "Unknown i (single payment)",
    summary: "Interest rate that grows P into F in n periods.",
    fields: [f.money("P", "Present amount P", 1000, 0), f.money("F", "Future amount F", 2000, 0), f.n(10)],
    equations: ["i = (F/P)^{1/n} - 1"], concept: "time-value-of-money",
    compute: (v) => {
      const i = solveI_fromPF(v.P, v.F, v.n);
      return { outputs: [{ label: "Interest rate i", value: i, kind: "pct", primary: true }], excel: [`=RATE(${v.n},0,-${v.P},${v.F})`] };
    },
  },
  {
    id: "unknown-n-annuity", topic: "Time value of money", title: "Unknown n (uniform series)",
    summary: "Number of equal payments A needed to repay or recover P.",
    fields: [f.money("P", "Present amount P", 20000, 0), f.money("A", "Payment A", 3000, 0), f.i(8)],
    equations: ["n = -\\dfrac{\\ln(1 - Pi/A)}{\\ln(1+i)}"], concept: "time-value-of-money",
    compute: (v) => {
      const r = solveNAnnuity(v.P, v.A, R(v.i));
      return { outputs: [{ label: "Exact n", value: r.exact, kind: "periods", primary: true }, { label: "Whole payments needed", value: r.whole, kind: "periods" }], excel: [`=NPER(${R(v.i)},-${v.A},${v.P})`] };
    },
  },
  {
    id: "unknown-i-annuity", topic: "Time value of money", title: "Unknown i (uniform series)",
    summary: "Rate at which n payments of A are equivalent to P (numerical root finding).",
    fields: [f.money("P", "Present amount P", 20000, 0), f.money("A", "Payment A", 3000, 0), f.n(10)],
    equations: ["P = A(P/A,i,n)\\;\\Rightarrow\\;\\text{solve for } i"], concept: "irr",
    compute: (v) => {
      const roots = solveRateAnnuity(v.P, v.A, v.n);
      if (!roots.length) throw new EcoError("No interest rate between −99% and 1000% satisfies the equation (total payments may be less than P).");
      return { outputs: [{ label: "Interest rate i", value: roots[0], kind: "pct", primary: true }], excel: [`=RATE(${v.n},-${v.A},${v.P})`], notes: ["Solved with Brent's method; exact to about 12 significant digits."] };
    },
  },

  /* ---------------- B. Interest & compounding ---------------- */
  {
    id: "simple-vs-compound", topic: "Interest & compounding", title: "Simple vs compound interest",
    summary: "Compare interest earned on the principal only (simple) with interest on interest (compound).",
    fields: [f.money("P", "Principal P", 10000), f.i(8), f.n(10)],
    equations: ["F_{simple} = P(1 + in)", "F_{compound} = P(1+i)^n"], concept: "compound-interest",
    compute: (v) => {
      const i = R(v.i), s = simpleInterest(v.P, i, v.n), c = compoundInterest(v.P, i, v.n);
      const rows = Array.from({ length: v.n + 1 }, (_, t) => ({ t, simple: simpleInterest(v.P, i, t).F, compound: compoundInterest(v.P, i, t).F }));
      return {
        outputs: [{ label: "Compound F", value: c.F, kind: "money", primary: true }, { label: "Simple F", value: s.F, kind: "money" }, { label: "Interest on interest", value: c.F - s.F, kind: "money" }],
        chart: scheduleChart("Growth of the principal", rows, "t", [{ key: "compound", label: "Compound" }, { key: "simple", label: "Simple" }], "Period", "Balance"),
      };
    },
  },
  {
    id: "nominal-effective", topic: "Interest & compounding", title: "Nominal → effective rate",
    summary: "Effective annual rate for a nominal rate compounded m times per year or continuously.",
    fields: [{ key: "r", label: "Nominal annual rate r", unit: "%", default: 12 }, { key: "m", label: "Compounding per year m (0 = continuous)", unit: "per year", default: 12, min: 0, integer: true }],
    equations: ["i_a = \\left(1 + \\dfrac{r}{m}\\right)^m - 1", "i_a = e^{r} - 1\\;\\text{(continuous)}"], concept: "nominal-effective",
    compute: (v) => {
      const r = R(v.r), ia = v.m === 0 ? effectiveContinuous(r) : effectiveFromNominal(r, v.m);
      return {
        outputs: [{ label: "Effective annual rate", value: ia, kind: "pct", primary: true }, { label: "Rate per compounding period", value: v.m === 0 ? null : r / v.m, kind: "pct" }],
        table: { head: ["Compounding", "Effective annual"], rows: [1, 2, 4, 12, 52, 365].map((m) => [m === 1 ? "Annual" : `${m}× per year`, pct(effectiveFromNominal(r, m), 4)]).concat([["Continuous", pct(effectiveContinuous(r), 4)]]) },
        excel: [v.m === 0 ? `=EXP(${r})-1` : `=EFFECT(${r},${v.m})`],
      };
    },
  },
  {
    id: "effective-nominal", topic: "Interest & compounding", title: "Effective → nominal rate",
    summary: "Nominal annual rate (APR) that produces a given effective annual rate.",
    fields: [{ key: "ia", label: "Effective annual rate", unit: "%", default: 12.68 }, { key: "m", label: "Compounding per year m", unit: "per year", default: 12, min: 1, integer: true }],
    equations: ["r = m\\left[(1+i_a)^{1/m} - 1\\right]"], concept: "nominal-effective",
    compute: (v) => ({ outputs: [{ label: "Nominal annual rate", value: nominalFromEffective(R(v.ia), v.m), kind: "pct", primary: true }], excel: [`=NOMINAL(${R(v.ia)},${v.m})`] }),
  },
  {
    id: "payment-period-rate", topic: "Interest & compounding", title: "Rate per payment period",
    summary: "Effective rate per payment when payment and compounding frequencies differ.",
    fields: [{ key: "r", label: "Nominal annual rate r", unit: "%", default: 12 }, { key: "m", label: "Compounding per year (0 = continuous)", unit: "per year", default: 12, min: 0, integer: true }, { key: "p", label: "Payments per year", unit: "per year", default: 4, min: 1, integer: true }],
    equations: ["i_p = \\left(1+\\dfrac{r}{m}\\right)^{m/p} - 1"], concept: "nominal-effective",
    compute: (v) => ({ outputs: [{ label: "Effective rate per payment period", value: ratePerPayment(R(v.r), v.m === 0 ? Infinity : v.m, v.p), kind: "pct", primary: true }], notes: ["Use this rate with n = number of payments in the factor formulas."] }),
  },
  {
    id: "loan-amortization", topic: "Interest & compounding", title: "Loan amortization schedule",
    summary: "Equal end-of-period payments that repay a loan, with interest and principal each period.",
    fields: [f.money("P", "Loan amount", 25000, 0), f.i(0.75, "Interest rate per period"), f.n(36, "Number of payments")],
    equations: ["A = P(A/P,i,n)", "\\text{Interest}_t = i\\,B_{t-1},\\;B_t = B_{t-1} - (A - \\text{Interest}_t)"], concept: "loans",
    compute: (v) => {
      const rows = amortization(v.P, R(v.i), v.n);
      return {
        outputs: [{ label: "Payment per period", value: rows[0]?.payment ?? 0, kind: "money", primary: true }, { label: "Total interest", value: rows.reduce((s, r) => s + r.interest, 0), kind: "money" }],
        table: { head: ["Period", "Payment", "Interest", "Principal", "Balance"], rows: rows.map((r) => [r.t, money(r.payment), money(r.interest), money(r.principal), money(r.balance)]) },
        chart: scheduleChart("Balance and interest by period", rows.map((r) => ({ t: r.t, balance: r.balance, interest: r.interest, principal: r.principal })), "t", [{ key: "balance", label: "Balance" }, { key: "interest", label: "Interest" }, { key: "principal", label: "Principal" }], "Period", "Amount"),
        excel: [`=PMT(${R(v.i)},${v.n},-${v.P})`, `=IPMT(rate,t,n,-P)`, `=PPMT(rate,t,n,-P)`],
      };
    },
  },
  {
    id: "remaining-balance", topic: "Interest & compounding", title: "Remaining loan balance",
    summary: "Balance owed right after payment k: present worth of the remaining payments.",
    fields: [f.money("P", "Loan amount", 200000, 0), f.i(0.5, "Interest rate per period"), f.n(360, "Total payments"), { key: "k", label: "Payments already made k", unit: "periods", default: 60, min: 0, integer: true }],
    equations: ["B_k = A(P/A,i,n-k)"], concept: "loans",
    compute: (v) => {
      const b = remainingBalance(v.P, R(v.i), v.n, v.k);
      return { outputs: [{ label: "Remaining balance", value: b, kind: "money", primary: true }, { label: "Payment", value: v.P * AP(R(v.i), v.n), kind: "money" }], excel: [`=PV(${R(v.i)},${v.n - v.k},-PMT(${R(v.i)},${v.n},-${v.P}))`] };
    },
  },

  /* ---------------- C. Economic evaluation ---------------- */
  {
    id: "investment-pw", topic: "Economic evaluation", title: "PW, AW and FW of an investment",
    summary: "First cost, uniform annual net savings and salvage: present, annual and future worth at MARR.",
    fields: [f.money("P", "First cost", 50000, 0), f.money("A", "Annual net savings", 12000), f.money("S", "Salvage value", 6000), f.i(8, "MARR"), f.n(6, "Life (years)")],
    equations: ["PW = -P + A(P/A,i,n) + S(P/F,i,n)", "AW = PW(A/P,i,n)", "FW = PW(F/P,i,n)"], concept: "present-worth", studio: "/cashflow",
    compute: (v) => {
      const i = R(v.i), n = v.n;
      if (n < 1) throw new EcoError("Life must be at least 1 year.");
      const pa = PA(i, n), pf = PF(i, n), P = -v.P + v.A * pa + v.S * pf;
      return {
        outputs: [{ label: "Present worth", value: P, kind: "money", primary: true }, { label: "Annual worth", value: P * AP(i, n), kind: "money" }, { label: "Future worth", value: P * FP(i, n), kind: "money" }],
        substitution: `PW = −${money(v.P)} + ${money(v.A)}(P/A, ${fs(i)}, ${n}) + ${money(v.S)}(P/F, ${fs(i)}, ${n}) = −${money(v.P)} + ${money(v.A)}(${fixed(pa, 4)}) + ${money(v.S)}(${fixed(pf, 4)}) = ${money(P)}`,
        decision: P >= 0 ? "PW ≥ 0: the investment earns at least the MARR — accept." : "PW < 0: the investment earns less than the MARR — reject.",
        series: standardInvestment(v.P, v.A, v.S, n),
      };
    },
  },
  {
    id: "investment-irr", topic: "Economic evaluation", title: "Internal rate of return",
    summary: "Rate that makes PW zero, with checks for multiple or missing IRRs.",
    fields: [f.money("P", "First cost", 50000, 0), f.money("A", "Annual net cash flow", 12000), f.money("S", "Salvage value", 6000), f.n(6, "Life (years)"), f.i(8, "MARR")],
    equations: ["0 = -P + A(P/A,i^*,n) + S(P/F,i^*,n)"], concept: "irr", studio: "/cashflow",
    compute: (v) => {
      const cf = standardInvestment(v.P, v.A, v.S, v.n), a = irrAnalysis(cf), marr = R(v.i);
      return {
        outputs: [{ label: "IRR", value: a.irr, kind: "pct", primary: true, note: a.status !== "unique" ? a.message : undefined }, { label: "MARR", value: marr, kind: "pct" }],
        decision: a.irr === null ? a.message : a.irr >= marr ? `IRR ${pct(a.irr)} ≥ MARR ${pct(marr)}: accept (for a single, independent project).` : `IRR ${pct(a.irr)} < MARR ${pct(marr)}: reject.`,
        notes: ["For mutually exclusive alternatives, compare with incremental IRR, never by the highest IRR."], series: cf, excel: ["=IRR(range)"],
      };
    },
  },
  {
    id: "mirr-err", topic: "Economic evaluation", title: "MIRR and external rate of return",
    summary: "Rates of return with explicit finance and reinvestment rates; always unique.",
    fields: [f.money("P", "First cost", 50000, 0), f.money("A", "Annual net cash flow", 12000), f.money("S", "Salvage value", 6000), f.n(6, "Life (years)"), { key: "fr", label: "Finance rate", unit: "%", default: 8 }, { key: "rr", label: "Reinvestment rate", unit: "%", default: 8 }],
    equations: ["(1+MIRR)^n = \\dfrac{\\sum_{t} \\max(F_t,0)(1+r)^{n-t}}{-\\sum_t \\min(F_t,0)(1+f)^{-t}}"], concept: "irr",
    compute: (v) => {
      const cf = standardInvestment(v.P, v.A, v.S, v.n);
      return { outputs: [{ label: "MIRR", value: mirr(cf, R(v.fr), R(v.rr)), kind: "pct", primary: true }, { label: "ERR (single external rate = finance rate)", value: err(cf, R(v.fr)), kind: "pct" }], excel: [`=MIRR(range,${R(v.fr)},${R(v.rr)})`], series: cf };
    },
  },
  {
    id: "payback", topic: "Economic evaluation", title: "Simple and discounted payback",
    summary: "Time until cumulative (or discounted cumulative) cash flow recovers the investment.",
    fields: [f.money("P", "First cost", 50000, 0), f.money("A", "Annual net cash flow", 12000), f.money("S", "Salvage value", 6000), f.n(6, "Life (years)"), f.i(8)],
    equations: ["\\sum_{t=0}^{n_p} F_t \\ge 0", "\\sum_{t=0}^{n_p} F_t(1+i)^{-t} \\ge 0"], concept: "payback",
    compute: (v) => {
      const cf = standardInvestment(v.P, v.A, v.S, v.n), sp = simplePayback(cf), dp = discountedPayback(cf, R(v.i));
      let c = 0, d = 0;
      const rows = cf.map((x, t) => { c += x; d += x * PF(R(v.i), t); return { t, cumulative: c, discounted: d }; });
      return {
        outputs: [{ label: "Simple payback", value: sp, kind: "periods", primary: true, note: sp === null ? "Not reached within the life" : undefined }, { label: "Discounted payback", value: dp, kind: "periods", note: dp === null ? "Not reached within the life" : undefined }],
        chart: { ...scheduleChart("Cumulative cash flow", rows, "t", [{ key: "cumulative", label: "Cumulative" }, { key: "discounted", label: "Discounted cumulative" }], "Period", "Amount"), refY: 0 },
        notes: ["Payback ignores cash flows after the payback point, so use it as a screen, not a decision rule. Fractions assume cash flow arrives evenly within the period."],
        series: cf,
      };
    },
  },
  {
    id: "euac", topic: "Economic evaluation", title: "Equivalent uniform annual cost (EUAC)",
    summary: "Annual cost of owning and running an asset: capital recovery plus operating cost.",
    fields: [f.money("P", "First cost", 30000, 0), f.money("S", "Salvage value", 5000), f.money("C", "Annual operating cost", 4000, 0), f.i(10), f.n(8, "Life (years)")],
    equations: ["EUAC = (P - S)(A/P,i,n) + S\\,i + C"], concept: "annual-worth",
    compute: (v) => {
      const i = R(v.i), ap = AP(i, v.n), cr = (v.P - v.S) * ap + v.S * i;
      return {
        outputs: [{ label: "EUAC", value: cr + v.C, kind: "money", primary: true }, { label: "Capital recovery CR", value: cr, kind: "money" }],
        substitution: `EUAC = (${money(v.P)} − ${money(v.S)})(${fixed(ap, 5)}) + ${money(v.S)}(${fixed(i, 4)}) + ${money(v.C)} = ${money(cr + v.C)}`,
      };
    },
  },

  /* ---------------- D. Alternative comparison ---------------- */
  {
    id: "two-cost-alternatives", topic: "Alternative comparison", title: "Two cost-only alternatives (unequal lives)",
    summary: "Compare by EUAC assuming repeatability; the lower annual cost wins.",
    fields: [f.money("P1", "A: first cost", 20000, 0), f.money("C1", "A: annual cost", 5000, 0), f.money("S1", "A: salvage", 2000), { key: "n1", label: "A: life", unit: "years", default: 4, min: 1, integer: true },
      f.money("P2", "B: first cost", 32000, 0), f.money("C2", "B: annual cost", 3500, 0), f.money("S2", "B: salvage", 4000), { key: "n2", label: "B: life", unit: "years", default: 6, min: 1, integer: true }, f.i(10)],
    equations: ["EUAC_j = (P_j - S_j)(A/P,i,n_j) + S_j\\,i + C_j"], concept: "comparison", studio: "/compare",
    compute: (v) => {
      const mk = (P: number, C: number, S: number, n: number) => Array.from({ length: n + 1 }, (_, t) => (t === 0 ? -P : -C + (t === n ? S : 0)));
      const r = compareMutuallyExclusive([{ name: "A", cf: mk(v.P1, v.C1, v.S1, v.n1) }, { name: "B", cf: mk(v.P2, v.C2, v.S2, v.n2) }], R(v.i), "AW");
      const byName = Object.fromEntries(r.ranked.map((x) => [x.name, -x.value]));
      return {
        outputs: [{ label: "Choose", value: `Alternative ${r.best}`, kind: "text", primary: true }, { label: "EUAC of A", value: byName.A, kind: "money" }, { label: "EUAC of B", value: byName.B, kind: "money" }],
        decision: `${r.best} has the lower equivalent uniform annual cost. ${r.rule}`,
      };
    },
  },
  {
    id: "make-or-buy", topic: "Alternative comparison", title: "Make or buy",
    summary: "Annual cost of producing in-house (fixed + variable) vs purchasing at a unit price.",
    fields: [f.money("F", "Make: annual fixed cost (incl. capital recovery)", 40000, 0), f.money("v", "Make: variable cost per unit", 6, 0), f.money("b", "Buy: price per unit", 10, 0), { key: "q", label: "Annual volume", unit: "units", default: 12000, min: 0 }],
    equations: ["TC_{make} = F + vQ", "TC_{buy} = bQ", "Q^* = F/(b - v)"], concept: "break-even",
    compute: (v) => {
      const make = v.F + v.v * v.q, buy = v.b * v.q;
      const be = v.b > v.v ? v.F / (v.b - v.v) : null;
      return {
        outputs: [{ label: "Choose", value: make < buy ? "Make" : make > buy ? "Buy" : "Indifferent", kind: "text", primary: true }, { label: "Annual cost to make", value: make, kind: "money" }, { label: "Annual cost to buy", value: buy, kind: "money" }, { label: "Break-even volume", value: be, kind: "number", note: be === null ? "Buying is always cheaper per unit" : undefined }],
        decision: be === null ? "The purchase price is at or below the variable cost of making, so buying is cheaper at every volume." : `Above ${Math.ceil(be).toLocaleString()} units per year making is cheaper; below it, buying is cheaper.`,
      };
    },
  },
  {
    id: "lease-or-buy", topic: "Alternative comparison", title: "Lease or buy (before tax)",
    summary: "Present worth of buying (first cost less salvage) vs leasing (payments at the start of each year).",
    fields: [f.money("P", "Purchase price", 60000, 0), f.money("S", "Salvage at end", 15000), f.money("L", "Annual lease payment (start of year)", 14000, 0), f.money("M", "Buyer's extra annual maintenance", 1000, 0), f.i(8), f.n(5, "Years")],
    equations: ["PW_{buy} = -P - M(P/A,i,n) + S(P/F,i,n)", "PW_{lease} = -L - L(P/A,i,n-1)"], concept: "comparison",
    compute: (v) => {
      const i = R(v.i), buy = -v.P - v.M * PA(i, v.n) + v.S * PF(i, v.n), lease = -v.L - v.L * PA(i, Math.max(0, v.n - 1));
      return {
        outputs: [{ label: "Choose", value: buy > lease ? "Buy" : buy < lease ? "Lease" : "Indifferent", kind: "text", primary: true }, { label: "PW of buying", value: buy, kind: "money" }, { label: "PW of leasing", value: lease, kind: "money" }],
        notes: ["Before-tax comparison. Taxes, depreciation and lease deductibility can change the answer; use the Tax studio for after-tax analysis."],
      };
    },
  },

  /* ---------------- E. Benefit-cost ---------------- */
  {
    id: "bc-ratio", topic: "Benefit-cost", title: "Benefit-cost ratio (public project)",
    summary: "Conventional and modified B/C from annual benefits, disbenefits and O&M over a life.",
    fields: [f.money("P", "Initial investment", 1000000, 0), f.money("B", "Annual benefits to users", 180000, 0), f.money("D", "Annual disbenefits", 20000, 0), f.money("OM", "Annual O&M cost", 30000, 0), f.i(7), f.n(20, "Life (years)")],
    equations: ["B/C = \\dfrac{PW(B) - PW(D)}{PW(I) + PW(O\\&M)}", "B/C_{mod} = \\dfrac{PW(B) - PW(D) - PW(O\\&M)}{PW(I)}"], concept: "benefit-cost",
    compute: (v) => {
      const pa = PA(R(v.i), v.n);
      const r = benefitCost({ pwBenefits: v.B * pa, pwDisbenefits: v.D * pa, pwInitial: v.P, pwOM: v.OM * pa });
      return {
        outputs: [{ label: "Conventional B/C", value: r.conventional, kind: "number", primary: true }, { label: "Modified B/C", value: r.modified, kind: "number" }, { label: "PW of net benefits", value: r.netBenefit, kind: "money" }],
        decision: r.conventional >= 1 ? "B/C ≥ 1: benefits justify costs at this discount rate." : "B/C < 1: benefits do not justify costs.",
        notes: ["Both ratios always agree on whether B/C ≥ 1, but their magnitudes differ. Compare mutually exclusive projects incrementally."],
      };
    },
  },

  /* ---------------- F. Depreciation & tax ---------------- */
  {
    id: "depreciation", topic: "Depreciation & tax", title: "Depreciation schedule",
    summary: "Straight line, declining balance, double-declining balance, sum-of-years-digits or MACRS.",
    fields: [{ key: "method", label: "Method", default: 0, options: [{ value: 0, label: "Straight line" }, { value: 1, label: "Double-declining balance" }, { value: 2, label: "150% declining balance" }, { value: 3, label: "Sum-of-years-digits" }, { value: 4, label: "MACRS (GDS, half-year)" }] },
      f.money("cost", "Cost basis", 50000, 0), f.money("salvage", "Salvage (ignored by MACRS)", 5000, 0), { key: "life", label: "Life / MACRS class", unit: "years", default: 5, min: 1, max: 60, integer: true }, { key: "sw", label: "Switch DB to straight line", default: 1, options: [{ value: 1, label: "Yes" }, { value: 0, label: "No" }] }],
    equations: ["D_{SL} = (B - S)/N", "D_t = B\\,R(1-R)^{t-1},\\; R = k/N", "D_t = \\dfrac{N-t+1}{N(N+1)/2}(B - S)", "D_t = r_t\\,B\\;\\text{(MACRS)}"], concept: "depreciation", studio: "/tax",
    compute: (v) => {
      const m: DepMethod = (["SL", "DDB", "DB", "SYD", "MACRS"] as DepMethod[])[v.method];
      const rows = depreciate(m, v.cost, v.salvage, v.life, { multiplier: 1.5, switchToSL: v.sw === 1 });
      return {
        outputs: [{ label: "Year-1 depreciation", value: rows[0].depreciation, kind: "money", primary: true }, { label: "Total depreciation", value: rows[rows.length - 1].accumulated, kind: "money" }, { label: "Final book value", value: rows[rows.length - 1].bookValue, kind: "money" }],
        table: { head: ["Year", "Depreciation", "Accumulated", "Book value"], rows: rows.map((r) => [r.year, money(r.depreciation), money(r.accumulated), money(r.bookValue)]) },
        chart: scheduleChart("Book value and depreciation", [{ year: 0, bookValue: v.cost, depreciation: 0 }, ...rows.map((r) => ({ year: r.year, bookValue: r.bookValue, depreciation: r.depreciation }))], "year", [{ key: "bookValue", label: "Book value" }, { key: "depreciation", label: "Depreciation" }], "Year", "Amount"),
        excel: m === "SL" ? [`=SLN(${v.cost},${v.salvage},${v.life})`] : m === "SYD" ? [`=SYD(${v.cost},${v.salvage},${v.life},t)`] : m === "DDB" ? [`=DDB(${v.cost},${v.salvage},${v.life},t)`] : m === "DB" ? [`=DDB(${v.cost},${v.salvage},${v.life},t,1.5)`] : ["MACRS: =cost × table rate (IRS Pub. 946 Table A-1)"],
        notes: m === "MACRS" ? ["MACRS recovers the full basis over class + 1 tax years and ignores salvage. Life must be a GDS class: 3, 5, 7, 10, 15 or 20."] : ["Declining balance never depreciates below salvage."],
      };
    },
  },
  {
    id: "after-tax", topic: "Depreciation & tax", title: "After-tax present worth",
    summary: "BTCF → depreciation → taxable income → tax → ATCF, including tax on disposal.",
    fields: [f.money("P", "First cost", 100000, 0), f.money("A", "Annual before-tax cash flow", 30000), f.money("S", "Salvage (market value) at end", 10000), f.n(5, "Life (years)"), { key: "dep", label: "Depreciation", default: 1, options: [{ value: 0, label: "Straight line to zero" }, { value: 1, label: "MACRS 5-year" }, { value: 2, label: "MACRS 7-year" }, { value: 3, label: "MACRS 3-year" }] }, { key: "t", label: "Incremental tax rate", unit: "%", default: 25, min: 0, max: 99.99 }, f.i(10, "After-tax MARR")],
    equations: ["TI_t = BTCF_t - D_t", "ATCF_t = BTCF_t - t\\,TI_t", "ATCF_{disposal} = S - t(S - BV_N)"], concept: "after-tax", studio: "/tax",
    compute: (v) => {
      const n = v.n;
      if (n < 1) throw new EcoError("Life must be at least 1 year.");
      const dep = v.dep === 0 ? straightLine(v.P, 0, n).map((r) => r.depreciation) : macrs(v.P, [0, 5, 7, 3][v.dep]).map((r) => r.depreciation).slice(0, n);
      const res = afterTax({ firstCost: v.P, btcf: Array(n).fill(v.A), depreciation: dep, taxRate: R(v.t), salvage: v.S });
      const i = R(v.i), atPw = pw(res.series, i);
      return {
        outputs: [{ label: "After-tax PW", value: atPw, kind: "money", primary: true }, { label: "After-tax IRR", value: irrAnalysis(res.series).irr, kind: "pct" }, { label: "Book value at disposal", value: res.bookValueAtDisposal, kind: "money" }, { label: "Tax on disposal", value: res.taxOnDisposal, kind: "money" }],
        table: { head: ["Year", "BTCF", "Depreciation", "Taxable income", "Tax", "ATCF"], rows: res.rows.map((r, k) => [r.year, money(r.btcf), money(r.depreciation), money(r.taxableIncome), money(r.tax), money(res.series[k])]) },
        decision: atPw >= 0 ? "After-tax PW ≥ 0: acceptable at the after-tax MARR." : "After-tax PW < 0: not acceptable at the after-tax MARR.",
        notes: ["Disposal before MACRS finishes: the undepreciated basis is the book value. Simplified: the full-year MACRS rates are used for years kept (a half-year disposal-year rule is not applied)."],
        series: res.series,
      };
    },
  },
  {
    id: "tax-shield", topic: "Depreciation & tax", title: "Depreciation tax savings",
    summary: "Tax saved each year because depreciation reduces taxable income.",
    fields: [f.money("D", "Depreciation charge", 10000, 0), { key: "t", label: "Tax rate", unit: "%", default: 25, min: 0, max: 99.99 }],
    equations: ["\\text{Tax savings} = t \\times D"], concept: "after-tax",
    compute: (v) => ({ outputs: [{ label: "Tax savings", value: R(v.t) * v.D, kind: "money", primary: true }], notes: ["Depreciation is not a cash flow itself; its effect on cash is only through tax."] }),
  },
  {
    id: "disposal-tax", topic: "Depreciation & tax", title: "Asset disposal taxation",
    summary: "Tax on the gain (or credit on the loss) when an asset is sold for more or less than book value.",
    fields: [f.money("S", "Selling price", 30000), f.money("BV", "Book value at sale", 20000, 0), { key: "t", label: "Tax rate", unit: "%", default: 25, min: 0, max: 99.99 }],
    equations: ["\\text{Gain} = S - BV", "\\text{ATCF} = S - t(S - BV)"], concept: "after-tax",
    compute: (v) => {
      const g = v.S - v.BV, tax = R(v.t) * g;
      return { outputs: [{ label: "After-tax cash from sale", value: v.S - tax, kind: "money", primary: true }, { label: g >= 0 ? "Gain (recaptured depreciation)" : "Loss", value: g, kind: "money" }, { label: g >= 0 ? "Tax due" : "Tax credit", value: Math.abs(tax), kind: "money" }] };
    },
  },

  /* ---------------- G. Inflation ---------------- */
  {
    id: "market-real-rate", topic: "Inflation", title: "Market and real interest rates",
    summary: "Combine or separate the real rate and the inflation rate.",
    fields: [{ key: "i", label: "Market (combined) rate", unit: "%", default: 12 }, { key: "f", label: "General inflation rate", unit: "%", default: 4 }],
    equations: ["i = i' + f + i'f", "i' = \\dfrac{1+i}{1+f} - 1"], concept: "inflation",
    compute: (v) => {
      const r = realRate(R(v.i), R(v.f));
      return { outputs: [{ label: "Real rate i′", value: r, kind: "pct", primary: true }, { label: "Check: market from real", value: marketRate(r, R(v.f)), kind: "pct" }, { label: "Common approximation i − f", value: R(v.i) - R(v.f), kind: "pct", note: "Approximate only" }] };
    },
  },
  {
    id: "actual-real-dollars", topic: "Inflation", title: "Actual ↔ real dollars",
    summary: "Convert between then-current (actual) and base-year (real, constant) dollars.",
    fields: [f.money("X", "Amount", 10000), { key: "f", label: "Inflation rate", unit: "%", default: 3 }, f.n(10, "Years from base year")],
    equations: ["R_n = A_n(1+f)^{-n}", "A_n = R_n(1+f)^{n}"], concept: "inflation",
    compute: (v) => ({ outputs: [{ label: "Real value of an actual amount", value: toReal(v.X, R(v.f), v.n), kind: "money", primary: true }, { label: "Actual amount needed for the same real value", value: toActual(v.X, R(v.f), v.n), kind: "money" }, { label: "Purchasing power of $1", value: purchasingPower(R(v.f), v.n), kind: "money" }] }),
  },
  {
    id: "differential-inflation", topic: "Inflation", title: "Differential inflation (escalating cost)",
    summary: "PW of a cost that escalates at its own rate e, discounted at the market rate.",
    fields: [f.money("C", "Cost in base-year dollars (year 0 price)", 10000), { key: "e", label: "Specific escalation rate e", unit: "%", default: 6 }, f.i(10, "Market rate"), f.n(8, "Years")],
    equations: ["A_t = C(1+e)^t", "PW = \\sum_{t=1}^{n} A_t(1+i)^{-t} = C(1+e)(P/A_1,e,i,n)"], concept: "inflation",
    compute: (v) => {
      const e = R(v.e), i = R(v.i), A1 = escalate(v.C, e, 1), P = A1 * PA1g(e, i, v.n);
      return { outputs: [{ label: "PW of escalating cost", value: P, kind: "money", primary: true }, { label: "Year-1 actual cost", value: A1, kind: "money" }, { label: "Final-year actual cost", value: escalate(v.C, e, v.n), kind: "money" }] };
    },
  },

  /* ---------------- H. Replacement ---------------- */
  {
    id: "economic-life", topic: "Replacement", title: "Economic service life",
    summary: "Life that minimizes EUAC when market value falls and operating costs rise.",
    fields: [f.money("P", "First cost", 40000, 0), { key: "d", label: "Market value decline per year", unit: "%", default: 20, min: 0, max: 100 }, f.money("O1", "Year-1 operating cost", 5000, 0), f.money("G", "Operating cost increase per year", 1000), f.i(15, "MARR"), { key: "N", label: "Lives to evaluate", unit: "years", default: 10, min: 1, max: 60, integer: true }],
    equations: ["EUAC(n) = (P - S_n)(A/P,i,n) + S_n i + \\left[\\sum_{t=1}^{n} O_t(P/F,i,t)\\right](A/P,i,n)"], concept: "replacement", studio: "/tax?tab=replacement",
    compute: (v) => {
      const r = economicServiceLife({ firstCost: v.P, marketValues: decliningMarketValues(v.P, R(v.d), v.N), operatingCosts: gradientCosts(v.O1, v.G, v.N), i: R(v.i) });
      return {
        outputs: [{ label: "Economic service life", value: r.esl, kind: "periods", primary: true }, { label: "Minimum EUAC", value: r.minEuac, kind: "money" }],
        table: { head: ["Life", "Market value", "Capital recovery", "EUAC of O&M", "Total EUAC", "Marginal cost"], rows: r.rows.map((x) => [x.year, money(x.marketValue), money(x.capitalRecovery), money(x.euacOperating), money(x.euac), money(x.marginalCost)]) },
        chart: scheduleChart("EUAC versus life", r.rows.map((x) => ({ year: x.year, euac: x.euac, capital: x.capitalRecovery, operating: x.euacOperating })), "year", [{ key: "euac", label: "Total EUAC" }, { key: "capital", label: "Capital recovery" }, { key: "operating", label: "O&M" }], "Life (years)", "EUAC"),
        decision: `Keep each unit ${r.esl} year${r.esl > 1 ? "s" : ""}: that life gives the lowest equivalent annual cost (${money(r.minEuac)}).`,
        notes: r.esl === v.N ? [`The minimum falls on the last life evaluated (${v.N} years), so the true economic life may be longer. Increase “Lives to evaluate”.`] : undefined,
      };
    },
  },
  {
    id: "defender-challenger", topic: "Replacement", title: "Defender vs challenger",
    summary: "Keep the existing asset while its marginal cost is below the challenger's minimum EUAC.",
    fields: [f.money("V", "Defender: current market value", 8000, 0), { key: "dd", label: "Defender: value decline per year", unit: "%", default: 25, min: 0, max: 100 }, f.money("DO", "Defender: next-year O&M", 9000, 0), f.money("DG", "Defender: O&M increase per year", 2000),
      f.money("P", "Challenger: first cost", 40000, 0), { key: "d", label: "Challenger: value decline per year", unit: "%", default: 20, min: 0, max: 100 }, f.money("O1", "Challenger: year-1 O&M", 5000, 0), f.money("G", "Challenger: O&M increase per year", 1000), f.i(15, "MARR")],
    equations: ["MC_t = (S_{t-1} - S_t) + iS_{t-1} + O_t", "\\text{Keep while } MC_t \\le EUAC^*_{challenger}"], concept: "replacement",
    compute: (v) => {
      const years = 5;
      const r = defenderVsChallenger(
        { currentValue: v.V, marketValues: decliningMarketValues(v.V, R(v.dd), years), operatingCosts: gradientCosts(v.DO, v.DG, years) },
        { firstCost: v.P, marketValues: decliningMarketValues(v.P, R(v.d), 15), operatingCosts: gradientCosts(v.O1, v.G, 15), i: R(v.i) });
      return {
        outputs: [{ label: "Decision", value: r.keepYears === 0 ? "Replace now" : `Keep ${r.keepYears} more year${r.keepYears > 1 ? "s" : ""}`, kind: "text", primary: true }, { label: "Challenger minimum EUAC", value: r.challenger.minEuac, kind: "money" }, { label: "Challenger economic life", value: r.challenger.esl, kind: "periods" }],
        table: { head: ["Defender year", "Market value", "Marginal cost", "vs challenger EUAC*"], rows: r.defender.rows.map((x) => [x.year, money(x.marketValue), money(x.marginalCost), x.marginalCost <= r.challenger.minEuac ? "Keep" : "Replace"]) },
        decision: r.decision,
        notes: ["The defender's current market value is an opportunity cost (the cash given up by keeping it); its original purchase price is a sunk cost and is ignored.", "This rule assumes the defender's marginal cost increases year by year."],
      };
    },
  },

  /* ---------------- I. Break-even & sensitivity ---------------- */
  {
    id: "breakeven-quantity", topic: "Break-even & sensitivity", title: "Break-even quantity",
    summary: "Volume at which revenue covers fixed plus variable cost.",
    fields: [f.money("F", "Fixed cost per period", 50000, 0), f.money("p", "Selling price per unit", 50, 0), f.money("v", "Variable cost per unit", 30, 0), { key: "q", label: "Expected volume (for chart)", unit: "units", default: 4000, min: 0 }],
    equations: ["Q^* = \\dfrac{F}{p - v}"], concept: "break-even", studio: "/risk",
    compute: (v) => {
      const r = breakEvenQuantity(v.F, v.p, v.v), top = Math.max(v.q, r.quantity * 2);
      const rows = Array.from({ length: 21 }, (_, k) => { const q = (top * k) / 20; return { q: Math.round(q), revenue: v.p * q, cost: v.F + v.v * q }; });
      return {
        outputs: [{ label: "Break-even quantity", value: r.quantity, kind: "number", primary: true }, { label: "Minimum whole units", value: r.wholeUnits, kind: "number" }, { label: "Contribution margin", value: r.contributionMargin, kind: "money" }, { label: "Profit at expected volume", value: (v.p - v.v) * v.q - v.F, kind: "money" }],
        chart: scheduleChart("Break-even chart", rows, "q", [{ key: "revenue", label: "Revenue" }, { key: "cost", label: "Total cost" }], "Units", "Amount"),
      };
    },
  },
  {
    id: "breakeven-price", topic: "Break-even & sensitivity", title: "Break-even selling price",
    summary: "Lowest unit price that covers all costs at a given volume.",
    fields: [f.money("F", "Fixed cost", 50000, 0), f.money("v", "Variable cost per unit", 30, 0), { key: "q", label: "Volume", unit: "units", default: 2000, min: 1 }],
    equations: ["p^* = v + F/Q"], concept: "break-even",
    compute: (v) => ({ outputs: [{ label: "Break-even price", value: breakEvenPrice(v.F, v.v, v.q), kind: "money", primary: true }] }),
  },
  {
    id: "breakeven-investment", topic: "Break-even & sensitivity", title: "Break-even savings, cost, rate and life",
    summary: "Values of annual savings, first cost, interest rate and life that make PW exactly zero.",
    fields: [f.money("P", "First cost", 50000, 0), f.money("A", "Annual net savings", 12000), f.money("S", "Salvage", 6000), f.i(8, "MARR"), f.n(6, "Life (years)")],
    equations: ["0 = -P + A(P/A,i,n) + S(P/F,i,n)"], concept: "break-even",
    compute: (v) => {
      const i = R(v.i), n = v.n;
      if (n < 1) throw new EcoError("Life must be at least 1 year.");
      const beA = (v.P - v.S * PF(i, n)) / PA(i, n);
      const beP = v.A * PA(i, n) + v.S * PF(i, n);
      const beI = breakEven((r) => pw(standardInvestment(v.P, v.A, v.S, n), r), -0.99, 10);
      const beN = breakEvenLife(v.P, v.A, 0, i);
      return {
        outputs: [{ label: "Break-even annual savings", value: beA, kind: "money", primary: true }, { label: "Break-even first cost", value: beP, kind: "money" }, { label: "Break-even interest rate", value: beI, kind: "pct", note: beI === null ? "No rate makes PW zero" : undefined }, { label: "Break-even life (no salvage)", value: beN, kind: "periods", note: beN === null ? "Not reached within 200 years" : undefined }],
        decision: `The project stays acceptable while savings ≥ ${money(beA)}, first cost ≤ ${money(beP)}${beI !== null ? ` and MARR ≤ ${pct(beI)}` : ""}.`,
      };
    },
  },

  /* ---------------- J. Risk ---------------- */
  {
    id: "expected-pw", topic: "Risk & uncertainty", title: "Expected present worth (scenarios)",
    summary: "Probability-weighted PW across pessimistic, most likely and optimistic annual savings.",
    fields: [f.money("P", "First cost", 50000, 0), f.money("Alo", "Pessimistic annual savings", 8000), { key: "plo", label: "P(pessimistic)", unit: "%", default: 25, min: 0, max: 100 }, f.money("Amid", "Most likely annual savings", 12000), { key: "pmid", label: "P(most likely)", unit: "%", default: 50, min: 0, max: 100 }, f.money("Ahi", "Optimistic annual savings", 15000), { key: "phi", label: "P(optimistic)", unit: "%", default: 25, min: 0, max: 100 }, f.i(8), f.n(6)],
    equations: ["E[PW] = \\sum_k p_k\\,PW_k", "\\sigma^2 = \\sum_k p_k (PW_k - E[PW])^2"], concept: "risk", studio: "/risk",
    compute: (v) => {
      const pa = PA(R(v.i), v.n), sc = [[v.Alo, v.plo, "Pessimistic"], [v.Amid, v.pmid, "Most likely"], [v.Ahi, v.phi, "Optimistic"]] as const;
      const out = sc.map(([A, p, name]) => ({ name, p: R(p), value: -v.P + A * pa }));
      const ev = expectedValue(out);
      return {
        outputs: [{ label: "Expected PW", value: ev.ev, kind: "money", primary: true }, { label: "Standard deviation", value: ev.sd, kind: "money" }, { label: "P(PW < 0)", value: out.filter((o) => o.value < 0).reduce((s, o) => s + o.p, 0), kind: "pct" }],
        table: { head: ["Scenario", "Probability", "PW"], rows: out.map((o) => [o.name, pct(o.p), money(o.value)]) },
        decision: ev.ev >= 0 ? "Expected PW is positive; check the downside before deciding if the organization is risk averse." : "Expected PW is negative.",
      };
    },
  },
  /* ---------------- K. Capital budgeting ---------------- */
  {
    id: "profitability-index", topic: "Capital budgeting", title: "Profitability index (PW per dollar invested)",
    summary: "Ranks independent projects under a budget: PW of future cash flows per dollar of first cost.",
    fields: [f.money("P", "First cost", 50000, 0), f.money("A", "Annual net cash flow", 12000), f.money("S", "Salvage", 6000), f.i(8), f.n(6)],
    equations: ["PI = \\dfrac{PW(\\text{future cash flows})}{P}"], concept: "capital-budgeting", studio: "/compare?tab=budget",
    compute: (v) => {
      if (v.P <= 0) throw new EcoError("First cost must be positive.");
      const fut = v.A * PA(R(v.i), v.n) + v.S * PF(R(v.i), v.n);
      return { outputs: [{ label: "Profitability index", value: fut / v.P, kind: "number", primary: true }, { label: "Net PW", value: fut - v.P, kind: "money" }], notes: ["Ranking by PI is a heuristic; the Capital budgeting tool in the Comparison studio finds the true best portfolio by enumeration."] };
    },
  },
];

export const calculatorById = (id: string) => CALCULATORS.find((c) => c.id === id);

export function runCalculator(c: Calculator, v: Record<string, number>): CalcResult {
  for (const fl of c.fields) {
    const x = v[fl.key];
    if (typeof x !== "number" || !Number.isFinite(x)) throw new EcoError(`${fl.label}: enter a number.`);
    if (fl.integer && !Number.isInteger(x)) throw new EcoError(`${fl.label}: enter a whole number.`);
    if (fl.min !== undefined && x < fl.min) throw new EcoError(`${fl.label}: must be at least ${fl.min}.`);
    if (fl.max !== undefined && x > fl.max) throw new EcoError(`${fl.label}: must be at most ${fl.max}.`);
  }
  const r = c.compute(v);
  for (const o of r.outputs) if (typeof o.value === "number" && !Number.isFinite(o.value)) throw new EcoError(`${o.label} is not finite for these inputs.`);
  return r;
}

