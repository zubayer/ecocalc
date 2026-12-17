export type Unit = "%" | "$" | "periods" | "years" | "units" | "" | "per year";

export interface Field {
  key: string;
  label: string;
  unit?: Unit;
  default: number;
  min?: number;
  max?: number;
  integer?: boolean;
  help?: string;
  options?: { value: number; label: string }[];
}

export type OutKind = "money" | "pct" | "number" | "text" | "periods" | "factor";
export interface Output { label: string; value: number | string | null; kind: OutKind; primary?: boolean; note?: string; }

export interface ChartSpec {
  type: "line" | "bar";
  title: string;
  data: Record<string, number | string>[];
  x: string;
  xLabel: string;
  yLabel: string;
  ys: { key: string; label: string }[];
  money?: boolean;
  refY?: number;
}

export interface CalcResult {
  outputs: Output[];
  equation?: string;
  substitution?: string;
  steps?: string[];
  decision?: string;
  table?: { head: string[]; rows: (string | number)[][] };
  chart?: ChartSpec;
  series?: number[];
  excel?: string[];
  notes?: string[];
}

export type Topic =
  | "Time value of money" | "Interest & compounding" | "Economic evaluation" | "Alternative comparison" | "Benefit-cost"
  | "Depreciation & tax" | "Inflation" | "Replacement" | "Break-even & sensitivity" | "Risk & uncertainty" | "Capital budgeting";

export const TOPICS: Topic[] = [
  "Time value of money", "Interest & compounding", "Economic evaluation", "Alternative comparison", "Benefit-cost",
  "Depreciation & tax", "Inflation", "Replacement", "Break-even & sensitivity", "Risk & uncertainty", "Capital budgeting",
];

export interface Calculator {
  id: string;
  title: string;
  topic: Topic;
  summary: string;
  fields: Field[];
  compute: (v: Record<string, number>) => CalcResult;
  equations: string[];
  concept?: string;
  /** Workspace that offers a richer version of this calculator. */
  studio?: string;
}
