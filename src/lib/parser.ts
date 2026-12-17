/**
 * Rule-based interpreter for word problems. It extracts only what the text
 * states, records the snippet each value came from, and lists anything missing
 * or ambiguous. It never invents values; the user confirms before solving.
 */
export type Goal = "decision-pw" | "irr" | "aw" | "fw" | "payback" | "present-of-future" | "future-of-present" | "unknown";

export interface Extracted {
  goal: Goal;
  goalReason: string;
  firstCost?: number;
  annual?: number;      // positive = benefit, negative = cost
  annualCost?: number;  // separate O&M cost (positive number)
  gradient?: number;
  salvage?: number;
  single?: number;      // lone amount for single-payment problems
  rate?: number;        // decimal
  compounding?: number; // per year
  n?: number;
  evidence: Record<string, string>;
  missing: string[];
  ambiguous: string[];
  concepts: string[];
  formulas: string[];
}

const WORDNUM: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, "twenty-five": 25, thirty: 30, forty: 40, fifty: 50 };

function parseMoney(s: string): number {
  const m = s.replace(/[$,\s]/g, "").match(/^(-?\d+(?:\.\d+)?)(k|m|million|thousand)?$/i);
  if (!m) return NaN;
  const mult = !m[2] ? 1 : /^k|thousand/i.test(m[2]) ? 1e3 : 1e6;
  return Number(m[1]) * mult;
}

