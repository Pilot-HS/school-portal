import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";

const newToken = () => randomBytes(16).toString("hex");

// mode "missing": give a QR code to every student who has none (old students)
// mode "regenerate": replace one student's code (for example when a card was lost)
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();

  if (body.mode === "regenerate") {
    if (!body.student_id) return NextResponse.json({ error: "Choose a student." }, { status: 400 });
    const token = newToken();
    const { error } = await supabaseAdmin.from("students").update({ qr_token: token }).eq("id", body.student_id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    await logAudit(auth.userId, "students", "Replaced a student's QR code", { student_id: body.student_id });
    return NextResponse.json({ success: true, token });
  }

  let q = supabaseAdmin.from("students").select("id").is("qr_token", null);
  if (body.class_id) q = q.eq("class_id", body.class_id);
  const { data, error } = await q;
  if (error) {
    if (/qr_token/.test(error.message)) {
      return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  const list = data || [];
  for (let i = 0; i < list.length; i += 20) {
    await Promise.all(list.slice(i, i + 20).map((s: any) => supabaseAdmin.from("students").update({ qr_token: newToken() }).eq("id", s.id)));
  }
  await logAudit(auth.userId, "students", `Generated QR codes for ${list.length} students`);
  return NextResponse.json({ success: true, created: list.length });
}
