import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { canAccessClass, noAccessResponse } from "@/lib/teacherAccess";
import { logAudit } from "@/lib/audit";
import { classLabelOf } from "@/lib/examServer";
import { makePassword } from "@/lib/portalLogins";
import { shortLoginId } from "@/lib/loginId";
import { vaultSave } from "@/lib/vault";

// Password requests for the admin (all) or a teacher (only students of classes they can access).
export async function GET(request: Request) {
  const auth = await requireRole(request, ["admin", "teacher"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const status = new URL(request.url).searchParams.get("status") || "open";

  let q = supabaseAdmin.from("password_requests").select("*").order("created_at", { ascending: false }).limit(300);
  q = status === "open" ? q.in("status", ["pending", "approved"]) : status === "all" ? q : q.eq("status", status);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });

  const list = data || [];
  const sids = Array.from(new Set(list.map((r: any) => r.student_id).filter(Boolean)));
  const { data: studs } = sids.length ? await supabaseAdmin.from("students").select("id, full_name, roll_no, gr_number, class_id, classes(name, grade, section)").in("id", sids) : { data: [] as any[] };
  const sBy: Record<string, any> = {};
  (studs || []).forEach((s: any) => (sBy[String(s.id)] = s));

  const out: any[] = [];
  for (const r of list) {
    const s = r.student_id ? sBy[String(r.student_id)] : null;
    if (auth.role === "teacher" && !(s && (await canAccessClass(auth, s.class_id)))) continue;
    out.push({
      id: r.id,
      status: r.status,
      kind: r.kind,
      created_at: r.created_at,
      student_name: s?.full_name || "Unknown student",
      roll_no: s?.roll_no || "",
      gr_number: s?.gr_number || "",
      class_label: classLabelOf(s?.classes),
    });
  }
  return NextResponse.json({ requests: out });
}

// action: approve | reject | reset (give a new random password now; it is shown once)
export async function POST(request: Request) {
  const auth = await requireRole(request, ["admin", "teacher"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { id, action } = await request.json();
  if (!id || !["approve", "reject", "reset"].includes(action)) return NextResponse.json({ error: "Choose an action." }, { status: 400 });

  const { data: req } = await supabaseAdmin.from("password_requests").select("*").eq("id", id).maybeSingle();
  if (!req) return NextResponse.json({ error: "Request not found." }, { status: 404 });
  const { data: stu } = req.student_id ? await supabaseAdmin.from("students").select("id, full_name, class_id, gr_number").eq("id", req.student_id).maybeSingle() : { data: null as any };
  if (auth.role === "teacher" && !(stu && (await canAccessClass(auth, stu.class_id)))) return noAccessResponse();
  if (!["pending", "approved"].includes(req.status)) return NextResponse.json({ error: "This request is already closed." }, { status: 400 });

  const now = new Date().toISOString();
  if (action === "approve") {
    await supabaseAdmin.from("password_requests").update({ status: "approved", approved_by: auth.userId, approved_at: now }).eq("id", id);
    await logAudit(auth.userId, "logins", `Approved a password change for ${stu?.full_name || "a student"}`, { request_id: id });
    return NextResponse.json({ success: true });
  }
  if (action === "reject") {
    await supabaseAdmin.from("password_requests").update({ status: "rejected", approved_by: auth.userId, approved_at: now }).eq("id", id);
    return NextResponse.json({ success: true });
  }

  const password = makePassword();
  const { error } = await supabaseAdmin.auth.admin.updateUserById(req.profile_id, { password });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await vaultSave(req.profile_id, password, "reset");
  await supabaseAdmin.from("password_requests").update({ status: "reset", approved_by: auth.userId, approved_at: now }).eq("id", id);
  await logAudit(auth.userId, "logins", `Gave ${stu?.full_name || "a student"} a new password`, { request_id: id });
  const { data: u } = await supabaseAdmin.auth.admin.getUserById(req.profile_id);
  const email = u?.user?.email || "";
  return NextResponse.json({ success: true, password, login_id: shortLoginId(stu?.gr_number, req.kind === "parent" ? "parent" : "student") || email, name: req.kind === "parent" ? `Parent of ${stu?.full_name}` : stu?.full_name });
}
