import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import { CALCULATORS } from "../registry/calculators";
import { TOPICS } from "../registry/types";
import { WORKSPACES } from "../lib/search";
import { listProjects, type Project } from "../lib/projects";
import { metrics } from "../engine/cashflow";
import { money, pct } from "../lib/format";
import { Card } from "../components/ui";
import { CashFlowDiagram } from "../components/diagram";

const SAMPLE = [-50000, 12000, 12000, 12000, 12000, 12000, 18000];

export default function Home() {
  const [recent, setRecent] = useState<Project[]>([]);
  useEffect(() => { void listProjects().then((p) => setRecent(p.slice(0, 5))); }, []);
  const m = metrics(SAMPLE, 0.08);
  return (
    <div className="space-y-4">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <h1 className="text-xl font-semibold tracking-tight md:text-2xl">Engineering economics workspace</h1>
          <p className="mt-1 text-sm text-soft">Calculate, understand, visualize, compare, validate and decide. Newnan-style factor methods first, every result cross-checked by independent methods, nothing leaves your browser.</p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <Link to="/solver" className="rounded-md bg-accent px-3 py-2 text-sm font-medium text-white dark:text-[#06201e]">Solve a word problem →</Link>
            <Link to="/cashflow" className="rounded-md border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2">Model a cash flow →</Link>
            <Link to="/factors" className="rounded-md border border-line px-3 py-2 text-sm font-medium hover:bg-surface-2">Find a formula →</Link>
          </div>
        </Card>
        <Card title="Example: $50,000 machine, $12,000/yr savings, 6 years, $6,000 salvage, MARR 8%">
          <CashFlowDiagram cf={SAMPLE} height={150} title="Sample cash flow" />
          <p className="num mt-1 text-sm">PW = <b>{money(m.pw)}</b> · IRR = <b>{pct(m.irr.irr)}</b> · payback ≈ {m.payback?.toFixed(2)} yr → <span className="font-medium text-pos">accept</span></p>
        </Card>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {WORKSPACES.slice(1).map((w) => (
          <Link key={w.to} to={w.to} className="rounded-lg border border-line bg-surface p-3 hover:border-accent">
            <div className="text-sm font-semibold">{w.label}</div>
            <div className="mt-0.5 text-xs text-soft">{w.detail}</div>
          </Link>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card title={`Calculator library · ${CALCULATORS.length} calculators`}>
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
            {TOPICS.map((t) => (
              <div key={t}>
                <h3 className="text-xs font-semibold uppercase tracking-wide text-soft">{t}</h3>
                <ul className="mt-1 space-y-0.5">
                  {CALCULATORS.filter((c) => c.topic === t).map((c) => <li key={c.id}><Link className="text-sm hover:text-accent hover:underline" to={`/calculators/${c.id}`}>{c.title}</Link></li>)}
                </ul>
              </div>
            ))}
          </div>
        </Card>
        <div className="space-y-4">
          <Card title="Recent projects">
            {recent.length === 0 ? <p className="text-sm text-soft">Saved analyses appear here. Projects are stored in this browser (IndexedDB).</p> : (
              <ul className="space-y-1">{recent.map((p) => <li key={p.id}><Link className="text-sm hover:underline" to={p.kind === "cashflow" ? `/cashflow?project=${p.id}` : "/projects"}>{p.name}</Link> <span className="text-xs text-soft">· {new Date(p.updatedAt).toLocaleDateString()}</span></li>)}</ul>
            )}
          </Card>
          <Card title="Reliability">
            <ul className="list-disc space-y-1 pl-5 text-sm text-soft">
              <li>Closed-form factors with exact limits at i = 0, verified against brute-force sums.</li>
              <li>Every IRR root is reported; multiple or missing IRRs are flagged, never hidden.</li>
              <li>Invalid inputs clear results instead of showing stale or non-finite numbers.</li>
              <li>Exact results are labelled separately from interpolated factor-table values.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
