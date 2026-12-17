/** Local-first project storage in IndexedDB (falls back to memory if unavailable). */
import { get, set, del, keys } from "idb-keyval";
import { z } from "zod";

export const ProjectSchema = z.object({
  id: z.string(),
  name: z.string().min(1).max(200),
  kind: z.enum(["cashflow", "calculator", "comparison", "solver"]),
  folder: z.string().max(100).default(""),
  createdAt: z.number(),
  updatedAt: z.number(),
  data: z.record(z.string(), z.unknown()),
  history: z.array(z.object({ at: z.number(), summary: z.string() })).default([]),
});
export type Project = z.infer<typeof ProjectSchema>;

const PREFIX = "project:";
const memory = new Map<string, Project>();
let idbOk = true;

async function safe<T>(fn: () => Promise<T>, fallback: () => T): Promise<T> {
  if (!idbOk) return fallback();
  try { return await fn(); } catch { idbOk = false; return fallback(); }
}

export const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export async function listProjects(): Promise<Project[]> {
  const all = await safe(async () => {
    const ks = (await keys()).filter((k) => String(k).startsWith(PREFIX));
    const vals = await Promise.all(ks.map((k) => get(k)));
    return vals.map((v) => ProjectSchema.safeParse(v)).filter((r) => r.success).map((r) => r.data!);
  }, () => [...memory.values()]);
  return all.sort((a, b) => b.updatedAt - a.updatedAt);
}
export async function saveProject(p: Project, summary?: string): Promise<Project> {
  const now = Date.now();
  const next: Project = { ...p, updatedAt: now, history: summary ? [...p.history, { at: now, summary }].slice(-50) : p.history };
  ProjectSchema.parse(next);
  await safe(() => set(PREFIX + p.id, next), () => { memory.set(p.id, next); });
  return next;
}
export async function getProject(id: string): Promise<Project | undefined> {
  return safe(async () => { const v = await get(PREFIX + id); const r = ProjectSchema.safeParse(v); return r.success ? r.data : undefined; }, () => memory.get(id));
}
export async function deleteProject(id: string) { await safe(() => del(PREFIX + id), () => { memory.delete(id); }); }

export function exportProjects(ps: Project[]): string {
  return JSON.stringify({ format: "ecocalc-projects", version: 1, exportedAt: new Date().toISOString(), projects: ps }, null, 2);
}
export function parseImport(text: string): Project[] {
  const j = JSON.parse(text);
  const arr = Array.isArray(j) ? j : j.projects;
  if (!Array.isArray(arr)) throw new Error("No projects found in the file.");
  return arr.map((x) => ProjectSchema.parse(x));
}

/** Hand a cash flow model between workspaces (e.g. Solver → Cash Flow Studio). */
export function stash(key: string, value: unknown) { try { sessionStorage.setItem("ecocalc." + key, JSON.stringify(value)); } catch { /* ignore */ } }
export function unstash<T>(key: string): T | null {
  try { const v = sessionStorage.getItem("ecocalc." + key); if (v) sessionStorage.removeItem("ecocalc." + key); return v ? JSON.parse(v) as T : null; } catch { return null; }
}
