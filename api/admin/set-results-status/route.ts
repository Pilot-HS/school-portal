import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";

// open -> teachers can enter marks | locked -> marks frozen for checking | published -> students and parents can see them
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { exam_id, status } = await request.json();
  if (!exam_id || !["open", "locked", "published"].includes(status)) {
    return NextResponse.json({ error: "Choose an exam and a valid status." }, { status: 400 });
  }
  const { data: exam } = await supabaseAdmin.from("exams").select("id, name").eq("id", exam_id).maybeSingle();
  if (!exam) return NextResponse.json({ error: "Exam not found." }, { status: 404 });
  const { error } = await supabaseAdmin.from("exams").update({ results_status: status }).eq("id", exam_id);
  if (error) {
    if (/results_status/.test(error.message)) {
      return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  await logAudit(auth.userId, "exams", `Results of "${exam.name}" set to ${status}`, { exam_id, status });
  return NextResponse.json({ success: true });
}
