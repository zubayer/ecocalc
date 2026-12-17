import { useEffect, useRef, useState } from "react";
import { GENERATORS, MCQS, checkAnswer, makeProblem, type Level, type Problem } from "../content/practice";
import { parseNumber } from "../lib/format";
import { Button, Card, Kpi, PageHeader, Select, Tabs, cx } from "../components/ui";

interface Attempt { at: number; id: string; title: string; correct: boolean; message: string; }
const KEY = "ecocalc.practice";
const loadHist = (): Attempt[] => { try { return JSON.parse(localStorage.getItem(KEY) || "[]"); } catch { return []; } };

function Numeric({ onAttempt, timed }: { onAttempt: (a: Attempt) => void; timed: boolean }) {
  const [level, setLevel] = useState<Level | "all">("all");
  const pool = GENERATORS.filter((g) => level === "all" || g.level === level);
  const [key, setKey] = useState(pool[0].key);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e6));
  const [p, setP] = useState<Problem>(() => makeProblem(key, seed));
  const [ans, setAns] = useState(""), [verdict, setVerdict] = useState<{ correct: boolean; message: string } | null>(null);
  const [hints, setHints] = useState(0), [showSol, setShowSol] = useState(false);
  const [left, setLeft] = useState(180);
  const timer = useRef<number | null>(null);
  useEffect(() => { setP(makeProblem(key, seed)); setAns(""); setVerdict(null); setHints(0); setShowSol(false); setLeft(180); }, [key, seed]);
  useEffect(() => {
    if (!timed || verdict) return;
    timer.current = window.setInterval(() => setLeft((x) => (x > 0 ? x - 1 : 0)), 1000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [timed, verdict, p.id]);
  const submit = () => {
    const v = checkAnswer(p, parseNumber(ans));
    setVerdict(v);
    onAttempt({ at: Date.now(), id: p.id, title: GENERATORS.find((g) => g.key === key)!.title, correct: v.correct, message: v.message });
  };
  return (
    <div className="grid gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
      <Card title="Choose" className="h-fit">
        <div className="space-y-3">
          <Select label="Difficulty" value={level} onChange={(l) => { setLevel(l); const g = GENERATORS.find((x) => l === "all" || x.level === l); if (g) setKey(g.key); }} options={[{ value: "all", label: "All levels" }, { value: "beginner", label: "Beginner" }, { value: "intermediate", label: "Intermediate" }, { value: "advanced", label: "Advanced" }]} />
          <Select label="Topic" value={key} onChange={setKey} options={pool.map((g) => ({ value: g.key, label: `${g.title} (${g.level})` }))} />
          <Button onClick={() => setSeed(Math.floor(Math.random() * 1e6))}>New numbers</Button>
        </div>
      </Card>
      <Card title={`${p.topic} · ${p.level}`} actions={timed && !verdict ? <span className={cx("num rounded px-2 py-0.5 text-sm", left < 30 ? "bg-neg/10 text-neg" : "bg-surface-2")}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</span> : undefined}>
        <p className="text-[15px]">{p.prompt}</p>
        <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <label className="text-sm">Your answer ({p.unit === "%" ? "percent" : p.unit === "$" ? "dollars" : "units"})
            <input value={ans} onChange={(e) => setAns(e.target.value)} inputMode="decimal" className="num ml-0 mt-1 block w-48 rounded-md border border-line bg-bg px-2 py-1.5" />
          </label>
          <Button type="submit" variant="primary">Check</Button>
          <Button disabled={hints >= p.hints.length} onClick={() => setHints((h) => h + 1)}>Hint ({hints}/{p.hints.length})</Button>
          <Button onClick={() => setShowSol(true)}>Show solution</Button>
        </form>
        {hints > 0 && <ul className="mt-3 list-disc pl-5 text-sm text-soft">{p.hints.slice(0, hints).map((h) => <li key={h}>{h}</li>)}</ul>}
        {verdict && <p role="status" className={cx("mt-3 rounded-md px-3 py-2 text-sm", verdict.correct ? "bg-pos/10 text-pos" : "bg-neg/10 text-neg")}>{verdict.message}</p>}
        {showSol && <div className="num mt-3 rounded-md bg-surface-2 p-3 text-sm"><p className="mb-1 text-xs text-soft">Formula: {p.formula}</p>{p.solution.map((s) => <p key={s}>{s}</p>)}</div>}
      </Card>
    </div>
  );
}

function MultipleChoice({ onAttempt }: { onAttempt: (a: Attempt) => void }) {
  const [picked, setPicked] = useState<Record<string, number>>({});
  return (
    <div className="space-y-3">
      {MCQS.map((q) => {
        const sel = picked[q.id];
        return (
          <Card key={q.id} title={q.topic}>
            <p className="text-sm font-medium">{q.prompt}</p>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {q.options.map((o, k) => (
                <button key={k} disabled={sel !== undefined} onClick={() => { setPicked({ ...picked, [q.id]: k }); onAttempt({ at: Date.now(), id: q.id, title: q.topic + " (MCQ)", correct: k === q.correct, message: q.why }); }}
                  className={cx("rounded-md border px-3 py-2 text-left text-sm", sel === undefined ? "border-line hover:border-accent" : k === q.correct ? "border-pos bg-pos/10" : k === sel ? "border-neg bg-neg/10" : "border-line opacity-60")}>{o}</button>
              ))}
            </div>
            {sel !== undefined && <p className="mt-2 text-sm text-soft">{sel === q.correct ? "Correct. " : "Not quite. "}{q.why}</p>}
          </Card>
        );
      })}
    </div>
  );
}

export default function Practice() {
  const [hist, setHist] = useState<Attempt[]>(loadHist);
  const [tab, setTab] = useState<"numeric" | "timed" | "mcq" | "progress">("numeric");
  const add = (a: Attempt) => setHist((h) => { const n = [...h, a].slice(-500); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* ignore */ } return n; });
  const correct = hist.filter((h) => h.correct).length;
  const byTopic = Object.entries(hist.reduce<Record<string, { n: number; c: number }>>((acc, h) => { const t = (acc[h.title] ??= { n: 0, c: 0 }); t.n++; if (h.correct) t.c++; return acc; }, {}));
  return (
    <div>
      <PageHeader title="Practice & Assessment Center" subtitle="Original problems with randomized numbers. Wrong answers are matched against common mistakes so you learn what went wrong, not just the right number." />
      <Tabs tabs={[{ id: "numeric", label: "Numerical problems" }, { id: "timed", label: "Timed practice" }, { id: "mcq", label: "Concept questions" }, { id: "progress", label: `Progress (${hist.length})` }]} value={tab} onChange={setTab} />
      {tab === "numeric" && <Numeric onAttempt={add} timed={false} />}
      {tab === "timed" && <Numeric onAttempt={add} timed />}
      {tab === "mcq" && <MultipleChoice onAttempt={add} />}
      {tab === "progress" && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-3 md:max-w-xl"><Kpi label="Attempts" value={String(hist.length)} /><Kpi label="Correct" value={String(correct)} /><Kpi primary label="Accuracy" value={hist.length ? `${Math.round((correct / hist.length) * 100)}%` : "—"} /></div>
          <Card title="By topic">{byTopic.length === 0 ? <p className="text-sm text-soft">No attempts yet.</p> : <ul className="space-y-1 text-sm">{byTopic.map(([t, v]) => <li key={t} className="flex justify-between border-b border-line py-1"><span>{t}</span><span className="num">{v.c}/{v.n}</span></li>)}</ul>}</Card>
          <Card title="Mistake history" actions={<Button variant="danger" onClick={() => { setHist([]); try { localStorage.removeItem(KEY); } catch { /* ignore */ } }}>Clear</Button>}>
            <ul className="space-y-1 text-sm">{hist.filter((h) => !h.correct).slice(-30).reverse().map((h, k) => <li key={k} className="border-b border-line py-1"><span className="text-soft">{new Date(h.at).toLocaleString()} · {h.title}:</span> {h.message}</li>)}</ul>
          </Card>
        </div>
      )}
    </div>
  );
}
