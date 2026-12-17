import { useEffect, useId, useState, type ReactNode } from "react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { money, num, pct, fixed, parseNumber } from "../lib/format";
import type { Output } from "../registry/types";

export function cx(...c: (string | false | null | undefined)[]) { return c.filter(Boolean).join(" "); }

export function Card({ title, children, className, actions, id }: { title?: ReactNode; children: ReactNode; className?: string; actions?: ReactNode; id?: string }) {
  return (
    <section id={id} className={cx("rounded-lg border border-line bg-surface p-4", className)}>
      {(title || actions) && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>}
          {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Button({ children, onClick, variant = "default", type = "button", className, disabled, title }: { children: ReactNode; onClick?: () => void; variant?: "default" | "primary" | "ghost" | "danger"; type?: "button" | "submit"; className?: string; disabled?: boolean; title?: string }) {
  return (
    <button type={type} onClick={onClick} disabled={disabled} title={title}
      className={cx("inline-flex min-h-9 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-50",
        variant === "primary" && "bg-accent text-white hover:brightness-110 dark:text-[#06201e]",
        variant === "default" && "border border-line bg-surface hover:bg-surface-2",
        variant === "ghost" && "hover:bg-surface-2",
        variant === "danger" && "border border-line text-neg hover:bg-surface-2", className)}>
      {children}
    </button>
  );
}

/** Text-based numeric input: keeps what the user typed, reports NaN for invalid text so results clear instead of going stale. */
export function NumberField({ label, value, onChange, unit, help, min, max, integer, id: idProp }: { label: string; value: number; onChange: (v: number) => void; unit?: string; help?: string; min?: number; max?: number; integer?: boolean; id?: string }) {
  const gen = useId();
  const id = idProp ?? gen;
  const [text, setText] = useState(Number.isFinite(value) ? String(value) : "");
  useEffect(() => { if (parseNumber(text) !== value && Number.isFinite(value)) setText(String(value)); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  const v = parseNumber(text);
  const problem = text.trim() === "" ? "Required" : !Number.isFinite(v) ? "Not a number" : integer && !Number.isInteger(v) ? "Whole number" : min !== undefined && v < min ? `≥ ${min}` : max !== undefined && v > max ? `≤ ${max}` : "";
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1 flex items-baseline justify-between gap-2 text-[13px] font-medium text-ink">
        <span>{label}</span>{unit && <span className="text-xs font-normal text-soft">{unit}</span>}
      </span>
      <input id={id} inputMode="decimal" autoComplete="off" value={text}
        onChange={(e) => { setText(e.target.value); onChange(parseNumber(e.target.value)); }}
        aria-invalid={!!problem} aria-describedby={problem ? id + "-err" : undefined}
        className={cx("num w-full rounded-md border bg-bg px-2.5 py-1.5 text-[15px] text-ink", problem ? "border-neg" : "border-line")} />
      {problem ? <span id={id + "-err"} className="mt-0.5 block text-xs text-neg">{problem}</span> : help ? <span className="mt-0.5 block text-xs text-soft">{help}</span> : null}
    </label>
  );
}

export function Select<T extends string | number>({ label, value, onChange, options }: { label: string; value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  const id = useId();
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1 block text-[13px] font-medium">{label}</span>
      <select id={id} value={String(value)} onChange={(e) => { const o = options.find((x) => String(x.value) === e.target.value); if (o) onChange(o.value); }}
        className="w-full rounded-md border border-line bg-bg px-2.5 py-1.5 text-[15px]">
        {options.map((o) => <option key={String(o.value)} value={String(o.value)}>{o.label}</option>)}
      </select>
    </label>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="mb-4 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={cx("-mb-px whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium", value === t.id ? "border-accent text-ink" : "border-transparent text-soft hover:text-ink")}>
          {t.label}
        </button>
      ))}
    </div>
  );
}

export function TeX({ children, block = false }: { children: string; block?: boolean }) {
  let html = "";
  try { html = katex.renderToString(children, { displayMode: block, throwOnError: false, strict: "ignore" }); } catch { html = children; }
  return block ? <div className="overflow-x-auto" dangerouslySetInnerHTML={{ __html: html }} /> : <span dangerouslySetInnerHTML={{ __html: html }} />;
}

export function formatOutput(o: Pick<Output, "value" | "kind">): string {
  if (o.value === null || o.value === undefined) return "—";
  if (typeof o.value === "string") return o.value;
  switch (o.kind) {
    case "money": return money(o.value);
    case "pct": return pct(o.value, 4);
    case "factor": return fixed(o.value, 6);
    case "periods": return num(o.value, 4);
    default: return num(o.value, 4);
  }
}

export function Kpi({ label, value, tone, note, primary }: { label: string; value: string; tone?: "pos" | "neg"; note?: string; primary?: boolean }) {
  return (
    <div className={cx("rounded-lg border p-3", primary ? "border-brand bg-brand text-brand-ink" : "border-line bg-surface")}>
      <div className={cx("text-xs", primary ? "opacity-80" : "text-soft")}>{label}</div>
      <div className={cx("num mt-0.5 break-words font-semibold leading-tight", primary ? "text-[clamp(20px,2.4vw,26px)]" : "text-lg", !primary && tone === "pos" && "text-pos", !primary && tone === "neg" && "text-neg")}>{value}</div>
      {note && <div className={cx("mt-1 text-xs", primary ? "opacity-80" : "text-soft")}>{note}</div>}
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return <div role="alert" className="rounded-md border border-neg/40 bg-neg/10 px-3 py-2 text-sm text-neg">{message}</div>;
}
export function Note({ children }: { children: ReactNode }) { return <p className="text-[13px] text-soft">{children}</p>; }

export function DataTable({ head, rows, numericFrom = 1, compact }: { head: string[]; rows: (string | number)[][]; numericFrom?: number; compact?: boolean }) {
  return (
    <div className="max-h-[420px] overflow-auto rounded-md border border-line">
      <table className="num w-full border-collapse text-[13px]">
        <thead className="sticky top-0 bg-surface-2">
          <tr>{head.map((h, k) => <th key={k} className={cx("whitespace-nowrap px-2.5 py-2 font-medium text-soft", k >= numericFrom ? "text-right" : "text-left")}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r, j) => (
            <tr key={j} className="border-t border-line">
              {r.map((c, k) => {
                const s = String(c);
                return <td key={k} className={cx("whitespace-nowrap px-2.5", compact ? "py-1" : "py-1.5", k >= numericFrom ? "text-right" : "text-left", s.startsWith("−$") && "text-neg")}>{s}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function download(name: string, content: string | Blob, type = "text/plain") {
  const blob = typeof content === "string" ? new Blob([content], { type }) : content;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-semibold tracking-tight md:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 max-w-3xl text-sm text-soft">{subtitle}</p>}
      </div>
      {actions && <div className="no-print flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
