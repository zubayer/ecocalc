import type { Solution } from "../registry/solution";
import { discountTable } from "../engine/cashflow";
import { money, fixed, num } from "../lib/format";
import { useSettings } from "../lib/settings";
import { Card, DataTable, TeX, cx } from "./ui";

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[28px_1fr] gap-2 border-t border-line py-2.5 first:border-t-0">
      <div className="num mt-0.5 flex h-6 w-6 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{n}</div>
      <div><div className="text-[13px] font-semibold">{title}</div><div className="mt-0.5 text-sm">{children}</div></div>
    </div>
  );
}

export function SolutionView({ sol, cf, i }: { sol: Solution; cf: number[]; i: number }) {
  const { s } = useSettings();
  const mode = s.mode;
  const decisionBox = (
    <div className={cx("rounded-md border px-3 py-2 text-sm font-medium", sol.answerValue >= 0 ? "border-pos/40 bg-pos/10 text-pos" : "border-neg/40 bg-neg/10 text-neg")}>{sol.decision}</div>
  );
  const crossCheck = (
    <div className={cx("rounded-md px-3 py-2 text-xs", sol.consistent ? "bg-surface-2 text-soft" : "bg-neg/10 text-neg")}>
      Cross-check: all four methods agree to within {money(sol.maxDiscrepancy, 6)}{sol.consistent ? " ✓" : " — discrepancy detected; please report this."}
      {" "}Results use full precision internally; factors shown are rounded for display (tables give slightly different totals).
    </div>
  );

  if (mode === "quick") {
    return <Card title="Solution (quick)"><p className="num mb-2 text-lg font-semibold">{sol.answer}</p>{decisionBox}<p className="mt-2 text-xs text-soft">{sol.irrNote}</p></Card>;
  }

  if (mode === "exam") {
    return (
      <Card title="Exam-style solution" actions={<button className="text-xs underline" onClick={() => window.print()}>Print</button>}>
        <div className="exam rounded-md bg-[#fffef6] p-4 text-[17px] leading-relaxed text-[#1a2a6c] dark:bg-[#1b2333] dark:text-[#cfe0ff]">
          <p><b>Given:</b> {sol.given.slice(0, 2).map((g) => `${g.label.split(" ").pop()} = ${g.value}`).join(",  ")}</p>
          <p><b>Find:</b> PW; decide accept/reject</p>
          <div className="my-2"><TeX block>{sol.substitution}</TeX></div>
          {sol.steps.slice(0, -2).map((x, k) => <p key={k}>= {x}</p>)}
          <p className="mt-2 inline-block rounded border-2 border-current px-2"><b>{sol.answer}</b> → {sol.answerValue >= 0 ? "Accept" : "Reject"}</p>
        </div>
      </Card>
    );
  }

  const rows = discountTable(cf, i);
  return (
    <div className="space-y-4">
      <Card title="Step-by-step solution">
        <Step n={1} title="Question">{sol.question}</Step>
        <Step n={2} title="What it asks">{sol.asks}</Step>
        <Step n={3} title="Basic concept">{sol.concept}</Step>
        <Step n={4} title="Given values"><ul className="num grid gap-x-6 sm:grid-cols-2">{sol.given.map((g) => <li key={g.label} className="flex justify-between gap-3 border-b border-dashed border-line py-0.5"><span className="text-soft">{g.label}</span><span>{g.value}</span></li>)}</ul></Step>
        <Step n={5} title="Unknown">{sol.unknowns.join(", ")}</Step>
        <Step n={6} title="General equation"><TeX block>{sol.general}</TeX></Step>
        <Step n={7} title="Numerical substitution (factor method)"><TeX block>{sol.substitution}</TeX></Step>
        <Step n={8} title="Calculation steps"><ol className="num list-decimal space-y-0.5 pl-5">{sol.steps.map((x, k) => <li key={k}>{x}</li>)}</ol></Step>
        <Step n={9} title="Final answer"><span className="num text-base font-semibold">{sol.answer}</span></Step>
        <Step n={10} title="Economic interpretation">{sol.interpretation} {sol.irrNote}</Step>
        <Step n={11} title="Decision">{decisionBox}</Step>
      </Card>

      <Card title="Multiple solution methods">
        <div className="grid gap-3 lg:grid-cols-2">
          {sol.methods.map((m) => (
            <div key={m.name} className="rounded-md border border-line p-3">
              <div className="flex items-baseline justify-between gap-2"><h3 className="text-sm font-semibold">{m.name}</h3><span className="num text-sm font-semibold">{money(m.value)}</span></div>
              <p className="mb-1 text-xs text-soft">{m.description}</p>
              {m.latex && <TeX block>{m.latex}</TeX>}
              {m.lines && <pre className="mt-1 overflow-x-auto whitespace-pre-wrap rounded bg-surface-2 p-2 font-mono text-xs">{m.lines.join("\n")}</pre>}
              {m.name.startsWith("Method 3") && (
                <div className="mt-2"><DataTable compact head={["t", "Cash flow", "(P/F, i, t)", "Present value", "Running PW"]} rows={rows.map((r) => [r.t, money(r.cf), fixed(r.factor, 5), money(r.pv), money(r.runningPW)])} /></div>
              )}
            </div>
          ))}
        </div>
        <div className="mt-3">{crossCheck}</div>
      </Card>

      {mode === "learning" && (
        <Card title="Learning notes">
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li><b>Mental model:</b> discounting is the reverse of compounding. Each future dollar is “shrunk” by (1 + i) once per period it lies in the future.</li>
            <li><b>Analogy:</b> PW is the single cheque you'd accept today instead of the whole stream of payments.</li>
            <li><b>Common misconception:</b> a positive PW does not mean the project earns exactly the MARR; it means it earns <i>more</i>, by {money(Math.max(0, sol.answerValue))} in today's dollars.</li>
            <li><b>Common mistake:</b> forgetting to discount salvage from year n, or using P/A with payments that start at time 0.</li>
          </ul>
        </Card>
      )}

      {mode === "professional" && (
        <Card title="Assumptions, limitations and practical considerations">
          <ul className="list-disc space-y-1 pl-5 text-sm">{sol.assumptions.map((a) => <li key={a}>{a}</li>)}</ul>
          <p className="mt-2 text-sm text-soft">Mathematical conclusion: {sol.decision} Practical engineering considerations (capacity, safety, quality, strategy, financing) may justify a different choice and should be documented separately. Use the Risk lab to test how far estimates can move before the decision changes.</p>
          <p className="mt-2 text-xs text-soft">Spreadsheet formulas: <code className="font-mono">{sol.excel.join("   ")}</code></p>
        </Card>
      )}
      {mode !== "professional" && <p className="text-xs text-soft">Switch to Professional mode (top bar) for assumptions and limitations, or Exam mode for a compact hand-written style. Values shown to {num(s.precision, 0)} decimals.</p>}
    </div>
  );
}
