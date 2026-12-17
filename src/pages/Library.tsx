import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { CALCULATORS, calculatorById } from "../registry/calculators";
import { TOPICS, type Topic } from "../registry/types";
import { Card, PageHeader, cx } from "../components/ui";
import CalculatorView from "../components/CalculatorView";

export function Library() {
  const [topic, setTopic] = useState<Topic | "All">("All");
  const [q, setQ] = useState("");
  const list = CALCULATORS.filter((c) => (topic === "All" || c.topic === topic) && (c.title + c.summary).toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <PageHeader title="Calculator Library" subtitle={`${CALCULATORS.length} calculators built on one tested engine. Each shows the formula, numerical substitution, an Excel check and the decision.`} />
      <div className="mb-3 flex flex-wrap gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter…" aria-label="Filter calculators" className="rounded-md border border-line bg-surface px-2 py-1.5 text-sm" />
        {(["All", ...TOPICS] as const).map((t) => (
          <button key={t} onClick={() => setTopic(t)} className={cx("rounded-full border px-2.5 py-1 text-xs", topic === t ? "border-accent bg-accent-soft text-accent" : "border-line hover:bg-surface-2")}>{t}</button>
        ))}
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {list.map((c) => (
          <Link key={c.id} to={`/calculators/${c.id}`} className="rounded-lg border border-line bg-surface p-3 hover:border-accent">
            <div className="text-[11px] font-medium uppercase tracking-wide text-soft">{c.topic}</div>
            <div className="text-sm font-semibold">{c.title}</div>
            <div className="mt-0.5 text-xs text-soft">{c.summary}</div>
          </Link>
        ))}
        {list.length === 0 && <p className="text-sm text-soft">No calculators match.</p>}
      </div>
    </div>
  );
}

export function CalculatorPage() {
  const { id } = useParams();
  const calc = id ? calculatorById(id) : undefined;
  if (!calc) return <Card><p>Calculator not found. <Link className="underline" to="/calculators">Back to the library</Link>.</p></Card>;
  const siblings = CALCULATORS.filter((c) => c.topic === calc.topic && c.id !== calc.id);
  return (
    <div>
      <nav className="mb-1 text-xs text-soft"><Link to="/calculators" className="hover:underline">Calculators</Link> / {calc.topic}</nav>
      <PageHeader title={calc.title} subtitle={calc.summary} />
      <CalculatorView key={calc.id} calc={calc} />
      {siblings.length > 0 && (
        <div className="mt-6"><h2 className="mb-2 text-sm font-semibold">Related calculators</h2>
          <div className="flex flex-wrap gap-2">{siblings.map((c) => <Link key={c.id} to={`/calculators/${c.id}`} className="rounded-full border border-line px-2.5 py-1 text-xs hover:border-accent">{c.title}</Link>)}</div>
        </div>
      )}
    </div>
  );
}
