import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { deleteProject, exportProjects, listProjects, newId, parseImport, saveProject, type Project } from "../lib/projects";
import { calculatorById } from "../registry/calculators";
import { Button, Card, PageHeader, download } from "../components/ui";

const openLink = (p: Project) => p.kind === "cashflow" ? `/cashflow?project=${p.id}` : p.kind === "calculator" ? `/calculators/${String(p.data.calc ?? "")}` : "/projects";

export default function Projects() {
  const [list, setList] = useState<Project[]>([]);
  const [msg, setMsg] = useState("");
  const [filter, setFilter] = useState("");
  const refresh = () => void listProjects().then(setList);
  useEffect(refresh, []);
  const folders = [...new Set(list.map((p) => p.folder).filter(Boolean))];
  const shown = list.filter((p) => !filter || p.folder === filter);
  return (
    <div>
      <PageHeader title="Saved Projects" subtitle="Stored locally in this browser (IndexedDB). No account needed. Export a JSON file to back up or move projects between devices."
        actions={<>
          <Button onClick={() => download(`ecocalc-projects-${new Date().toISOString().slice(0, 10)}.json`, exportProjects(list), "application/json")} disabled={!list.length}>Export all (JSON)</Button>
          <label className="inline-flex min-h-9 cursor-pointer items-center rounded-md border border-line px-3 text-sm hover:bg-surface-2">Import JSON
            <input type="file" accept="application/json,.json" className="sr-only" onChange={async (e) => {
              const f = e.target.files?.[0]; if (!f) return;
              try { const ps = parseImport(await f.text()); for (const p of ps) await saveProject({ ...p, id: list.some((x) => x.id === p.id) ? newId() : p.id }); setMsg(`Imported ${ps.length} project(s).`); refresh(); }
              catch (err) { setMsg("Import failed: " + (err as Error).message); }
            }} />
          </label>
        </>} />
      {msg && <p className="mb-3 text-sm" aria-live="polite">{msg}</p>}
      {folders.length > 0 && (
        <div className="mb-3 flex flex-wrap gap-2 text-sm">
          <button onClick={() => setFilter("")} className={`rounded-full border px-2.5 py-0.5 ${!filter ? "border-accent text-accent" : "border-line"}`}>All</button>
          {folders.map((f) => <button key={f} onClick={() => setFilter(f)} className={`rounded-full border px-2.5 py-0.5 ${filter === f ? "border-accent text-accent" : "border-line"}`}>{f}</button>)}
        </div>
      )}
      {shown.length === 0 ? <Card><p className="text-sm text-soft">No saved projects yet. Use “Save” in the Cash Flow Studio or any calculator.</p></Card> : (
        <div className="space-y-2">
          {shown.map((p) => (
            <Card key={p.id}>
              <div className="flex flex-wrap items-center gap-2">
                <input aria-label="Project name" defaultValue={p.name} onBlur={async (e) => { if (e.target.value && e.target.value !== p.name) { await saveProject({ ...p, name: e.target.value }, "Renamed"); refresh(); } }} className="min-w-0 flex-1 rounded border border-transparent bg-transparent px-1 py-0.5 font-medium hover:border-line" />
                <input aria-label="Folder" defaultValue={p.folder} placeholder="Folder" onBlur={async (e) => { if (e.target.value !== p.folder) { await saveProject({ ...p, folder: e.target.value }, "Moved"); refresh(); } }} className="w-36 rounded border border-line bg-bg px-2 py-0.5 text-xs" />
                <span className="text-xs text-soft">{p.kind}{p.kind === "calculator" ? ` · ${calculatorById(String(p.data.calc))?.title ?? ""}` : ""} · updated {new Date(p.updatedAt).toLocaleString()}</span>
                <Link to={openLink(p)} className="rounded-md border border-line px-2.5 py-1 text-sm hover:bg-surface-2">Open</Link>
                <Button onClick={async () => { await saveProject({ ...p, id: newId(), name: p.name + " (copy)", createdAt: Date.now() }, "Duplicated"); refresh(); }}>Duplicate</Button>
                <Button onClick={() => download(`${p.name}.json`, exportProjects([p]), "application/json")}>Export</Button>
                <Button variant="danger" onClick={async () => { if (confirm(`Delete “${p.name}”?`)) { await deleteProject(p.id); refresh(); } }}>Delete</Button>
              </div>
              {p.history.length > 0 && <details className="mt-1 text-xs text-soft"><summary className="cursor-pointer">History ({p.history.length})</summary><ul className="mt-1 space-y-0.5">{p.history.slice().reverse().map((h, k) => <li key={k}>{new Date(h.at).toLocaleString()} — {h.summary}</li>)}</ul></details>}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
