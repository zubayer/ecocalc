/**
 * Explanation engine: turns a cash flow series into a structured,
 * multi-method solution (factor method first) with automatic cross-checks.
 */
import { ksum } from "../engine/core";
import { PA, PF, FP, AP } from "../engine/factors";
import { irrAnalysis, pw, fw, simplePayback, discountedPayback } from "../engine/cashflow";
import { money, pct, tex, texMoney, fixed } from "../lib/format";

export interface Term { kind: "single" | "annuity"; amount: number; start: number; end: number; value: number; notation: string; latex: string; }

/** Decompose a series into P/F singles and P/A runs (deferred with P/F when needed). */
export function decompose(cf: number[], i: number): Term[] {
  const terms: Term[] = [];
  const N = cf.length - 1;
  const pct2 = tex(i * 100, 4) + "\\%";
  const single = (t: number, a: number): Term => ({
    kind: "single", amount: a, start: t, end: t, value: a * PF(i, t),
    notation: t === 0 ? money(a) : `${money(a)}(P/F, ${fixed(i * 100, 2)}%, ${t})`,
    latex: t === 0 ? texMoney(a) : `${texMoney(a)}\\,(P/F,\\,${pct2},\\,${t})`,
  });
  if (N >= 0 && cf[0] !== 0) terms.push(single(0, cf[0]));
  let t = 1;
  while (t <= N) {
    let end = t;
    while (end + 1 <= N && cf[end + 1] === cf[t]) end++;
    // Newnan pattern: uniform run that stops one short of N, where cf[N] = A + extra (e.g. salvage)
    if (end === N - 1 && end > t && cf[N] !== cf[t] && cf[t] !== 0) end = N;
    const a = cf[t];
    if (end > t && a !== 0) {
      const n = end - t + 1, defer = t - 1;
      const value = a * PA(i, n) * PF(i, defer);
      terms.push({
        kind: "annuity", amount: a, start: t, end, value,
        notation: `${money(a)}(P/A, ${fixed(i * 100, 2)}%, ${n})` + (defer ? `(P/F, ${fixed(i * 100, 2)}%, ${defer})` : ""),
        latex: `${texMoney(a)}\\,(P/A,\\,${pct2},\\,${n})` + (defer ? `(P/F,\\,${pct2},\\,${defer})` : ""),
      });
      if (end === N && cf[N] !== a) terms.push(single(N, cf[N] - a));
      t = end + 1;
    } else {
      if (a !== 0) terms.push(single(t, a));
      t++;
    }
  }
  return terms;
}

export interface Method { name: string; description: string; value: number; latex?: string; lines?: string[]; }
export interface Solution {
  question: string;
  asks: string;
  concept: string;
  given: { label: string; value: string }[];
  unknowns: string[];
  general: string;
  substitution: string;
  steps: string[];
  answer: string;
  answerValue: number;
  interpretation: string;
  decision: string;
  methods: Method[];
  maxDiscrepancy: number;
  consistent: boolean;
  irrNote: string;
  excel: string[];
  assumptions: string[];
}