export function interpret(text: string): Extracted {
  const t = text.replace(/\s+/g, " ").trim();
  const low = t.toLowerCase();
  const ev: Record<string, string> = {};
  const out: Extracted = { goal: "unknown", goalReason: "", evidence: ev, missing: [], ambiguous: [], concepts: [], formulas: [] };

  // Money amounts with surrounding context.
  const moneyRe = /\$\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:k|m|million|thousand)\b)?|\b\d[\d,]*(?:\.\d+)?\s?(?:dollars|usd)\b/gi;
  const amounts: { value: number; before: string; after: string; snippet: string; idx: number }[] = [];
  for (const m of t.matchAll(moneyRe)) {
    const raw = m[0].replace(/dollars|usd/i, "").trim();
    const value = parseMoney(raw);
    if (!Number.isFinite(value)) continue;
    const idx = m.index ?? 0;
    // Context is limited to the amount's own sentence (a '.' followed by a space or the end).
    const end = idx + m[0].length;
    const sStart = Math.max(0, ...[". ", "? ", "! ", "; "].map((d) => t.lastIndexOf(d, idx) + 2).filter((x) => x > 1));
    const nextStop = [". ", "? ", "! ", "; "].map((d) => t.indexOf(d, end)).filter((x) => x >= 0);
    const sEnd = nextStop.length ? Math.min(...nextStop) : t.length;
    let before = low.slice(Math.max(sStart, idx - 70), idx);
    let after = low.slice(end, Math.min(sEnd, end + 60));
    // Don't let a neighbouring amount's words ("… $30,000 per year") describe this one.
    const prev = [...before.matchAll(/\$\s?\d[\d,]*(?:\.\d+)?/g)].pop();
    if (prev) before = before.slice((prev.index ?? 0) + prev[0].length);
    const nextAmt = after.search(/\$\s?\d|\band\b/);
    if (nextAmt >= 0) after = after.slice(0, nextAmt);
    const s0 = sStart, s1 = sEnd < t.length ? sEnd : -1;
    amounts.push({ value, before, after, snippet: t.slice(s0, s1 < 0 ? undefined : s1 + 1).trim(), idx });
  }

  const annualRe = /(per year|a year|each year|annually|every year|per annum|\/yr|\/year|yearly|annual)/;
  for (const a of amounts) {
    const ctx = a.before.slice(-45) + " # " + a.after.slice(0, 40);
    const near = a.before.slice(-45);
    const isAnnual = annualRe.test(ctx);
    if (/salvage|resale|scrap|market value|sold for|sell .* for|residual|trade-in/.test(near) || /salvage|resale|scrap value|residual/.test(a.after.slice(0, 25))) {
      out.salvage = a.value; ev.salvage = a.snippet;
    } else if (/(increas|grow|rise|rising)\w* by/.test(near) || /gradient/.test(ctx)) {
      out.gradient = a.value; ev.gradient = a.snippet;
    } else if (isAnnual && /(cost|maintenance|operating|o&m|expense|upkeep)/.test(ctx) && !/(sav|reduc|revenue|benefit|income)/.test(ctx)) {
      out.annualCost = (out.annualCost ?? 0) + a.value; ev.annualCost = a.snippet;
    } else if (isAnnual) {
      if (out.annual !== undefined) out.ambiguous.push(`Two annual amounts found (${out.annual} and ${a.value}); confirm which is the net annual amount.`);
      out.annual = a.value; ev.annual = a.snippet;
    } else if (/(purchas|cost|price|invest|buy|install|first cost|initial|spend|pays?|acquir|loan|borrow)/.test(near.slice(-35)) && out.firstCost === undefined) {
      out.firstCost = a.value; ev.firstCost = a.snippet;
    } else if (out.single === undefined) {
      out.single = a.value; ev.single = a.snippet;
    } else {
      out.ambiguous.push(`Unclassified amount $${a.value.toLocaleString()} in: “${a.snippet}”`);
    }
  }

  // Interest rate.
  const rateM = low.match(/(marr|interest|rate|discount|return|compounded|at)[^.%]{0,30}?(\d+(?:\.\d+)?)\s?%/) || low.match(/(\d+(?:\.\d+)?)\s?%/);
  if (rateM) {
    const v = Number(rateM[2] ?? rateM[1]);
    out.rate = v / 100; ev.rate = rateM[0];
    const allPct = [...low.matchAll(/(\d+(?:\.\d+)?)\s?%/g)];
    if (allPct.length > 1) out.ambiguous.push(`Several percentages appear (${allPct.map((x) => x[1] + "%").join(", ")}); confirm the interest rate.`);
  }
  const comp = low.match(/compounded (monthly|quarterly|semi-?annually|daily|weekly|continuously|annually)/);
  if (comp) { out.compounding = { monthly: 12, quarterly: 4, semiannually: 2, "semi-annually": 2, daily: 365, weekly: 52, continuously: Infinity, annually: 1 }[comp[1]]; ev.compounding = comp[0]; }

  // Number of periods.
  const nM = low.match(/(\d+|[a-z-]+)[\s-]*(?:years?|yrs?)\b/g);
  if (nM) {
    const vals = nM.map((s) => { const w = s.match(/(\d+|[a-z-]+)/)![1]; return /^\d+$/.test(w) ? Number(w) : WORDNUM[w]; }).filter((x) => Number.isFinite(x)) as number[];
    if (vals.length) {
      out.n = Math.max(...vals); ev.n = nM.join("; ");
      if (new Set(vals).size > 1) out.ambiguous.push(`Several durations appear (${[...new Set(vals)].join(", ")} years); the longest was used as n.`);
    }
  }

  // What is asked?
  const goals: [Goal, RegExp, string][] = [
    ["irr", /rate of return|\birr\b|what (?:interest )?rate/, "asks for a rate of return"],
    ["payback", /payback/, "asks for a payback period"],
    ["aw", /annual worth|equivalent (?:uniform )?annual|\beuac\b|\baw\b|annual equivalent/, "asks for an annual equivalent"],
    ["fw", /future worth|how much will .* (?:have|accumulate|be worth)|accumulate/, "asks for a future value"],
    ["decision-pw", /justif|worthwhile|should|accept|attractive|economic(?:ally)? (?:feasible|viable|sound)|present worth|\bnpv\b|\bnpw\b|\bpw\b/, "asks whether the investment is justified (present worth test)"],
  ];
  for (const [g, re, why] of goals) if (re.test(low)) { out.goal = g; out.goalReason = `The question ${why}.`; break; }
  if (out.goal === "unknown" && out.single !== undefined && out.annual === undefined) {
    if (/how much .* (?:today|now|invest|deposit)/.test(low)) { out.goal = "present-of-future"; out.goalReason = "The question asks for an amount today that grows to a future sum."; }
    else if (/how much .* (?:in|after) \w+ years/.test(low)) { out.goal = "future-of-present"; out.goalReason = "The question asks what a present amount grows to."; }
  }

  // Concepts and formulas.
  if (out.annual !== undefined || out.annualCost !== undefined) { out.concepts.push("Uniform series"); out.formulas.push("(P/A, i, n)"); }
  if (out.salvage !== undefined) { out.concepts.push("Salvage value (single future amount)"); out.formulas.push("(P/F, i, n)"); }
  if (out.gradient !== undefined) { out.concepts.push("Arithmetic gradient"); out.formulas.push("(P/G, i, n)"); }
  if (out.compounding && out.compounding !== 1) { out.concepts.push("Nominal vs effective interest"); out.formulas.push("i_a = (1 + r/m)^m − 1"); }
  if (out.goal === "irr") { out.concepts.push("Internal rate of return"); }
  if (out.goal === "decision-pw" || out.goal === "aw") out.concepts.push("Present worth / annual worth decision rule");

  // Missing information.
  if (out.rate === undefined && out.goal !== "irr" && out.goal !== "payback") out.missing.push("Interest rate or MARR");
  if (out.n === undefined) out.missing.push("Number of periods (life)");
  if (["decision-pw", "irr", "aw", "fw", "payback"].includes(out.goal)) {
    if (out.firstCost === undefined) out.missing.push("First cost");
    if (out.annual === undefined && out.annualCost === undefined) out.missing.push("Annual savings, revenue or cost");
  }
  if (out.goal === "unknown") out.ambiguous.push("Could not tell what the question asks. Choose the unknown below.");
  return out;
}

/** Build a cash flow series from confirmed values (end-of-year convention). */
export function buildSeries(v: { firstCost: number; annual: number; annualCost: number; gradient: number; salvage: number; n: number }): number[] {
  return Array.from({ length: v.n + 1 }, (_, t) =>
    t === 0 ? -v.firstCost : v.annual - v.annualCost + (t - 1) * v.gradient + (t === v.n ? v.salvage : 0));
}
