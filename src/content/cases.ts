/** Industrial case studies. ALL DATA ARE HYPOTHETICAL, chosen for teaching. */
export interface CaseStudy {
  id: string; title: string; sector: string; problem: string; assumptions: string[];
  P: number; A: number; G: number; S: number; n: number; marr: number;
  extras?: { t: number; amount: number; label: string }[];
  methods: string[]; practical: string[];
}

export const CASES: CaseStudy[] = [
  { id: "cnc-machine", title: "CNC machining center acquisition", sector: "Manufacturing equipment", problem: "A job shop considers a 5-axis CNC machine to replace outsourced machining.",
    assumptions: ["First cost $185,000 installed", "Net savings $48,000/yr (outsourcing avoided minus operator and tooling)", "Salvage $30,000 after 7 years", "MARR 12%"],
    P: 185000, A: 48000, G: 0, S: 30000, n: 7, marr: 0.12, methods: ["PW", "AW", "IRR", "Discounted payback"], practical: ["Capacity utilization risk", "Operator training lead time", "Quality and lead-time gains not priced"] },
  { id: "robot-cell", title: "Robotic welding cell", sector: "Industrial automation", problem: "Automate a manual welding station with a two-robot cell.",
    assumptions: ["First cost $320,000", "Labor savings $95,000/yr, falling $3,000/yr as wages for the remaining technician rise", "Salvage $40,000 at year 8", "MARR 15%"],
    P: 320000, A: 95000, G: -3000, S: 40000, n: 8, marr: 0.15, methods: ["PW with gradient", "IRR", "Sensitivity to savings"], practical: ["Changeover flexibility", "Safety improvement", "Workforce transition"] },
  { id: "line-expansion", title: "Production line expansion", sector: "Capacity expansion", problem: "Add a second shift line to meet growing demand.",
    assumptions: ["First cost $650,000", "Contribution $140,000 in year 1, growing $15,000/yr", "Working-capital-like ramp cost $50,000 in year 1", "Salvage $100,000 at year 10", "MARR 14%"],
    P: 650000, A: 140000, G: 15000, S: 100000, n: 10, marr: 0.14, extras: [{ t: 1, amount: -50000, label: "Ramp-up cost" }], methods: ["PW", "IRR", "Break-even demand"], practical: ["Demand forecast uncertainty", "Hiring a second shift"] },
  { id: "asrs", title: "Warehouse automation (AS/RS)", sector: "Logistics", problem: "Install an automated storage and retrieval system in a distribution center.",
    assumptions: ["First cost $1.2M", "Savings $260,000/yr", "Major overhaul $150,000 in year 6", "Salvage $150,000 at year 12", "MARR 10%"],
    P: 1200000, A: 260000, G: 0, S: 150000, n: 12, marr: 0.1, extras: [{ t: 6, amount: -150000, label: "Overhaul" }], methods: ["PW", "AW", "Payback"], practical: ["Throughput peaks", "Space freed for other uses"] },
  { id: "pm-program", title: "Preventive maintenance program", sector: "Maintenance", problem: "Introduce a PM program to cut unplanned downtime on a packaging line.",
    assumptions: ["Setup cost (CMMS, training) $60,000", "Net downtime savings $22,000/yr", "5-year horizon, no salvage", "MARR 10%"],
    P: 60000, A: 22000, G: 0, S: 0, n: 5, marr: 0.1, methods: ["PW", "IRR", "Break-even savings"], practical: ["Savings depend on failure data quality"] },
  { id: "compressor-replace", title: "Air compressor replacement", sector: "Equipment replacement", problem: "Replace an old compressor with a variable-speed unit.",
    assumptions: ["New unit $90,000", "Energy and repair savings $21,000/yr", "Old unit sells for $8,000 now (reduces first cost)", "Salvage $10,000 at year 10", "MARR 12%"],
    P: 82000, A: 21000, G: 0, S: 10000, n: 10, marr: 0.12, methods: ["PW", "EUAC comparison", "Replacement analysis"], practical: ["Old unit's book value is irrelevant (sunk)"] },
  { id: "led-retrofit", title: "LED lighting retrofit", sector: "Energy efficiency", problem: "Retrofit plant high-bay lighting to LED.",
    assumptions: ["First cost $75,000 after utility rebate", "Energy savings $19,000 in year 1, rising 3% a year — approximated here as +$600/yr", "10-year life, no salvage", "MARR 8%"],
    P: 75000, A: 19000, G: 600, S: 0, n: 10, marr: 0.08, methods: ["PW", "IRR", "Inflation sensitivity"], practical: ["Better light quality", "Rebate timing"] },
  { id: "solar-pv", title: "Rooftop solar PV", sector: "Solar energy", problem: "Install a 500 kW rooftop solar array.",
    assumptions: ["Net first cost $600,000", "Energy savings $78,000/yr", "Inverter replacement $60,000 in year 12", "25-year life, no salvage", "MARR 7%"],
    P: 600000, A: 78000, G: 0, S: 0, n: 25, marr: 0.07, extras: [{ t: 12, amount: -60000, label: "Inverter replacement" }], methods: ["PW", "IRR", "LCOE thinking"], practical: ["Panel degradation", "Tariff changes", "Tax credits (see Tax studio)"] },
  { id: "smed", title: "Lean changeover reduction (SMED)", sector: "Lean manufacturing", problem: "Quick-change tooling to cut changeover from 60 to 15 minutes.",
    assumptions: ["Tooling and training $45,000", "Extra capacity contribution $18,000/yr", "Life 4 years", "MARR 12%"],
    P: 45000, A: 18000, G: 0, S: 0, n: 4, marr: 0.12, methods: ["PW", "Payback"], practical: ["Smaller batch sizes reduce inventory"] },
  { id: "vision-inspection", title: "Automated vision inspection", sector: "Quality improvement", problem: "Machine-vision inspection to reduce escapes and scrap.",
    assumptions: ["First cost $130,000", "Scrap and warranty savings $38,000/yr", "Salvage $10,000 at year 6", "MARR 12%"],
    P: 130000, A: 38000, G: 0, S: 10000, n: 6, marr: 0.12, methods: ["PW", "IRR"], practical: ["Customer satisfaction", "False-reject rate"] },
  { id: "inventory-system", title: "Inventory management system", sector: "Inventory", problem: "Implement barcode/RFID inventory tracking.",
    assumptions: ["First cost $95,000", "Carrying-cost and stockout savings $30,000/yr", "Annual license $6,000 (net savings $24,000)", "Life 6 years", "MARR 10%"],
    P: 95000, A: 24000, G: 0, S: 0, n: 6, marr: 0.1, methods: ["PW", "AW"], practical: ["Data accuracy", "Change management"] },
  { id: "supply-network", title: "Supply chain network redesign", sector: "Supply chain", problem: "Consolidate two warehouses into one regional hub.",
    assumptions: ["One-time cost $800,000", "Logistics savings $210,000/yr", "Sale of old warehouse $250,000 in year 2", "Life 8 years", "MARR 11%"],
    P: 800000, A: 210000, G: 0, S: 0, n: 8, marr: 0.11, extras: [{ t: 2, amount: 250000, label: "Old warehouse sale" }], methods: ["PW", "IRR", "Scenario analysis"], practical: ["Service-level risk", "Fuel price exposure"] },
  { id: "facility-expansion", title: "Facility expansion", sector: "Facilities", problem: "Build a 20,000 ft² addition for a new product family.",
    assumptions: ["Construction $2.4M", "Net operating cash flow $420,000/yr", "Building residual value $900,000 at year 15", "MARR 12%"],
    P: 2400000, A: 420000, G: 0, S: 900000, n: 15, marr: 0.12, methods: ["PW", "IRR", "Sensitivity"], practical: ["Permitting delays", "Option to sublease"] },
  { id: "make-buy-bracket", title: "Make or buy: machined bracket", sector: "Make-or-buy", problem: "Produce a bracket in-house instead of buying it.",
    assumptions: ["Fixture and machine time setup $70,000", "Savings vs purchase $19,000/yr at 20,000 units", "Life 5 years", "MARR 12%"],
    P: 70000, A: 19000, G: 0, S: 0, n: 5, marr: 0.12, methods: ["PW", "Break-even volume"], practical: ["Supplier relationship", "Capacity for core work"] },
  { id: "lease-buy-forklift", title: "Lease or buy: forklift fleet", sector: "Lease-or-buy", problem: "Buying a fleet of forklifts instead of leasing: incremental cash flows of buying.",
    assumptions: ["Purchase $240,000", "Lease payments avoided $58,000/yr", "Buyer maintenance $8,000/yr (net $50,000)", "Resale $60,000 at year 5", "MARR 9%"],
    P: 240000, A: 50000, G: 0, S: 60000, n: 5, marr: 0.09, methods: ["Incremental PW", "IRR on the increment"], practical: ["Lease flexibility", "Balance-sheet treatment"] },
  { id: "bridge", title: "Public infrastructure: rural bridge", sector: "Public sector", problem: "Replace a ford with a bridge; benefits are user time and accident savings.",
    assumptions: ["Construction $3.0M", "Net user benefits minus O&M $260,000/yr", "40-year life", "Discount rate 5%"],
    P: 3000000, A: 260000, G: 0, S: 0, n: 40, marr: 0.05, methods: ["PW", "B/C ratio"], practical: ["Equity across users", "Environmental review"] },
];

export function caseSeries(c: CaseStudy): number[] {
  const cf = Array.from({ length: c.n + 1 }, (_, t) => (t === 0 ? -c.P : c.A + (t - 1) * c.G + (t === c.n ? c.S : 0)));
  for (const e of c.extras ?? []) cf[e.t] += e.amount;
  return cf;
}
