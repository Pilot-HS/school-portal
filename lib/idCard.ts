// Shared settings and helpers for the student ID card.
// Card colour follows the class section: A green, B blue, C yellow, D purple.
// The four background pictures live in public/id-card/ (card-a.jpg ... card-d.jpg).
// To change the design or the academic year, replace those four pictures with the same file names.
// Each template has its own header, so every theme says where the school logo goes (in 1% of the card width)
// and where the photo starts and how tall it is.

export type CardTheme = {
  section: string;
  image: string;
  primary: string;
  gold: string;
  ink: string;
  backTop: string;
  photoTop: string;
  photoHeight: string;
  logo: { left: number; top: number; size: number };
};

const THEMES: Record<string, CardTheme> = {
  A: { section: "A", image: "/id-card/card-a.jpg", primary: "#1c5336", gold: "#c9a23f", ink: "#1c5336", backTop: "38%", photoTop: "38.8%", photoHeight: "37.4%", logo: { left: 4.1, top: 4.7, size: 23.6 } },
  B: { section: "B", image: "/id-card/card-b.jpg", primary: "#1b3a69", gold: "#c9a23f", ink: "#1b3a69", backTop: "33.8%", photoTop: "35.5%", photoHeight: "40.7%", logo: { left: 4.3, top: 5.0, size: 28.4 } },
  C: { section: "C", image: "/id-card/card-c.jpg", primary: "#b07a00", gold: "#e0a812", ink: "#5a3f00", backTop: "33.8%", photoTop: "35.5%", photoHeight: "40.7%", logo: { left: 4.3, top: 5.0, size: 28.4 } },
  D: { section: "D", image: "/id-card/card-d.jpg", primary: "#4c2872", gold: "#c9a23f", ink: "#4c2872", backTop: "40.2%", photoTop: "40.8%", photoHeight: "35.4%", logo: { left: 4.4, top: 5.0, size: 24.8 } },
};

export function hasCardTheme(section?: string | null): boolean {
  return Boolean(THEMES[String(section || "").trim().toUpperCase()]);
}

export function themeForSection(section?: string | null): CardTheme {
  return THEMES[String(section || "").trim().toUpperCase()] || THEMES.A;
}

export const SCHOOL_PHONE = "+92 25 4710200";
export const SCHOOL_ADDRESS = "Government P.H. Pilot High School, Dadu, Sindh";

export const BLOOD_GROUPS = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];

// Saved when the blood group is not known. It counts as filled in, so it never blocks a card.
export const BLOOD_UNKNOWN = "-";

export function ordinal(grade: string | number | null | undefined): string {
  const raw = String(grade ?? "").trim();
  if (!/^\d+$/.test(raw)) return raw.toUpperCase();
  const n = parseInt(raw, 10);
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}TH`;
  const last = n % 10;
  return `${n}${last === 1 ? "ST" : last === 2 ? "ND" : last === 3 ? "RD" : "TH"}`;
}

export function classLabel(grade: string | number | null | undefined, section: string | null | undefined): string {
  const g = ordinal(grade);
  const s = String(section || "").trim().toUpperCase();
  return s ? `${g} - SEC ${s}` : g;
}

export function formatCardDate(iso?: string | null): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || "");
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso || "";
}

export function bloodLabel(group?: string | null): string {
  if (String(group || "").trim() === BLOOD_UNKNOWN) return "\u2014";
  const m = /^(AB|A|B|O)([+-])$/.exec(String(group || "").trim().toUpperCase());
  return m ? `${m[1]} ${m[2]}ve` : String(group || "");
}

export type CardFieldKey = "roll_no" | "father_name" | "gr_number" | "date_of_birth" | "blood_group" | "parent_phone" | "photo";

// Phone numbers: digits, +, -, spaces and brackets, 7 to 20 characters
export const PHONE_PATTERN = /^[0-9+\-\s()]{7,20}$/;

export const CARD_FIELD_ORDER: CardFieldKey[] = ["roll_no", "father_name", "gr_number", "date_of_birth", "blood_group", "parent_phone", "photo"];

export const CARD_FIELD_LABELS: Record<CardFieldKey, string> = {
  roll_no: "Roll number",
  father_name: "Father's name",
  gr_number: "GR number",
  date_of_birth: "Date of birth",
  blood_group: "Blood group",
  parent_phone: "Parent phone (emergency contact)",
  photo: "Photograph (JPG or PNG)",
};

// Which details the card needs that the student record does not have yet
export function missingCardFields(student: any): CardFieldKey[] {
  const out: CardFieldKey[] = [];
  for (const key of CARD_FIELD_ORDER) {
    const value = key === "photo" ? student?.photo_path : student?.[key];
    if (!value || String(value).trim() === "") out.push(key);
  }
  return out;
}
