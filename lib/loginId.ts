// Student and parent login IDs are built from the GR number so they never change when a student is promoted.
// Student types  1234   -> gr1234@student.gbhspilotdadu.local
// Parent types   p1234  -> gr1234@parent.gbhspilotdadu.local
export const loginSlug = (s: string) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function grLoginEmail(gr: string, kind: "student" | "parent"): string {
  return `gr${loginSlug(gr)}@${kind}.gbhspilotdadu.local`;
}

// Turns what was typed on the login page into the real login email.
// Anything with an @ is used as typed (teachers, admins, older logins).
export function resolveLoginInput(input: string): string {
  const t = input.trim();
  if (t.includes("@")) return t;
  const parent = /^p[\s-]*([A-Za-z0-9/\-]+)$/i.exec(t);
  // "p1234" is a parent, but a plain GR number that happens to start with p is treated as a student
  if (parent && /\d/.test(parent[1]) && !/^[a-z]/i.test(parent[1])) return grLoginEmail(parent[1], "parent");
  const slug = loginSlug(t);
  return slug ? grLoginEmail(slug, "student") : t;
}

// What to tell a student/parent to type on the login page.
// A plain number can be typed as is; anything else (letters in the GR number) gets the full email.
export function shortLoginId(gr: string | null | undefined, kind: "student" | "parent"): string | null {
  const slug = loginSlug(gr || "");
  if (!slug || !/^\d+$/.test(slug)) return null;
  return kind === "parent" ? `p${slug}` : slug;
}
