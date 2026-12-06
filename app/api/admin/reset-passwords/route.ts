import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { logAudit } from "@/lib/audit";
import { shortLoginId } from "@/lib/loginId";
import { makePassword } from "@/lib/portalLogins";
import { vaultSave } from "@/lib/vault";

const MAX_PER_CALL = 40;

// Passwords cannot be read back, so a printed login sheet needs NEW passwords.
// dry_run: lists the students of a class who already have a login (nothing changes).
// otherwise: gives the chosen students (student_ids) a new random password and returns the list to print.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  const kind: "student" | "parent" = body.kind === "parent" ? "parent" : "student";
  const classId = body.class_id ? String(body.class_id) : null;
  const ids: string[] = Array.isArray(body.student_ids) ? body.student_ids.map(String).slice(0, MAX_PER_CALL) : [];
  const column = kind === "student" ? "profile_id" : "parent_profile_id";

  if (!classId && ids.length === 0) return NextResponse.json({ error: "Choose a class." }, { status: 400 });

  let rows: any[] = [];
  try {
    rows = await fetchAllRows((from, to) => {
      let q = supabaseAdmin.from("students").select(`id, full_name, roll_no, gr_number, is_active, ${column}, classes(name)`).not(column, "is", null).order("roll_no").range(from, to);
      if (ids.length) q = q.in("id", ids);
      else if (classId) q = q.eq("class_id", classId);
      return q;
    });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Could not load the list." }, { status: 500 });
  }
  rows = rows.filter((s) => s.is_active !== false);
  rows.sort((a, b) => String(a.roll_no).localeCompare(String(b.roll_no), undefined, { numeric: true }));

  if (body.dry_run) {
    return NextResponse.json({ students: rows.map((s) => ({ id: s.id, name: s.full_name, roll: s.roll_no, gr: s.gr_number || "" })) });
  }
  if (ids.length === 0) return NextResponse.json({ error: "Choose at least one student." }, { status: 400 });

  const done: any[] = [];
  const failed: { name: string; error: string }[] = [];
  const one = async (s: any) => {
    const userId = s[column];
    const password = makePassword();
    const { error } = await supabaseAdmin.auth.admin.updateUserById(userId, { password });
    if (error) {
      failed.push({ name: s.full_name, error: error.message });
      return;
    }
    await vaultSave(userId, password, "reset");
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(userId);
    const email = u?.user?.email || "";
    done.push({
      name: kind === "parent" ? `Parent of ${s.full_name}` : s.full_name,
      student: s.full_name,
      label: s.classes?.name ? `Class ${s.classes.name}` : "",
      roll: String(s.roll_no ?? ""),
      role: kind,
      email,
      login_id: shortLoginId(s.gr_number, kind) || email,
      password,
    });
  };
  for (let i = 0; i < rows.length; i += 8) await Promise.all(rows.slice(i, i + 8).map(one));

  if (done.length) await logAudit(auth.userId, "logins", `Reset ${done.length} ${kind} passwords for printing`, { failed: failed.length });
  done.sort((a, b) => String(a.roll).localeCompare(String(b.roll), undefined, { numeric: true }));
  return NextResponse.json({ done, failed });
}
