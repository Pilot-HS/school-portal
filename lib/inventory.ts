// Shared (browser + server) settings and helpers for the Inventory module.

export const LOCATION_KINDS: { value: string; label: string }[] = [
  { value: "classroom", label: "Classroom" },
  { value: "office", label: "Office" },
  { value: "laboratory", label: "Laboratory" },
  { value: "department", label: "Department" },
  { value: "other", label: "Other" },
];

export function locationKindLabel(kind: string | null | undefined): string {
  const found = LOCATION_KINDS.find((k) => k.value === kind);
  return found ? found.label : "Other";
}

export const TXN_LABELS: Record<string, string> = {
  stock_in: "Stock In",
  stock_out: "Stock Out",
  allocate: "Allocated",
  deallocate: "Returned to store",
  issue: "Issued",
  return: "Returned",
  damaged: "Damaged",
  repair: "Repaired",
};

export function txnLabel(type: string): string {
  return TXN_LABELS[type] || type;
}

// Colour of the small label that shows what kind of movement a transaction was
export function txnPill(type: string): string {
  if (type === "stock_in" || type === "return" || type === "deallocate" || type === "repair") return "pill pill-green";
  if (type === "stock_out" || type === "damaged") return "pill pill-red";
  return "pill pill-amber";
}

export const ITEM_UNITS = ["pcs", "box", "pack", "set", "ream", "bottle", "kg", "litre", "meter"];

export function formatMoney(value: number | string | null | undefined): string {
  const n = Number(value || 0);
  return `Rs. ${n.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d.getTime())) return String(value);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}-${mm}-${d.getFullYear()}`;
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "";
  const d = new Date(value);
  if (isNaN(d.getTime())) return String(value);
  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  return `${formatDate(value)} ${hh}:${min}`;
}

export function todayISO(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// A whole number of 1 or more (or null when the text is not one)
export function toPositiveInt(value: unknown): number | null {
  const n = typeof value === "number" ? value : Number(String(value ?? "").trim());
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 1) return null;
  return n;
}

// A whole number of 0 or more (or null when the text is not one)
export function toNonNegativeInt(value: unknown): number | null {
  const text = String(value ?? "").trim();
  if (text === "") return null;
  const n = Number(text);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) return null;
  return n;
}

export type InventoryItem = {
  id: string;
  name: string;
  category_id: string | null;
  category_name: string;
  description: string | null;
  price: number;
  unit: string;
  quantity: number;
  damaged_quantity: number;
  low_stock_level: number;
  image_path: string | null;
  image_url: string;
  is_active: boolean;
  created_at: string;
  allocated_qty: number;
  issued_qty: number;
  total_qty: number;
  is_low: boolean;
};
