import { useRef } from "react";
import { CartesianGrid, Legend, Line, LineChart, Bar, BarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis, Cell } from "recharts";
import { money, num } from "../lib/format";
import { ExportPng, compact } from "./diagram";
import type { ChartSpec } from "../registry/types";

const COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)", "var(--chart-4)"];

export function Chart({ spec, height = 260 }: { spec: ChartSpec; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const fmt = (v: number) => (spec.money ? money(v) : num(v, 4));
  const common = (
    <>
      <CartesianGrid strokeDasharray="3 3" />
      <XAxis dataKey={spec.x} tick={{ fontSize: 12 }} label={{ value: spec.xLabel, position: "insideBottom", offset: -2, fontSize: 12 }} height={36} />
      <YAxis tickFormatter={(v: number) => compact(v)} tick={{ fontSize: 12 }} width={56} label={{ value: spec.yLabel, angle: -90, position: "insideLeft", fontSize: 12, style: { textAnchor: "middle" } }} />
      <Tooltip formatter={(v) => fmt(Number(v))} labelFormatter={(l) => `${spec.xLabel} ${l}`} />
      {spec.ys.length > 1 && <Legend wrapperStyle={{ fontSize: 12 }} />}
      {spec.refY !== undefined && <ReferenceLine y={spec.refY} stroke="var(--soft)" strokeDasharray="4 4" />}
    </>
  );
  return (
    <div ref={ref}>
      <div className="mb-1 flex items-center justify-between"><h3 className="text-sm font-medium">{spec.title}</h3><ExportPng targetRef={ref} name={spec.title} /></div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          {spec.type === "bar" ? (
            <BarChart data={spec.data} margin={{ top: 8, right: 8, left: 4, bottom: 8 }}>{common}{spec.ys.map((y, k) => <Bar key={y.key} dataKey={y.key} name={y.label} fill={COLORS[k % 4]} isAnimationActive={false} />)}</BarChart>
          ) : (
            <LineChart data={spec.data} margin={{ top: 8, right: 8, left: 4, bottom: 8 }}>{common}{spec.ys.map((y, k) => <Line key={y.key} dataKey={y.key} name={y.label} stroke={COLORS[k % 4]} strokeWidth={2} dot={spec.data.length <= 25} isAnimationActive={false} type="linear" />)}</LineChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function SignedBars({ data, x, y, title, xLabel, yLabel, height = 240 }: { data: Record<string, number>[]; x: string; y: string; title: string; xLabel: string; yLabel: string; height?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <div ref={ref}>
      <div className="mb-1 flex items-center justify-between"><h3 className="text-sm font-medium">{title}</h3><ExportPng targetRef={ref} name={title} /></div>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: 4, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey={x} tick={{ fontSize: 12 }} label={{ value: xLabel, position: "insideBottom", offset: -2, fontSize: 12 }} height={36} />
            <YAxis tickFormatter={compact} tick={{ fontSize: 12 }} width={56} label={{ value: yLabel, angle: -90, position: "insideLeft", fontSize: 12, style: { textAnchor: "middle" } }} />
            <Tooltip formatter={(v) => money(Number(v))} />
            <ReferenceLine y={0} stroke="var(--soft)" />
            <Bar dataKey={y} isAnimationActive={false}>{data.map((d, k) => <Cell key={k} fill={d[y] >= 0 ? "var(--pos)" : "var(--neg)"} />)}</Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}


export { CashFlowDiagram, ExportPng, exportSvgPng } from "./diagram";
