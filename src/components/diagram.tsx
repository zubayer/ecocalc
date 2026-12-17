import { useEffect, useRef, useState } from "react";
import { money, num, parseNumber } from "../lib/format";
import { Button, cx } from "./ui";

export const compact = (v: number) => {
  const a = Math.abs(v);
  const s = a >= 1e9 ? (a / 1e9).toFixed(1) + "B" : a >= 1e6 ? (a / 1e6).toFixed(1) + "M" : a >= 1e3 ? (a / 1e3).toFixed(a >= 1e4 ? 0 : 1) + "k" : num(a, 2);
  return (v < 0 ? "−" : "") + s;
};

/** Serialise an SVG element (resolving CSS variables) and download it as PNG. */
export async function exportSvgPng(svg: SVGSVGElement, name: string) {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const cs = getComputedStyle(document.documentElement);
  const resolve = (s: string) => s.replace(/var\((--[\w-]+)\)/g, (_, v) => cs.getPropertyValue(v).trim() || "#000");
  const src = svg.querySelectorAll("*"), dst = clone.querySelectorAll("*");
  src.forEach((el, k) => {
    const st = getComputedStyle(el as Element);
    const d = dst[k] as SVGElement;
    for (const p of ["fill", "stroke", "stroke-width", "font-size", "font-family", "opacity"]) { const v = st.getPropertyValue(p); if (v) d.style.setProperty(p, resolve(v)); }
  });
  const { width, height } = svg.getBoundingClientRect();
  clone.setAttribute("width", String(width)); clone.setAttribute("height", String(height));
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const xml = new XMLSerializer().serializeToString(clone);
  const img = new Image();
  const scale = 2;
  await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = rej; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml); });
  const c = document.createElement("canvas");
  c.width = width * scale; c.height = height * scale;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = cs.getPropertyValue("--surface").trim() || "#fff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0);
  const a = document.createElement("a");
  a.download = name.endsWith(".png") ? name : name + ".png";
  a.href = c.toDataURL("image/png");
  a.click();
}

export function ExportPng({ targetRef, name }: { targetRef: React.RefObject<HTMLElement | null>; name: string }) {
  return (
    <Button variant="ghost" className="no-print text-xs" onClick={() => { const s = targetRef.current?.querySelector("svg.recharts-surface, svg[data-export]") as SVGSVGElement | null; if (s) void exportSvgPng(s, name); }}>
      PNG
    </Button>
  );
}

/** Cash flow arrow diagram. Up = receipt, down = payment, lengths to scale. Click an arrow to edit it. */
export function CashFlowDiagram({ cf, onEdit, title = "Cash flow diagram", i, height = 240 }: { cf: number[]; onEdit?: (t: number, v: number) => void; title?: string; i?: number; height?: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(640);
  const [sel, setSel] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  useEffect(() => {
    const el = wrap.current; if (!el) return;
    const ro = new ResizeObserver(() => setW(Math.max(280, el.clientWidth)));
    ro.observe(el); return () => ro.disconnect();
  }, []);
  const H = height, pad = 30, mid = H / 2, n = cf.length;
  const max = Math.max(...cf.map(Math.abs), 1e-12);
  const step = (w - 2 * pad) / Math.max(n - 1, 1);
  const sc = (mid - 30) / max;
  const every = Math.ceil(n / Math.max(1, Math.floor((w - 2 * pad) / 28)));
  return (
    <div ref={wrap}>
      <div className="mb-1 flex items-center justify-between"><h3 className="text-sm font-medium">{title}</h3><ExportPng targetRef={wrap} name={title} /></div>
      <svg data-export role="img" aria-label={`${title}: ${cf.map((c, t) => `t${t} ${money(c)}`).join(", ")}`} width="100%" height={H} viewBox={`0 0 ${w} ${H}`} className="rounded-md bg-surface-2">
        <line x1={pad - 12} y1={mid} x2={w - pad + 12} y2={mid} stroke="var(--soft)" strokeWidth={1.5} />
        {cf.map((c, t) => {
          const x = n === 1 ? w / 2 : pad + t * step;
          const len = Math.abs(c) * sc, up = c > 0, y = up ? mid - len : mid + len, d = up ? 1 : -1;
          const col = up ? "var(--pos)" : "var(--neg)";
          const ghost = i !== undefined && c !== 0 ? Math.abs(c / Math.pow(1 + i, t)) * sc : 0;
          return (
            <g key={t} onClick={onEdit ? () => { setSel(t); setDraft(String(c)); } : undefined} style={{ cursor: onEdit ? "pointer" : undefined }}>
              {onEdit && <rect x={x - Math.max(6, step / 2)} y={8} width={Math.max(12, step)} height={H - 16} fill="transparent" />}
              {ghost > 0 && <line x1={x + 4} y1={mid} x2={x + 4} y2={up ? mid - ghost : mid + ghost} stroke={col} strokeWidth={5} opacity={0.25} />}
              {c !== 0 && len > 0.5 && (<>
                <line x1={x} y1={mid} x2={x} y2={y} stroke={col} strokeWidth={sel === t ? 3.5 : 2.5} />
                <path d={`M${x - 5} ${y + 7 * d} L${x} ${y} L${x + 5} ${y + 7 * d}`} fill="none" stroke={col} strokeWidth={2.5} />
              </>)}
              {(t % every === 0 || t === n - 1) && <text x={x} y={up || c === 0 ? mid + 15 : mid - 6} textAnchor="middle" fontSize={11} fill="var(--soft)" fontWeight={t === 0 ? 700 : 400}>{t}</text>}
              {n <= 16 && c !== 0 && <text x={x} y={up ? y - 5 : y + 13} textAnchor="middle" fontSize={10} fill="var(--ink)">{compact(c)}</text>}
            </g>
          );
        })}
      </svg>
      <p className="mt-1 text-xs text-soft">
        Up = money received, down = money paid, to scale. Period 0 is “now”.{i !== undefined ? " Faint bars show each flow's present value." : ""}{onEdit ? " Click an arrow to edit it." : ""}
      </p>
      {onEdit && sel !== null && sel < n && (
        <form className="no-print mt-2 flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); const v = parseNumber(draft); if (Number.isFinite(v)) { onEdit(sel, v); setSel(null); } }}>
          <label className="text-sm">Cash flow at t = {sel}
            <input autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} inputMode="decimal" className={cx("num ml-2 w-36 rounded-md border bg-bg px-2 py-1", Number.isFinite(parseNumber(draft)) ? "border-line" : "border-neg")} />
          </label>
          <Button type="submit" variant="primary">Apply</Button>
          <Button onClick={() => setSel(null)}>Cancel</Button>
        </form>
      )}
    </div>
  );
}
