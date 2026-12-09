import { supabaseAdmin } from "@/lib/roleAuth";

// The school's name, short name, tagline and logo. The admin can change them in the portal (Admin > School Settings);
// they are kept in the portal settings and used by every page, printed paper and message.
export type SchoolInfo = {
  name: string;
  shortName: string;
  tagline: string;
  logoUrl: string; // empty = the logo that comes with the portal (/logo.png)
  customName: boolean; // true once the admin has typed a name
};

export const DEFAULT_SCHOOL: SchoolInfo = {
  name: "Government Boys High School, P.H. Pilot, Dadu",
  shortName: "GBHS Pilot Dadu",
  tagline: "Learning Today, Leading Tomorrow",
  logoUrl: "",
  customName: false,
};

export const SCHOOL_KEYS = ["school_name", "school_short_name", "school_tagline", "school_logo_url"] as const;

// Server side: reads the saved values (falls back to the defaults, so a missing table never breaks a page).
export async function getSchool(): Promise<SchoolInfo> {
  try {
    const { data } = await supabaseAdmin.from("portal_settings").select("key, value").in("key", SCHOOL_KEYS as unknown as string[]);
    const m: Record<string, string> = {};
    (data || []).forEach((r: any) => (m[r.key] = String(r.value ?? "")));
    return {
      name: m.school_name?.trim() || DEFAULT_SCHOOL.name,
      shortName: m.school_short_name?.trim() || DEFAULT_SCHOOL.shortName,
      // an empty tagline saved on purpose stays empty; only a never-saved tagline uses the default
      tagline: m.school_tagline !== undefined ? m.school_tagline.trim() : DEFAULT_SCHOOL.tagline,
      logoUrl: m.school_logo_url?.trim() || "",
      customName: !!m.school_name?.trim(),
    };
  } catch {
    return DEFAULT_SCHOOL;
  }
}
