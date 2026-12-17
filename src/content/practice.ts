/** Original practice problems with randomized inputs and mistake diagnosis. */
import { AP, FP, PA, PF, PG } from "../engine/factors";
import { effectiveFromNominal } from "../engine/interest";
import { realRate } from "../engine/inflation";
import { rng } from "../engine/analysis";
import { money, pct } from "../lib/format";

export type Level = "beginner" | "intermediate" | "advanced";
export interface Problem {
  id: string; topic: string; level: Level; prompt: string; answer: number; unit: "$" | "%" | "units";
  hints: string[]; solution: string[]; mistakes: { value: number; why: string }[]; formula: string;
}
export interface Mcq { id: string; topic: string; prompt: string; options: string[]; correct: number; why: string; }

type Gen = (u: () => number) => Omit<Problem, "id">;
const pick = (u: () => number, lo: number, hi: number, step = 1) => lo + Math.floor(u() * ((hi - lo) / step + 1)) * step;

export const GENERATORS: { key: string; title: string; level: Level; gen: Gen }[] = [
  { key: "pf", title: "Present worth of a future amount", level: "beginner", gen: (u) => {
    const F = pick(u, 5, 50) * 1000, i = pick(u, 4, 15) / 100, n = pick(u, 3, 15), ans = F * PF(i, n);
    return { topic: "Time value of money", level: "beginner", unit: "$", answer: ans, formula: "P = F(P/F, i, n)",
      prompt: `How much must be invested today at ${pct(i, 0)} per year to have ${money(F, 0)} in ${n} years?`,
      hints: ["Draw the diagram: one arrow at t = n.", "Use the single-payment present worth factor (P/F, i, n)."],
      solution: [`P = ${money(F, 0)} (P/F, ${pct(i, 0)}, ${n})`, `(P/F) = 1/(1 + ${i})^${n} = ${PF(i, n).toFixed(4)}`, `P = ${money(ans)}`],
      mistakes: [{ value: F * FP(i, n), why: "You compounded forward (F/P) instead of discounting back (P/F)." }, { value: F / (1 + i * n), why: "You used simple interest. Engineering economics uses compound interest." }, { value: F * PF(i, n - 1), why: "Off by one period: the amount is at the end of year n, so use n, not n − 1." }] };
  } },
  { key: "pa", title: "Present worth of a uniform series", level: "beginner", gen: (u) => {
    const A = pick(u, 2, 20) * 500, i = pick(u, 4, 14) / 100, n = pick(u, 4, 20), ans = A * PA(i, n);
    return { topic: "Time value of money", level: "beginner", unit: "$", answer: ans, formula: "P = A(P/A, i, n)",
      prompt: `A machine saves ${money(A, 0)} at the end of each year for ${n} years. At ${pct(i, 0)}, what are the savings worth today?`,
      hints: ["The first saving is at the end of year 1.", "Use (P/A, i, n)."],
      solution: [`P = ${money(A, 0)} (P/A, ${pct(i, 0)}, ${n}) = ${money(A, 0)} × ${PA(i, n).toFixed(4)} = ${money(ans)}`],
      mistakes: [{ value: A * n, why: "You added the savings without discounting." }, { value: A * PA(i, n - 1), why: "You used n − 1 periods; there are n payments." }, { value: A * n * PF(i, n), why: "You discounted the total as if it were all received in year n." }, { value: A * PA(i, n) * (1 + i), why: "You treated the payments as beginning-of-year (annuity due)." }] };
  } },
  { key: "ap", title: "Loan payment (capital recovery)", level: "beginner", gen: (u) => {
    const P = pick(u, 10, 80) * 1000, i = pick(u, 5, 12) / 100, n = pick(u, 3, 10), ans = P * AP(i, n);
    return { topic: "Interest & loans", level: "beginner", unit: "$", answer: ans, formula: "A = P(A/P, i, n)",
      prompt: `A ${money(P, 0)} equipment loan at ${pct(i, 0)} per year is repaid in ${n} equal end-of-year payments. What is each payment?`,
      hints: ["Capital recovery factor (A/P, i, n).", "A/P = i(1+i)^n / ((1+i)^n − 1)."],
      solution: [`A = ${money(P, 0)} (A/P, ${pct(i, 0)}, ${n}) = ${money(P, 0)} × ${AP(i, n).toFixed(5)} = ${money(ans)}`],
      mistakes: [{ value: P / n, why: "You split the principal evenly and ignored interest." }, { value: P / n + P * i, why: "You added full-principal interest every year (simple interest on the original balance)." }, { value: P * (AP(i, n) - i), why: "You used the sinking fund factor (A/F) instead of capital recovery (A/P)." }] };
  } },
  { key: "eff", title: "Effective annual rate", level: "beginner", gen: (u) => {
    const r = pick(u, 6, 18) / 100, m = [2, 4, 12][Math.floor(u() * 3)], ans = effectiveFromNominal(r, m);
    return { topic: "Interest & compounding", level: "beginner", unit: "%", answer: ans * 100, formula: "i_a = (1 + r/m)^m − 1",
      prompt: `A lender quotes ${pct(r, 0)} compounded ${m === 12 ? "monthly" : m === 4 ? "quarterly" : "semiannually"}. What is the effective annual rate (in %)?`,
      hints: ["Rate per compounding period = r/m.", "Compound it m times."],
      solution: [`i_a = (1 + ${r}/${m})^${m} − 1 = ${pct(ans, 4)}`],
      mistakes: [{ value: r * 100, why: "That is the nominal rate; compounding within the year raises the effective rate." }, { value: (r / m) * 100, why: "That is the rate per compounding period, not per year." }] };
  } },
  { key: "pw-invest", title: "PW of an investment with salvage", level: "intermediate", gen: (u) => {
    const P = pick(u, 20, 120) * 1000, A = Math.round(P * (0.15 + u() * 0.15) / 500) * 500, S = Math.round(P * (0.05 + u() * 0.15) / 500) * 500, i = pick(u, 6, 15) / 100, n = pick(u, 4, 10);
    const ans = -P + A * PA(i, n) + S * PF(i, n);
    return { topic: "Economic evaluation", level: "intermediate", unit: "$", answer: ans, formula: "PW = −P + A(P/A, i, n) + S(P/F, i, n)",
      prompt: `Equipment costs ${money(P, 0)}, saves ${money(A, 0)} per year for ${n} years, and has a ${money(S, 0)} salvage value. Find the PW at a MARR of ${pct(i, 0)}.`,
      hints: ["Three cash flow groups: first cost, uniform savings, salvage.", "Salvage is a single amount at year n: use (P/F)."],
      solution: [`PW = −${money(P, 0)} + ${money(A, 0)}(${PA(i, n).toFixed(4)}) + ${money(S, 0)}(${PF(i, n).toFixed(4)})`, `PW = ${money(ans)} → ${ans >= 0 ? "accept" : "reject"}`],
      mistakes: [{ value: -P + A * PA(i, n), why: "You left out the salvage value." }, { value: -P + A * PA(i, n) + S, why: "You added salvage without discounting it from year n." }, { value: -P + A * n + S, why: "You summed undiscounted cash flows." }] };
  } },
  { key: "gradient", title: "Arithmetic gradient", level: "intermediate", gen: (u) => {
    const A1 = pick(u, 2, 10) * 1000, G = pick(u, 2, 10) * 100, i = pick(u, 5, 12) / 100, n = pick(u, 4, 10);
    const ans = A1 * PA(i, n) + G * PG(i, n);
    return { topic: "Time value of money", level: "intermediate", unit: "$", answer: ans, formula: "P = A₁(P/A) + G(P/G)",
      prompt: `Maintenance costs ${money(A1, 0)} in year 1 and rise by ${money(G, 0)} each year for ${n} years. Find their present worth at ${pct(i, 0)} (enter a positive amount).`,
      hints: ["Split into a base series A₁ and a gradient starting at 0 in year 1.", "Use (P/A) for the base and (P/G) for the gradient."],
      solution: [`P = ${money(A1, 0)}(${PA(i, n).toFixed(4)}) + ${money(G, 0)}(${PG(i, n).toFixed(4)}) = ${money(ans)}`],
      mistakes: [{ value: G * PG(i, n), why: "You forgot the base series A₁." }, { value: A1 * PA(i, n) + G * PG(i, n + 1), why: "Your gradient starts one period too early (P/G assumes 0 in period 1)." }, { value: A1 * PA(i, n), why: "You ignored the gradient." }] };
  } },
  { key: "sl", title: "Straight-line book value", level: "beginner", gen: (u) => {
    const B = pick(u, 20, 100) * 1000, S = pick(u, 0, 10) * 1000, N = pick(u, 4, 10), k = pick(u, 1, N - 1), ans = B - (k * (B - S)) / N;
    return { topic: "Depreciation", level: "beginner", unit: "$", answer: ans, formula: "BV_k = B − k(B − S)/N",
      prompt: `An asset costs ${money(B, 0)}, has a ${N}-year life and ${money(S, 0)} salvage. Using straight-line depreciation, what is its book value after ${k} years?`,
      hints: ["Annual depreciation = (B − S)/N.", "Book value = cost − accumulated depreciation."],
      solution: [`D = (${B} − ${S})/${N} = ${money((B - S) / N)}`, `BV_${k} = ${money(B, 0)} − ${k}(${money((B - S) / N)}) = ${money(ans)}`],
      mistakes: [{ value: B - (k * B) / N, why: "You ignored salvage when computing depreciation." }, { value: (k * (B - S)) / N, why: "That is accumulated depreciation, not book value." }] };
  } },
  { key: "be", title: "Break-even quantity", level: "beginner", gen: (u) => {
    const F = pick(u, 20, 100) * 1000, v = pick(u, 10, 40), p = v + pick(u, 5, 30), ans = F / (p - v);
    return { topic: "Break-even", level: "beginner", unit: "units", answer: ans, formula: "Q* = F/(p − v)",
      prompt: `Fixed costs are ${money(F, 0)} per year, price is ${money(p, 0)} per unit and variable cost is ${money(v, 0)} per unit. What is the break-even quantity (exact, may be fractional)?`,
      hints: ["Each unit contributes p − v toward fixed cost."], solution: [`Q* = ${F}/(${p} − ${v}) = ${ans.toFixed(2)} units`],
      mistakes: [{ value: F / p, why: "You divided by price; divide by contribution margin (p − v)." }, { value: F / v, why: "You divided by variable cost; use p − v." }] };
  } },
  { key: "real", title: "Real interest rate", level: "intermediate", gen: (u) => {
    const i = pick(u, 8, 16) / 100, f = pick(u, 2, 7) / 100, ans = realRate(i, f);
    return { topic: "Inflation", level: "intermediate", unit: "%", answer: ans * 100, formula: "i′ = (1 + i)/(1 + f) − 1",
      prompt: `The market rate is ${pct(i, 0)} and general inflation is ${pct(f, 0)}. What is the real interest rate (in %, 2 decimals)?`,
      hints: ["The rates combine multiplicatively, not additively."], solution: [`i′ = ${1 + i}/${1 + f} − 1 = ${pct(ans, 4)}`],
      mistakes: [{ value: (i - f) * 100, why: "i − f is only an approximation; use (1 + i)/(1 + f) − 1." }, { value: ((1 + i) * (1 + f) - 1) * 100, why: "You combined the rates (market from real), the reverse direction." }] };
  } },
  { key: "atcf", title: "After-tax cash flow with depreciation", level: "advanced", gen: (u) => {
    const B = pick(u, 40, 200) * 1000, N = pick(u, 4, 8), btcf = Math.round(B * (0.25 + u() * 0.15) / 100) * 100, t = pick(u, 21, 35) / 100;
    const D = B / N, ans = btcf - t * (btcf - D);
    return { topic: "Depreciation & tax", level: "advanced", unit: "$", answer: ans, formula: "ATCF = BTCF − t(BTCF − D)",
      prompt: `An asset costing ${money(B, 0)} is depreciated straight line to zero over ${N} years. It produces a before-tax cash flow of ${money(btcf, 0)} per year. With a ${pct(t, 0)} tax rate, what is the annual after-tax cash flow?`,
      hints: ["Depreciation is not cash, but it lowers taxable income.", "Taxable income = BTCF − D; tax = t × TI."],
      solution: [`D = ${money(B, 0)}/${N} = ${money(D)}`, `TI = ${money(btcf, 0)} − ${money(D)} = ${money(btcf - D)}`, `Tax = ${t} × ${money(btcf - D)} = ${money(t * (btcf - D))}`, `ATCF = ${money(btcf, 0)} − ${money(t * (btcf - D))} = ${money(ans)}`],
      mistakes: [{ value: btcf * (1 - t), why: "You taxed the whole BTCF and ignored the depreciation deduction." }, { value: btcf - D - t * (btcf - D), why: "You subtracted depreciation as a cash outflow. It only reduces tax." }, { value: btcf - t * D, why: "You applied the tax rate to depreciation instead of to taxable income." }] };
  } },
  { key: "euac", title: "EUAC with salvage", level: "intermediate", gen: (u) => {
    const P = pick(u, 20, 90) * 1000, S = pick(u, 2, 10) * 1000, C = pick(u, 2, 9) * 500, i = pick(u, 6, 15) / 100, n = pick(u, 4, 12);
    const ans = (P - S) * AP(i, n) + S * i + C;
    return { topic: "Annual worth", level: "intermediate", unit: "$", answer: ans, formula: "EUAC = (P − S)(A/P) + S·i + C",
      prompt: `A compressor costs ${money(P, 0)}, lasts ${n} years, has a ${money(S, 0)} salvage value and costs ${money(C, 0)} a year to run. At ${pct(i, 0)}, what is its equivalent uniform annual cost?`,
      hints: ["Capital recovery = (P − S)(A/P, i, n) + S·i.", "Add the uniform operating cost directly."],
      solution: [`CR = (${money(P, 0)} − ${money(S, 0)})(${AP(i, n).toFixed(5)}) + ${money(S, 0)}(${i}) = ${money((P - S) * AP(i, n) + S * i)}`, `EUAC = CR + ${money(C, 0)} = ${money(ans)}`],
      mistakes: [{ value: P * AP(i, n) + C, why: "You ignored the salvage value." }, { value: (P - S) * AP(i, n) + C, why: "You left out the S·i term (interest on money tied up in salvage)." }, { value: (P - S) / n + C, why: "You ignored interest (straight-line spreading of cost)." }] };
  } },
];

