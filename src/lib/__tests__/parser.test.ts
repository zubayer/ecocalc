import { describe, expect, it } from "vitest";
import { interpret, buildSeries } from "../parser";
import { parseNumber, parseSeries, money } from "../format";
import { checkAnswer, makeProblem, GENERATORS } from "../../content/practice";
import { CASES, caseSeries } from "../../content/cases";
import { pw } from "../../engine/cashflow";

describe("problem interpreter", () => {
  it("extracts the sample machine problem", () => {
    const x = interpret("A manufacturing company purchases a machine for $50,000. It generates annual savings of $12,000 for six years and has a salvage value of $6,000. Determine whether the investment is economically justified at a MARR of 8%.");
    expect(x.firstCost).toBe(50000);
    expect(x.annual).toBe(12000);
    expect(x.salvage).toBe(6000);
    expect(x.rate).toBeCloseTo(0.08, 12);
    expect(x.n).toBe(6);
    expect(x.goal).toBe("decision-pw");
    expect(x.missing).toEqual([]);
    const cf = buildSeries({ firstCost: 50000, annual: 12000, annualCost: 0, gradient: 0, salvage: 6000, n: 6 });
    expect(pw(cf, 0.08)).toBeCloseTo(9255.57, 1);
  });
  it("handles costs, gradients, IRR questions and compounding", () => {
    const x = interpret("An automation project costs $120,000 and reduces labor by $30,000 per year. Annual maintenance costs $4,000 per year, increasing by $500 each year. Life is 8 years. What is the rate of return?");
    expect(x.firstCost).toBe(120000);
    expect(x.annual).toBe(30000);
    expect(x.annualCost).toBe(4000);
    expect(x.gradient).toBe(500);
    expect(x.goal).toBe("irr");
    expect(x.missing).not.toContain("Interest rate or MARR");
    const y = interpret("Find the present worth of $8,000 per year for 10 years at 12% compounded monthly.");
    expect(y.compounding).toBe(12);
    const z = interpret("How much must be deposited today at 6% compounded quarterly to have $25,000 in 10 years?");
    expect(z.goal).toBe("present-of-future");
    expect(z.single).toBe(25000);
    expect(z.n).toBe(10);
    expect(z.compounding).toBe(4);
  });
  it("never invents missing information", () => {
    const x = interpret("A machine costs $10,000 and saves $3,000 per year. Is it worthwhile?");
    expect(x.n).toBeUndefined();
    expect(x.rate).toBeUndefined();
    expect(x.missing).toContain("Interest rate or MARR");
    expect(x.missing).toContain("Number of periods (life)");
  });
});

describe("format helpers", () => {
  it("parses user numbers strictly", () => {
    expect(parseNumber("$1,200.50")).toBe(1200.5);
    expect(parseNumber("−300")).toBe(-300);
    expect(parseNumber("8%")).toBe(8);
    expect(parseNumber("8abc")).toBeNaN();
    expect(parseNumber("")).toBeNaN();
    expect(parseSeries("-100\n50, 60").values).toEqual([-100, 50, 60]);
    expect(parseSeries("-100\nx").bad).toBe("x");
    expect(money(-1234.5)).toBe("−$1,234.50");
    expect(money(NaN)).toBe("—");
  });
});

describe("practice and cases", () => {
  it("every generator accepts its own answer and diagnoses listed mistakes", () => {
    for (const g of GENERATORS) for (const seed of [1, 2, 3, 42, 99]) {
      const p = makeProblem(g.key, seed);
      expect(Number.isFinite(p.answer)).toBe(true);
      expect(checkAnswer(p, p.answer).correct).toBe(true);
      for (const m of p.mistakes) if (Math.abs(m.value - p.answer) > Math.abs(p.answer) * 0.01 + 1) expect(checkAnswer(p, m.value).correct).toBe(false);
    }
  });
  it("case studies build finite series", () => {
    for (const c of CASES) {
      const cf = caseSeries(c);
      expect(cf.length).toBe(c.n + 1);
      expect(Number.isFinite(pw(cf, c.marr))).toBe(true);
    }
  });
});
