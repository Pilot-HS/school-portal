import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { isPublished, ownsStudent } from "@/lib/examServer";

// A student or parent asks the school to re-check one mark.
export async function POST(request: Request) {
  const auth = await requireRole(request, ["student", "parent"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  const reason = String(body.reason || "").trim();
  if (!body.exam_result_id) return NextResponse.json({ error: "Choose the subject to be re-checked." }, { status: 400 });
  if (reason.length < 5) return NextResponse.json({ error: "Please write a short reason (at least 5 letters)." }, { status: 400 });

  const { data: result } = await supabaseAdmin.from("exam_results").select("*").eq("id", body.exam_result_id).maybeSingle();
  if (!result) return NextResponse.json({ error: "Result not found." }, { status: 404 });
  const { data: student } = await supabaseAdmin.from("students").select("id, profile_id, parent_profile_id").eq("id", result.student_id).maybeSingle();
  if (!student || !ownsStudent(auth, student)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

  if (result.exam_id) {
    const { data: exam } = await supabaseAdmin.from("exams").select("*").eq("id", result.exam_id).maybeSingle();
    if (exam && !isPublished(exam)) return NextResponse.json({ error: "These results are not published yet." }, { status: 400 });
  }

  const { data: pending } = await supabaseAdmin.from("recheck_requests").select("id").eq("exam_result_id", String(result.id)).eq("status", "pending").maybeSingle();
  if (pending) return NextResponse.json({ error: "A re-check request for this subject is already waiting." }, { status: 400 });

  const { error } = await supabaseAdmin.from("recheck_requests").insert({
    exam_id: result.exam_id ? String(result.exam_id) : null,
    exam_result_id: String(result.id),
    student_id: String(result.student_id),
    subject: result.subject,
    old_marks: result.marks_obtained,
    total_marks: result.total_marks,
    reason: reason.slice(0, 300),
    requested_by: auth.userId,
  });
  if (error) {
    if (/recheck_requests/.test(error.message)) return NextResponse.json({ error: "Re-check requests are not set up yet. Ask the office." }, { status: 400 });
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ success: true });
}
