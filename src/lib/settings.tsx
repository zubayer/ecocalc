import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { setPrecision } from "./format";

export type Mode = "quick" | "learning" | "professional" | "exam";
export interface Settings { mode: Mode; precision: number; marr: number; theme: "light" | "dark" | "system"; }
const DEFAULTS: Settings = { mode: "learning", precision: 2, marr: 8, theme: "system" };
const KEY = "ecocalc.settings";

function load(): Settings {
  try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return DEFAULTS; }
}

const Ctx = createContext<{ s: Settings; set: (p: Partial<Settings>) => void }>({ s: DEFAULTS, set: () => {} });

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Settings>(load);
  setPrecision(s.precision);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify(s)); localStorage.setItem("ecocalc.theme", s.theme); } catch { /* storage unavailable */ }
    const dark = s.theme === "dark" || (s.theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [s]);
  return <Ctx.Provider value={{ s, set: (p) => setS((o) => ({ ...o, ...p })) }}>{children}</Ctx.Provider>;
}
export const useSettings = () => useContext(Ctx);
