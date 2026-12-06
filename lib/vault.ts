import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";
import { supabaseAdmin } from "@/lib/roleAuth";

// Auto-generated passwords are kept encrypted (AES-256-GCM) so the admin can look up a lost one.
// A password the student chooses is never stored here: it is cleared as soon as the student changes it.
const key = () => scryptSync(process.env.PASSWORD_VAULT_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || "gbhs-vault", "gbhs-login-vault", 32);

export function encryptSecret(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return [iv.toString("base64"), c.getAuthTag().toString("base64"), enc.toString("base64")].join(".");
}

export function decryptSecret(blob: string): string | null {
  try {
    const [iv, tag, enc] = blob.split(".").map((x) => Buffer.from(x, "base64"));
    const d = createDecipheriv("aes-256-gcm", key(), iv);
    d.setAuthTag(tag);
    return Buffer.concat([d.update(enc), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

// Never breaks the caller: if the vault table does not exist yet the login still works.
export async function vaultSave(profileId: string, password: string, source: string) {
  try {
    await supabaseAdmin.from("login_vault").upsert({ profile_id: profileId, secret: encryptSecret(password), source, created_at: new Date().toISOString() }, { onConflict: "profile_id" });
  } catch {
    /* ignore */
  }
}

export async function vaultClear(profileId: string) {
  try {
    await supabaseAdmin.from("login_vault").delete().eq("profile_id", profileId);
  } catch {
    /* ignore */
  }
}

export async function vaultGetMany(profileIds: string[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  if (profileIds.length === 0) return out;
  try {
    for (let i = 0; i < profileIds.length; i += 150) {
      const { data } = await supabaseAdmin.from("login_vault").select("profile_id, secret").in("profile_id", profileIds.slice(i, i + 150));
      (data || []).forEach((r: any) => {
        const p = decryptSecret(r.secret);
        if (p) out[r.profile_id] = p;
      });
    }
  } catch {
    /* ignore */
  }
  return out;
}