export function solvePresentWorth(cf: number[], i: number, question = "Is this cash flow series economically justified at the stated MARR?"): Solution {
  const N = cf.length - 1;
  const terms = decompose(cf, i);
  const m1 = ksum(terms.map((t) => t.value));
  const vN = (x: number) => tex(x, 6);
  const m2 = ksum(cf.map((c, t) => c / Math.pow(1 + i, t)));
  const m3 = pw(cf, i);
  // Spreadsheet NPV() convention: first argument discounted one period, so add cf[0] separately.
  const m4 = cf[0] + ksum(cf.slice(1).map((c, k) => c * PF(i, k + 1)));
  const values = [m1, m2, m3, m4];
  const maxDiscrepancy = Math.max(...values) - Math.min(...values);
  const consistent = maxDiscrepancy <= 1e-6 * Math.max(1, Math.abs(m3));
  const irr = irrAnalysis(cf);
  const pb = simplePayback(cf), dpb = discountedPayback(cf, i);
  const accept = m3 >= 0;
  const general = "PW = \\sum_{t=0}^{n} F_t\\,(1+i)^{-t}" + (terms.length ? " = " + terms.map((t) => t.kind === "annuity" ? "A(P/A)" : t.start === 0 ? "F_0" : "F(P/F)").join(" + ").replace(/\+ -/g, "- ") : "");
  const substitution = "PW = " + (terms.map((t) => t.latex).join(" + ").replace(/\+ -/g, "- ") || "0");
  const steps = terms.map((t) => `${t.notation} = ${money(t.value)}${t.kind === "annuity" ? ` (factor ${fixed(PA(i, t.end - t.start + 1), 4)}${t.start > 1 ? ` × ${fixed(PF(i, t.start - 1), 4)}` : ""})` : t.start ? ` (factor ${fixed(PF(i, t.start), 4)})` : ""}`);
  steps.push(`Sum of terms: PW = ${money(m1)}`);
  if (N >= 1) steps.push(`Annual worth: AW = PW × (A/P, ${fixed(i * 100, 2)}%, ${N}) = ${money(m1)} × ${fixed(AP(i, N), 5)} = ${money(m1 * AP(i, N))}`);
  steps.push(`Future worth: FW = PW × (F/P, ${fixed(i * 100, 2)}%, ${N}) = ${money(fw(cf, i))}`);
  return {
    question,
    asks: "Find the present worth (PW) at the MARR and decide whether the investment earns at least the MARR.",
    concept: "Money has time value: an amount at period t is worth F(1 + i)^−t today. Summing every cash flow's present equivalent gives PW. PW ≥ 0 means the project returns at least the MARR.",
    given: [
      { label: "Interest rate (MARR) i", value: pct(i, 4) },
      { label: "Study period n", value: `${N} period${N === 1 ? "" : "s"}` },
      ...cf.map((c, t) => ({ label: `Cash flow at t = ${t}`, value: money(c) })),
    ],
    unknowns: ["Present worth PW", "Annual worth AW", "Future worth FW", "Rate of return (IRR)"],
    general,
    substitution,
    steps,
    answer: `PW = ${money(m3)}`,
    answerValue: m3,
    interpretation: accept
      ? `At ${pct(i)} the series is equivalent to ${money(m3)} received today, beyond recovering the investment and the MARR return.`
      : `At ${pct(i)} the series is equivalent to a net cost of ${money(-m3)} today: it does not recover the MARR return.`,
    decision: accept
      ? "Accept (PW ≥ 0): the investment is economically justified at the MARR, subject to the practical considerations listed."
      : "Reject (PW < 0): the investment does not earn the MARR. Check whether non-monetary factors justify it anyway.",
    methods: [
      { name: "Method 1 — Factor method", description: "Group the series into standard factors and look each one up.", value: m1, latex: substitution, lines: terms.map((t) => `${t.notation} = ${money(t.value)}`) },
      { name: "Method 2 — Direct equation", description: "Expanded formula with (1 + i)^t written out.", value: m2,
        latex: "PW = " + cf.map((c, t) => (t === 0 ? vN(c) : `\\dfrac{${vN(c)}}{(1+${tex(i, 6)})^{${t}}}`)).slice(0, 8).join(" + ").replace(/\+ -/g, "- ") + (cf.length > 8 ? " + \\cdots" : "") },
      { name: "Method 3 — Period-by-period discounting", description: "Multiply each period's cash flow by (P/F, i, t) and sum (see table).", value: m3 },
      { name: "Method 4 — Spreadsheet", description: "Excel/Sheets: NPV() discounts its first argument one period, so add period 0 separately.", value: m4,
        lines: ["B1 = rate, A2:A" + (N + 2) + " = cash flows t = 0…" + N, `=A2+NPV(B1,A3:A${N + 2})`, `=IRR(A2:A${N + 2})`] },
    ],
    maxDiscrepancy,
    consistent,
    irrNote: irr.message + (pb === null ? " Simple payback is not reached." : ` Simple payback ≈ ${fixed(pb, 2)} periods; discounted payback ${dpb === null ? "not reached" : "≈ " + fixed(dpb, 2) + " periods"}.`),
    excel: [`=A2+NPV(B1,A3:A${N + 2})`, `=PMT(B1,${N},-(A2+NPV(B1,A3:A${N + 2})))*-1`, `=IRR(A2:A${N + 2})`],
    assumptions: [
      "End-of-period convention: each cash flow occurs at the end of its period.",
      "The interest rate is constant and is the effective rate per period.",
      "Cash flow estimates are treated as certain (see the Risk lab for uncertainty).",
      "Intangible, strategic and safety factors are not in the numbers and need separate judgement.",
    ],
  };
}

export const fwFromPw = (p: number, i: number, n: number) => p * FP(i, n);
