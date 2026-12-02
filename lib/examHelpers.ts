// Small pure helpers for the exam system. Safe to use in the browser and on the server.

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// "2026-12-03" -> "Thursday"
export function dayName(iso?: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return "";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (isNaN(d.getTime())) return "";
  return DAYS[d.getUTCDay()];
}

// "14:30:00" -> minutes since midnight (870)
export function timeToMinutes(t?: string | null): number | null {
  if (!t) return null;
  const m = /^(\d{1,2}):(\d{2})/.exec(String(t));
  if (!m) return null;
  return Number(m[1]) * 60 + Number(m[2]);
}

// "14:30:00" -> "2:30 PM"
export function fmtTime(t?: string | null): string {
  const mins = timeToMinutes(t);
  if (mins === null) return "";
  const h = Math.floor(mins / 60);
  const mm = String(mins % 60).padStart(2, "0");
  const ap = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${mm} ${ap}`;
}

export function fmtTimeRange(start?: string | null, end?: string | null): string {
  const a = fmtTime(start);
  const b = fmtTime(end);
  if (a && b) return `${a} – ${b}`;
  return a || b || "";
}

// "2026-12-03" -> "03 Dec 2026"
export function fmtDate(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

// True when two time windows on the same day overlap
export function timesOverlap(aStart?: string | null, aEnd?: string | null, bStart?: string | null, bEnd?: string | null): boolean {
  const as = timeToMinutes(aStart), ae = timeToMinutes(aEnd), bs = timeToMinutes(bStart), be = timeToMinutes(bEnd);
  if (as === null || ae === null || bs === null || be === null) return false;
  return as < be && bs < ae;
}

// Total balance of one fee row: amount - discount - payments (paid rows are always 0)
export function feeBalance(fee: { amount?: any; discount?: any; status?: string | null }, paidSum: number): number {
  if (fee.status === "paid") return 0;
  const payable = Math.max(0, Number(fee.amount || 0) - Number(fee.discount || 0));
  return Math.max(0, payable - paidSum);
}

export const RESULT_STATUS_LABEL: Record<string, string> = {
  present: "Present",
  absent: "Absent",
  medical: "Medical leave",
  withdrawn: "Withdrawn",
};
export const RESULT_STATUS_SHORT: Record<string, string> = {
  absent: "ABSENT",
  medical: "MEDICAL",
  withdrawn: "W/D",
};

// A Pakistani phone number as WhatsApp wants it: digits only, with 92 in front. "0300-1234567" -> "923001234567"
export function waNumber(phone?: string | null): string {
  const d = String(phone || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("92")) return d;
  if (d.startsWith("0")) return `92${d.slice(1)}`;
  if (d.length === 10) return `92${d}`;
  return d;
}
