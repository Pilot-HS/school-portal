import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";

// The student/parent asks for their ONE-TIME password change. A teacher or the admin must approve it.
export async function POST(request: Request) {
  const auth = await requireRole(request, ["student", "parent"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data: existing, error } = await supabaseAdmin.from("password_requests").select("id, status").eq("profile_id", auth.userId);
  if (error) return NextResponse.json({ error: "Password requests are not set up yet. Ask the school office." }, { status: 400 });
  if ((existing || []).some((r: any) => r.status === "used")) return NextResponse.json({ error: "You have already used your one-time password change. Ask your teacher or the school office for a new password." }, { status: 400 });
  if ((existing || []).some((r: any) => r.status === "pending" || r.status === "approved")) return NextResponse.json({ error: "You already have a request waiting." }, { status: 400 });

  // the child this login belongs to (so a teacher of that class can approve it)
  const col = auth.role === "student" ? "profile_id" : "parent_profile_id";
  const { data: stu } = await supabaseAdmin.from("students").select("id").eq(col, auth.userId).limit(1).maybeSingle();

  const { error: insErr } = await supabaseAdmin.from("password_requests").insert({ profile_id: auth.userId, student_id: stu?.id ? String(stu.id) : null, kind: auth.role });
  if (insErr) return NextResponse.json({ error: insErr.message }, { status: 400 });
  return NextResponse.json({ success: true });
}
