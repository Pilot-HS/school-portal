import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { shortLoginId } from "@/lib/loginId";
import { vaultGetMany } from "@/lib/vault";

// Admin only: the login ID of every student/parent in a class and the password the system generated for them.
// Once a student sets their own password it is NOT shown (it is not stored); the admin can give a new one instead.
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const p = new URL(request.url).searchParams;
  const kind: "student" | "parent" = p.get("kind") === "parent" ? "parent" : "student";
  const classId = p.get("class_id");
  if (!classId) return NextResponse.json({ error: "Choose a class." }, { status: 400 });
  const col = kind === "student" ? "profile_id" : "parent_profile_id";

  const rows = (await fetchAllRows((from, to) =>
    supabaseAdmin.from("students").select(`id, full_name, roll_no, gr_number, is_active, ${col}`).eq("class_id", classId).not(col, "is", null).order("roll_no").range(from, to)
  )).filter((s) => s.is_active !== false);
  rows.sort((a, b) => String(a.roll_no).localeCompare(String(b.roll_no), undefined, { numeric: true }));

  const ids = rows.map((s) => s[col]);
  const secrets = await vaultGetMany(ids);
  const used: Record<string, string> = {};
  try {
    for (let i = 0; i < ids.length; i += 150) {
      const { data } = await supabaseAdmin.from("password_requests").select("profile_id, used_at").eq("status", "used").in("profile_id", ids.slice(i, i + 150));
      (data || []).forEach((r: any) => (used[r.profile_id] = r.used_at));
    }
  } catch {
    /* table missing */
  }

  const emails: Record<string, string> = {};
  for (let i = 0; i < ids.length; i += 10) {
    await Promise.all(ids.slice(i, i + 10).map(async (id: string) => {
      const { data } = await supabaseAdmin.auth.admin.getUserById(id);
      emails[id] = data?.user?.email || "";
    }));
  }

  return NextResponse.json({
    students: rows.map((s) => {
      const id = s[col];
      return {
        id: s.id,
        name: s.full_name,
        roll: s.roll_no,
        login_id: shortLoginId(s.gr_number, kind) || emails[id] || "",
        email: emails[id] || "",
        password: secrets[id] || null,
        state: secrets[id] ? "generated" : used[id] ? "changed" : "unknown",
        changed_at: used[id] || null,
      };
    }),
  });
}
