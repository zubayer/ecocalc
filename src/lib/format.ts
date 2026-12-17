import { roundTo } from "../engine/core";

let precision = 2;
export const setPrecision = (p: number) => { precision = Math.max(0, Math.min(8, Math.round(p))); };
export const getPrecision = () => precision;

export function money(x: number | null | undefined, digits = precision): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "—";
  const v = roundTo(x, digits);
  const s = Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return (v < 0 ? "−$" : "$") + s;
}
export function num(x: number | null | undefined, digits = 4): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "—";
  const v = roundTo(x, digits);
  return (v < 0 ? "−" : "") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: digits });
}
export function fixed(x: number, digits = 4): string {
  if (!Number.isFinite(x)) return "—";
  const v = roundTo(x, digits);
  return (v < 0 ? "−" : "") + Math.abs(v).toFixed(digits);
}
export function pct(x: number | null | undefined, digits = 2): string {
  if (x === null || x === undefined || !Number.isFinite(x)) return "—";
  const v = roundTo(x * 100, digits);
  return (v < 0 ? "−" : "") + Math.abs(v).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits }) + "%";
}
/** Plain number for spreadsheets and LaTeX (no grouping, ASCII minus). */
export const raw = (x: number, digits = 6) => String(roundTo(x, digits));
export const tex = (x: number, digits = 4) => {
  const v = roundTo(x, digits);
  const s = Math.abs(v).toLocaleString("en-US", { maximumFractionDigits: digits }).replace(/,/g, "{,}");
  return (v < 0 ? "-" : "") + s;
};
export const texMoney = (x: number, digits = precision) => (x < 0 ? "-" : "") + "\\$" + tex(Math.abs(x), digits);

/** Parse user number text: allows $, commas, spaces, unicode minus, trailing %. */
export function parseNumber(s: string): number {
  const t = s.trim().replace(/[$,\s]/g, "").replace(/[−–]/g, "-").replace(/%$/, "");
  if (t === "" || !/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(t)) return NaN;
  return Number(t);
}
export function parseSeries(text: string): { values: number[]; bad: string | null } {
  const parts = text.split(/[\n,;\t]+/).map((x) => x.trim()).filter(Boolean);
  const values: number[] = [];
  for (const p of parts) {
    const v = parseNumber(p);
    if (!Number.isFinite(v)) return { values: [], bad: p };
    values.push(v);
  }
  return { values, bad: null };
}
