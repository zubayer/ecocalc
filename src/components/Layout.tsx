import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { search, WORKSPACES, type Hit } from "../lib/search";
import { useSettings, type Mode } from "../lib/settings";
import { cx } from "./ui";

function SearchBox({ onDone }: { onDone?: () => void }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [k, setK] = useState(0);
  const nav = useNavigate();
  const ref = useRef<HTMLInputElement>(null);
  const hits: Hit[] = search(q, 10);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if ((e.key === "/" || (e.key === "k" && (e.metaKey || e.ctrlKey))) && document.activeElement?.tagName !== "INPUT" && document.activeElement?.tagName !== "TEXTAREA") { e.preventDefault(); ref.current?.focus(); } };
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, []);
  const go = (h: Hit) => { nav(h.to); setQ(""); setOpen(false); onDone?.(); };
  return (
    <div className="relative">
      <input ref={ref} value={q} placeholder="Search calculators, formulas, terms…  ( / )" aria-label="Search"
        onChange={(e) => { setQ(e.target.value); setOpen(true); setK(0); }} onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); setK((x) => Math.min(x + 1, hits.length - 1)); } if (e.key === "ArrowUp") { e.preventDefault(); setK((x) => Math.max(x - 1, 0)); } if (e.key === "Enter" && hits[k]) go(hits[k]); if (e.key === "Escape") setOpen(false); }}
        className="w-full rounded-md border border-white/15 bg-white/10 px-3 py-1.5 text-sm text-white placeholder:text-white/60" />
      {open && q && (
        <div role="listbox" className="absolute left-0 right-0 z-50 mt-1 max-h-96 overflow-auto rounded-md border border-line bg-surface text-ink shadow-lg">
          {hits.length === 0 && <div className="px-3 py-2 text-sm text-soft">No matches.</div>}
          {hits.map((h, j) => (
            <button key={h.to + h.title} role="option" aria-selected={j === k} onMouseDown={() => go(h)} className={cx("block w-full px-3 py-2 text-left", j === k && "bg-surface-2")}>
              <span className="mr-2 rounded bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">{h.kind}</span>
              <span className="text-sm font-medium">{h.title}</span>
              <span className="block truncate text-xs text-soft">{h.detail}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const MODES: { id: Mode; label: string }[] = [{ id: "quick", label: "Quick" }, { id: "learning", label: "Learning" }, { id: "professional", label: "Professional" }, { id: "exam", label: "Exam" }];

export default function Layout() {
  const { s, set } = useSettings();
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  useEffect(() => { setMenu(false); window.scrollTo(0, 0); }, [loc.pathname]);
  const nav = (
    <nav aria-label="Workspaces" className="flex flex-col gap-0.5 p-2">
      {WORKSPACES.map((w) => (
        <NavLink key={w.to} to={w.to} end={w.to === "/"} className={({ isActive }) => cx("rounded-md px-3 py-1.5 text-sm", isActive ? "bg-accent-soft font-medium text-accent" : "text-ink hover:bg-surface-2")}>
          {w.label}
        </NavLink>
      ))}
    </nav>
  );
  return (
    <div className="min-h-full">
      <header className="sticky top-0 z-40 bg-brand text-white">
        <div className="mx-auto flex max-w-[1500px] items-center gap-3 px-3 py-2">
          <button className="rounded-md p-1.5 hover:bg-white/10 lg:hidden" aria-label="Open navigation" aria-expanded={menu} onClick={() => setMenu((x) => !x)}>
            <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden><path d="M3 5h14M3 10h14M3 15h14" stroke="currentColor" strokeWidth="2" /></svg>
          </button>
          <Link to="/" className="flex shrink-0 items-center gap-2 font-semibold tracking-tight">
            <img src="/favicon.svg" width={24} height={24} alt="" />
            <span>EcoCalc <span className="font-normal text-[#7fc8c2]">Studio</span></span>
          </Link>
          <div className="hidden flex-1 md:block md:max-w-md"><SearchBox /></div>
          <div className="ml-auto flex items-center gap-2">
            <label className="hidden items-center gap-1.5 text-xs sm:flex">
              <span className="text-white/70">Mode</span>
              <select aria-label="Explanation mode" value={s.mode} onChange={(e) => set({ mode: e.target.value as Mode })} className="rounded border border-white/20 bg-white/10 px-1.5 py-1 text-xs text-white">
                {MODES.map((m) => <option key={m.id} value={m.id} className="text-black">{m.label}</option>)}
              </select>
            </label>
            <button aria-label="Toggle colour theme" className="rounded-md p-1.5 hover:bg-white/10" onClick={() => set({ theme: document.documentElement.dataset.theme === "dark" ? "light" : "dark" })}>
              <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden><path d="M10 3a7 7 0 1 0 7 7 5.5 5.5 0 0 1-7-7Z" fill="currentColor" /></svg>
            </button>
          </div>
        </div>
        <div className="px-3 pb-2 md:hidden"><SearchBox /></div>
      </header>
      <div className="mx-auto flex max-w-[1500px]">
        <aside className="no-print sticky top-[52px] hidden h-[calc(100vh-52px)] w-56 shrink-0 overflow-y-auto border-r border-line bg-surface lg:block">
          {nav}
          <div className="border-t border-line p-3 text-xs text-soft">
            <label className="flex items-center justify-between gap-2">Decimals
              <input type="number" min={0} max={6} value={s.precision} onChange={(e) => set({ precision: Number(e.target.value) || 0 })} className="w-14 rounded border border-line bg-bg px-1.5 py-0.5 text-ink" />
            </label>
            <label className="mt-2 flex items-center justify-between gap-2">Default MARR %
              <input type="number" step="0.5" value={s.marr} onChange={(e) => set({ marr: Number(e.target.value) })} className="w-14 rounded border border-line bg-bg px-1.5 py-0.5 text-ink" />
            </label>
          </div>
        </aside>
        {menu && (
          <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
            <div className="absolute inset-0 bg-black/40" onClick={() => setMenu(false)} />
            <div className="absolute inset-y-0 left-0 w-72 overflow-y-auto bg-surface shadow-xl">
              <div className="flex items-center justify-between border-b border-line p-3"><span className="font-semibold">Workspaces</span><button onClick={() => setMenu(false)} aria-label="Close navigation" className="px-2 text-lg">×</button></div>
              {nav}
              <div className="border-t border-line p-3">
                <label className="block text-sm">Explanation mode
                  <select value={s.mode} onChange={(e) => set({ mode: e.target.value as Mode })} className="mt-1 w-full rounded border border-line bg-bg px-2 py-1">{MODES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select>
                </label>
              </div>
            </div>
          </div>
        )}
        <main className="min-w-0 flex-1 px-3 py-4 md:px-6 md:py-6">
          <Outlet />
          <footer className="no-print mt-10 border-t border-line pt-4 text-xs text-soft">
            EcoCalc Studio · all calculations run in your browser; nothing is sent anywhere. Examples and case data are hypothetical. For learning and preliminary analysis; verify important decisions.
            {" "}<a className="underline" href="https://github.com/zubayer/ecocalc">Source on GitHub</a> · <a className="underline" href="/legacy.html">Original v1 calculator</a>
          </footer>
        </main>
      </div>
    </div>
  );
}
