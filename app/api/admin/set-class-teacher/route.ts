import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";

// Makes a teacher the class teacher of a class (or clears it). The teacher then gets that class in their panel.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { class_id, teacher_id } = await request.json();
  if (!class_id) return NextResponse.json({ error: "Choose a class." }, { status: 400 });
  const { error } = await supabaseAdmin.from("classes").update({ class_teacher_id: teacher_id ? String(teacher_id) : null }).eq("id", class_id);
  if (error) {
    if (/class_teacher_id/.test(error.message)) return NextResponse.json({ error: "Run the latest database/exam-system-setup.sql in Supabase first." }, { status: 400 });
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  await logAudit(auth.userId, "classes", teacher_id ? "Class teacher assigned" : "Class teacher removed", { class_id, teacher_id: teacher_id || null });
  return NextResponse.json({ success: true });
}
