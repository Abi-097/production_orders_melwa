export type FormType = "production_order" | "slitting_order";
export type Access = "read" | "write" | null;

export interface SessionUser {
  id: string;
  username: string;
  full_name: string | null;
  is_super: boolean;
  is_active: boolean;
  created_at: string;
  permissions: Record<FormType, Access>;
}

export const MACHINE_LINES = ["T1", "T2", "T3", "T4", "T5", "C1", "C2", "PURLIN"] as const;
export const SHIFTS = ["Day", "Night"] as const;
export const PRODUCTS = ["Pipe", "Bar"] as const;
export const BLADE_TYPES = ["HSS", "TCT"] as const;
export const SAW_LINES = ["PT4", "PT5", "PT6", "PT7"] as const;
/** Shift In Charge people for "Prepared By" — edit this list to change the names. */
export const SHIFT_IN_CHARGE = ["Rajuthan", "Kethesh Ram", "Parasuram"] as const;
/** Max size columns in Production / Damage details (keeps the A4 print readable). */
export const MAX_SIZES = 6;

/** One size column of the Production Details table. */
export interface ProductionColumn {
  sizeHeader: string;
  thickness: string; // number only, shown with "MM"
  length: string; // number only, shown with "M"
  bundles: string;
  bars: string;
  looseBars: string;
  coils: string;
}

/** One size column of the Damage Details table. */
export interface DamageColumn {
  weldedBars: string;
  scrapBars: string;
  printZnIssue: string;
  blackWhitePatch: string;
}

export interface DelayRow {
  id: string;
  from: string; // "HH:mm" (24h, from <input type="time">)
  to: string;
  department: string;
  explanation: string;
}

export interface ProductionOrderData {
  date: string; // YYYY-MM-DD
  productionLine: string;
  operator: string;
  operationalTime: string;
  size: string;
  shift: string;
  avgMillSpeed: string;
  shiftDuration: string;
  product: string;
  production: ProductionColumn[]; // one entry per size column
  damage: DamageColumn[]; // same length as production
  delays: DelayRow[];
  totalDowntimeMin: number;
  saw: {
    bladeType: string;
    sawLine: string;
    serialNumber: string;
    totalCuts: string;
    totalWeightMt: string;
  };
  remarks: string;
  preparedByName: string;
  checkedByName: string;
}

export interface ProductionOrderSummary {
  id: string;
  report_no: number;
  report_date: string | null;
  production_line: string | null;
  shift: string | null;
  product: string | null;
  operator: string | null;
  size: string | null;
  total_downtime_min: number;
  created_by_name: string | null;
  created_at: string;
  updated_by_name: string | null;
  updated_at: string;
}

export interface ProductionOrderRecord extends ProductionOrderSummary {
  data: ProductionOrderData;
}

export const emptyProdCol = (): ProductionColumn => ({
  sizeHeader: "", thickness: "", length: "", bundles: "", bars: "", looseBars: "", coils: "",
});
export const emptyDamageCol = (): DamageColumn => ({
  weldedBars: "", scrapBars: "", printZnIssue: "", blackWhitePatch: "",
});

export function newDelayRow(): DelayRow {
  return { id: Math.random().toString(36).slice(2, 10), from: "", to: "", department: "", explanation: "" };
}

export function emptyProductionOrder(): ProductionOrderData {
  return {
    date: new Date().toISOString().slice(0, 10),
    productionLine: "",
    operator: "",
    operationalTime: "",
    size: "",
    shift: "",
    avgMillSpeed: "",
    shiftDuration: "",
    product: "",
    production: [emptyProdCol(), emptyProdCol()],
    damage: [emptyDamageCol(), emptyDamageCol()],
    delays: [newDelayRow(), newDelayRow(), newDelayRow(), newDelayRow()],
    totalDowntimeMin: 0,
    saw: { bladeType: "", sawLine: "", serialNumber: "", totalCuts: "", totalWeightMt: "" },
    remarks: "",
    preparedByName: "",
    checkedByName: "",
  };
}

/** Keep only digits and one decimal point: "2mm" → "2", "5.8 M" → "5.8". */
export function numberOnly(v: string | null | undefined): string {
  const cleaned = (v ?? "").replace(/[^0-9.]/g, "");
  const [whole, ...rest] = cleaned.split(".");
  return rest.length ? `${whole}.${rest.join("")}` : whole;
}

export const withUnit = (v: string, unit: string) => (v ? `${v}${unit}` : "");
