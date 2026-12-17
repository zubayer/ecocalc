import { useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { CONCEPTS, COMPARISONS, GLOSSARY, conceptBySlug } from "../content/academy";
import { calculatorById } from "../registry/calculators";
import { Card, DataTable, PageHeader, TeX, cx } from "../components/ui";
import CalculatorView from "../components/CalculatorView";

export function Academy() {
  const [params] = useSearchParams();
  const [q, setQ] = useState(params.get("term") ?? "");
  const terms = GLOSSARY.filter(([a, f, d]) => (a + f + d).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="space-y-4">
      <PageHeader title="Engineering Economics Academy" subtitle="Concepts explained from intuition to formula, with simulators, common mistakes and practice — each linked to its calculators." />
      <Card title="Concepts">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {CONCEPTS.map((c) => (
            <Link key={c.slug} to={`/academy/${c.slug}`} className="rounded-md border border-line p-3 hover:border-accent">
              <div className="text-sm font-semibold">{c.title}</div>
              <div className="mt-0.5 text-xs text-soft">{c.simple}</div>
            </Link>
          ))}
        </div>
      </Card>
      <Card title="Commonly confused concepts">
        <div className="flex flex-wrap gap-2">{COMPARISONS.map((c) => <Link key={c.slug} to={`/academy/compare/${c.slug}`} className="rounded-full border border-line px-3 py-1 text-sm hover:border-accent">{c.a} vs {c.b}</Link>)}</div>
      </Card>
      <Card title={`Dictionary of abbreviations and symbols (${GLOSSARY.length})`}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search terms…" aria-label="Search dictionary" className="mb-2 w-full max-w-sm rounded-md border border-line bg-bg px-2 py-1.5 text-sm" />
        <DataTable head={["Symbol", "Full meaning", "Definition"]} rows={terms.map((t) => [...t])} numericFrom={99} />
      </Card>
    </div>
  );
}

export function ConceptPage() {
  const { slug } = useParams();
  const c = slug ? conceptBySlug(slug) : undefined;
  const [shown, setShown] = useState<number[]>([]);
  if (!c) return <Card><p>Concept not found. <Link className="underline" to="/academy">Back</Link></p></Card>;
  const sim = c.calculators.map((id) => calculatorById(id)).find(Boolean);
  return (
    <div className="space-y-4">
      <nav className="text-xs text-soft"><Link to="/academy" className="hover:underline">Academy</Link> / {c.title}</nav>
      <PageHeader title={c.title} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Simple definition"><p className="text-sm">{c.simple}</p></Card>
        <Card title="Technical definition"><p className="text-sm">{c.technical}</p></Card>
        <Card title="Why it matters"><p className="text-sm">{c.why}</p></Card>
        <Card title="Real-life analogy"><p className="text-sm">{c.analogy}</p></Card>
      </div>
      <Card title="Mathematical relationship">{c.math.map((m) => <TeX key={m} block>{m}</TeX>)}</Card>
      <Card title="Worked example"><p className="num text-sm">{c.example}</p></Card>
      <Card title="Common mistakes"><ul className="list-disc space-y-1 pl-5 text-sm">{c.mistakes.map((m) => <li key={m}>{m}</li>)}</ul></Card>
      {sim && <div><h2 className="mb-2 text-[15px] font-semibold">Interactive simulator: {sim.title}</h2><CalculatorView calc={sim} /></div>}
      <Card title="Practice questions">
        {c.questions.map((x, k) => (
          <div key={k} className="border-b border-line py-2 last:border-0">
            <p className="text-sm font-medium">{x.q}</p>
            {shown.includes(k) ? <p className="mt-1 text-sm text-pos">{x.a}</p> : <button className="mt-1 text-sm text-accent underline" onClick={() => setShown([...shown, k])}>Show answer</button>}
          </div>
        ))}
        <Link to="/practice" className="mt-2 inline-block text-sm text-accent underline">More practice problems</Link>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Related concepts"><div className="flex flex-wrap gap-2">{c.related.map((r) => { const rc = conceptBySlug(r); return rc ? <Link key={r} to={`/academy/${r}`} className="rounded-full border border-line px-3 py-1 text-sm hover:border-accent">{rc.title}</Link> : null; })}</div></Card>
        <Card title="Calculators"><div className="flex flex-wrap gap-2">{c.calculators.map((id) => { const k = calculatorById(id); return k ? <Link key={id} to={`/calculators/${id}`} className="rounded-full border border-line px-3 py-1 text-sm hover:border-accent">{k.title}</Link> : null; })}</div></Card>
      </div>
    </div>
  );
}

export function ComparisonPage() {
  const { slug } = useParams();
  const c = COMPARISONS.find((x) => x.slug === slug);
  if (!c) return <Card><p>Comparison not found. <Link className="underline" to="/academy">Back</Link></p></Card>;
  return (
    <div className="space-y-4">
      <nav className="text-xs text-soft"><Link to="/academy" className="hover:underline">Academy</Link> / Comparisons</nav>
      <PageHeader title={`${c.a} vs ${c.b}`} />
      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-soft"><th className="py-2 pr-3" /><th className="py-2 pr-3">{c.a}</th><th className="py-2">{c.b}</th></tr></thead>
            <tbody>{c.rows.map((r, k) => <tr key={k} className={cx("border-t border-line")}><th className="py-2 pr-3 text-left font-medium">{r[0]}</th><td className="py-2 pr-3">{r[1]}</td><td className="py-2">{r[2]}</td></tr>)}</tbody>
          </table>
        </div>
        <p className="mt-3 rounded-md bg-accent-soft px-3 py-2 text-sm text-accent"><b>Key takeaway:</b> {c.takeaway}</p>
      </Card>
      <div className="flex flex-wrap gap-2">{c.concepts.map((s) => { const k = conceptBySlug(s); return k ? <Link key={s} to={`/academy/${s}`} className="rounded-full border border-line px-3 py-1 text-sm hover:border-accent">Concept: {k.title}</Link> : null; })}</div>
    </div>
  );
}
