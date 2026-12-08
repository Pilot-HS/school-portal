import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { classLabelOf, examFeeBlocked } from "@/lib/examServer";

// Marks one student present/absent in the exam hall. The student is found from the scanned QR code,
// or by id when the teacher taps the list. body: { exam_subject_id, token? | student_id?, status: present|absent|clear, override? }
export async function POST(request: Request) {
  const auth = await requireRole(request, ["teacher", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  const status = body.status || "present";
  if (!body.exam_subject_id || !["present", "absent", "clear"].includes(status)) return NextResponse.json({ error: "Choose a paper." }, { status: 400 });

  const { data: paper } = await supabaseAdmin.from("exam_subjects").select("id, exam_id, class_id, exams(id, block_slip_unpaid)").eq("id", body.exam_subject_id).maybeSingle();
  if (!paper) return NextResponse.json({ error: "Paper not found." }, { status: 404 });

  let q = supabaseAdmin.from("students").select("id, full_name, roll_no, class_id, is_active, classes(name, grade, section)");
  if (body.token) q = q.eq("qr_token", String(body.token).trim());
  else if (body.student_id) q = q.eq("id", body.student_id);
  else return NextResponse.json({ error: "Scan a QR code or choose a student." }, { status: 400 });
  const { data: student } = await q.maybeSingle();
  if (!student) return NextResponse.json({ error: "No student matches this QR code." }, { status: 404 });

  const info = { id: student.id, full_name: student.full_name, roll_no: student.roll_no, class_label: classLabelOf(student.classes) };
  if (String(student.class_id) !== String(paper.class_id)) {
    return NextResponse.json({ error: `${student.full_name} is in Class ${info.class_label}, not in this paper's class.`, wrong_class: true, student: info }, { status: 400 });
  }

  if (status === "clear") {
    await supabaseAdmin.from("exam_attendance").delete().eq("exam_subject_id", paper.id).eq("student_id", student.id);
    return NextResponse.json({ success: true, status: null, student: info });
  }

  const exam: any = (paper as any).exams;
  if (status === "present" && exam?.block_slip_unpaid && !body.override) {
    const owing = await examFeeBlocked(exam, [student.id]);
    if (owing[student.id]) {
      return NextResponse.json({ error: `${student.full_name} still owes PKR ${owing[student.id].toLocaleString()} exam fee.`, needs_override: true, balance: owing[student.id], student: info }, { status: 409 });
    }
  }

  const { error } = await supabaseAdmin
    .from("exam_attendance")
    .upsert({ exam_subject_id: String(paper.id), exam_id: String(paper.exam_id), student_id: String(student.id), status, marked_by: auth.userId, marked_at: new Date().toISOString() }, { onConflict: "exam_subject_id,student_id" });
  if (error) {
    if (/exam_attendance/.test(error.message)) return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ success: true, status, student: info });
}
