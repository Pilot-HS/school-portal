import { randomInt } from "crypto";
import { supabaseAdmin } from "@/lib/roleAuth";
import { grLoginEmail, loginSlug, shortLoginId } from "@/lib/loginId";
import { vaultSave } from "@/lib/vault";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no look-alike letters (l, i, o, 0, 1)
export const makePassword = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

// The login email of a student or parent: from the GR number, or class + roll when there is no GR number.
export function portalEmail(kind: "student" | "parent", student: { id: string; roll_no: any; gr_number?: string | null }, className: string): string {
  if (loginSlug(student.gr_number || "")) return grLoginEmail(student.gr_number as string, kind);
  const stem = `${loginSlug(className) || "class"}-${loginSlug(String(student.roll_no)) || String(student.id).slice(0, 4)}`;
  return `${stem}@${kind}.gbhspilotdadu.local`;
}

// Creates a login (account + profile) for a student or parent and links it to the student.
export async function createPortalLogin(kind: "student" | "parent", student: { id: string; full_name: string; roll_no: any; gr_number?: string | null }, className: string) {
  const email = portalEmail(kind, student, className);
  const password = makePassword();
  const { data: userData, error: userError } = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
  if (userError || !userData.user) {
    const exists = /already|registered|exists/i.test(userError?.message || "");
    return { error: exists ? `A login with the ID ${email} already exists. You can link it from the Students page.` : userError?.message || "Could not create the login." };
  }
  const { error: profileError } = await supabaseAdmin.from("profiles").insert({
    id: userData.user.id,
    full_name: kind === "parent" ? `Parent of ${student.full_name}` : student.full_name,
    role: kind,
  });
  if (profileError) {
    await supabaseAdmin.auth.admin.deleteUser(userData.user.id);
    return { error: profileError.message };
  }
  const { error: linkError } = await supabaseAdmin
    .from("students")
    .update(kind === "student" ? { profile_id: userData.user.id } : { parent_profile_id: userData.user.id })
    .eq("id", student.id);
  if (linkError) return { error: linkError.message };
  await vaultSave(userData.user.id, password, "created");
  return { role: kind, email, login_id: shortLoginId(student.gr_number, kind) || email, password };
}