export function makeProblem(key: string, seed: number): Problem {
  const g = GENERATORS.find((x) => x.key === key)!;
  return { id: `${key}-${seed}`, ...g.gen(rng(seed)) };
}

export type Verdict = { correct: boolean; message: string };
export function checkAnswer(p: Problem, value: number): Verdict {
  const tol = (x: number) => Math.max(Math.abs(x) * 0.005, p.unit === "%" ? 0.02 : 0.5);
  if (!Number.isFinite(value)) return { correct: false, message: "Enter a number." };
  if (Math.abs(value - p.answer) <= tol(p.answer)) return { correct: true, message: "Correct (within 0.5%, allowing for factor-table rounding)." };
  if (Math.abs(-value - p.answer) <= tol(p.answer)) return { correct: false, message: "Right magnitude, wrong sign. Check whether the question asks for a cost (outflow) or a worth." };
  const m = p.mistakes.find((x) => Math.abs(value - x.value) <= tol(x.value));
  if (m) return { correct: false, message: "Likely mistake: " + m.why };
  return { correct: false, message: "Not quite. Try a hint, or redraw the cash flow diagram and check the timing of each amount." };
}

export const MCQS: Mcq[] = [
  { id: "m1", topic: "Comparison", prompt: "Two mutually exclusive projects: A has IRR 25%, B has IRR 18%; MARR is 10%. Which should you choose?", options: ["A, because its IRR is higher", "B, because it is larger", "Cannot tell without incremental analysis (or PW at MARR)", "Both"], correct: 2, why: "Stand-alone IRRs don't rank mutually exclusive projects. Check ΔIRR of the larger investment or compare PW at MARR." },
  { id: "m2", topic: "Depreciation", prompt: "In a before-tax analysis, depreciation should be…", options: ["Subtracted as an annual cash outflow", "Ignored, because it is not a cash flow", "Added to salvage", "Discounted at the MARR"], correct: 1, why: "Depreciation is an accounting allocation; it affects cash only through taxes." },
  { id: "m3", topic: "Replacement", prompt: "The defender was bought for $50,000 three years ago and could be sold today for $12,000. Which value is relevant?", options: ["$50,000", "$12,000", "Its book value", "$38,000"], correct: 1, why: "Original cost is sunk; current market value is the opportunity cost of keeping it." },
  { id: "m4", topic: "Factors", prompt: "In (P/G, i, n), the first non-zero gradient cash flow occurs at…", options: ["t = 0", "t = 1", "t = 2", "t = n"], correct: 2, why: "The gradient series is 0 at t = 1, G at t = 2, …, (n − 1)G at t = n." },
  { id: "m5", topic: "Interest", prompt: "12% compounded monthly with annual payments. Which rate goes into (P/A, i, n) with n in years?", options: ["12%", "1%", "12.68%", "6%"], correct: 2, why: "Factors need the effective rate per payment period: (1.01)^12 − 1 = 12.68%." },
  { id: "m6", topic: "Inflation", prompt: "Cash flows estimated in actual (then-current) dollars should be discounted at…", options: ["The real rate", "The market (combined) rate", "The inflation rate", "Zero"], correct: 1, why: "Actual dollars pair with the market rate; real dollars with the real rate." },
  { id: "m7", topic: "IRR", prompt: "A series −100, +230, −132 has how many sign changes, and what does that imply?", options: ["One; a unique IRR", "Two; up to two IRRs", "Three; no IRR", "Zero"], correct: 1, why: "Two sign changes → up to two positive roots (here 10% and 20%). Use PW at MARR." },
  { id: "m8", topic: "Benefit-cost", prompt: "Among mutually exclusive public projects you should choose…", options: ["The highest B/C", "The largest project with B/C ≥ 1", "By incremental B/C", "The cheapest"], correct: 2, why: "Use incremental B/C in order of increasing cost, like incremental IRR." },
];
