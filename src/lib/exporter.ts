/** Export engine: Excel workbooks with live formulas, CSV and plain-text reports. */
import { discountTable, metrics } from "../engine/cashflow";
import { download } from "../components/ui";

export interface Txn { id: string; t: number; category: string; label: string; amount: number; }

export async function exportCashflowXlsx(name: string, cf: number[], iPct: number, txns?: Txn[]) {
  const XLSX = await import("xlsx");
  const N = cf.length - 1;
  const last = N + 5; // rows 5..last hold periods 0..N
  const ws: Record<string, unknown> = {};
  const put = (ref: string, v: unknown) => { ws[ref] = v; };
  put("A1", { t: "s", v: `EcoCalc Studio — ${name}` });
  put("A2", { t: "s", v: "Interest rate per period (MARR)" });
  put("B2", { t: "n", v: iPct / 100, z: "0.00%" });
  put("A4", { t: "s", v: "Period t" }); put("B4", { t: "s", v: "Net cash flow" }); put("C4", { t: "s", v: "(P/F, i, t)" }); put("D4", { t: "s", v: "Present value" }); put("E4", { t: "s", v: "Running PW" }); put("F4", { t: "s", v: "Cumulative" });
  cf.forEach((c, t) => {
    const r = t + 5;
    put(`A${r}`, { t: "n", v: t });
    put(`B${r}`, { t: "n", v: c, z: "#,##0.00" });
    put(`C${r}`, { t: "n", f: `1/(1+$B$2)^A${r}`, z: "0.000000" });
    put(`D${r}`, { t: "n", f: `B${r}*C${r}`, z: "#,##0.00" });
    put(`E${r}`, { t: "n", f: `SUM($D$5:D${r})`, z: "#,##0.00" });
    put(`F${r}`, { t: "n", f: `SUM($B$5:B${r})`, z: "#,##0.00" });
  });
  const s = last + 2;
  const m = metrics(cf, iPct / 100);
  const rows: [string, string, number | null, string?][] = [
    ["Present worth (sum of PVs)", `SUM(D5:D${last - 1 + 1})`, m.pw, "#,##0.00"],
    ["Present worth (NPV function)", `B5+NPV(B2,B6:B${last})`, m.pw, "#,##0.00"],
    ["Annual worth", N >= 1 ? `PMT(B2,${N},-B${s})` : "", m.aw, "#,##0.00"],
    ["Future worth", `B${s}*(1+B2)^${N}`, m.fw, "#,##0.00"],
    ["IRR (Excel picks one root; see app for all roots)", `IRR(B5:B${last})`, m.irr.irr, "0.00%"],
    ["MIRR (finance = reinvest = MARR)", `MIRR(B5:B${last},B2,B2)`, m.mirr, "0.00%"],
  ];
  rows.forEach(([label, f, v, z], k) => {
    const r = s + k;
    put(`A${r}`, { t: "s", v: label });
    if (f) put(`B${r}`, { t: "n", f, v: v ?? undefined, z });
  });
  ws["!ref"] = `A1:F${s + rows.length}`;
  ws["!cols"] = [{ wch: 44 }, { wch: 16 }, { wch: 14 }, { wch: 16 }, { wch: 16 }, { wch: 16 }];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws as never, "Cash flow analysis");
  if (txns?.length) {
    const t2 = XLSX.utils.aoa_to_sheet([["Period", "Category", "Label", "Amount"], ...txns.map((x) => [x.t, x.category, x.label, x.amount])]);
    XLSX.utils.book_append_sheet(wb, t2, "Transactions");
  }
  const rowsTbl = discountTable(cf, iPct / 100);
  const vals = XLSX.utils.aoa_to_sheet([["t", "Cash flow", "P/F", "PV", "Running PW"], ...rowsTbl.map((r) => [r.t, r.cf, r.factor, r.pv, r.runningPW])]);
  XLSX.utils.book_append_sheet(wb, vals, "Values (static check)");
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  download(`${safeName(name)}.xlsx`, new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
}

export async function exportFactorTableXlsx(name: string, head: string[], rows: (number | string)[][]) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([head, ...rows]), "Factors");
  const out = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  download(`${safeName(name)}.xlsx`, new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
}

export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((r) => r.map((c) => { const s = c === null || c === undefined ? "" : String(c); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; }).join(",")).join("\n");
}

export const safeName = (s: string) => s.replace(/[^\p{L}\p{N} ._-]+/gu, "").trim().replace(/\s+/g, " ") || "ecocalc";
