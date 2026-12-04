import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { classLabelOf, examFeeBlocked } from "@/lib/examServer";

// Who is in the hall for one paper: every student of the class and whether they have been marked present.
export async function GET(request: Request) {
  const auth = await requireRole(request, ["teacher", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const id = new URL(request.url).searchParams.get("exam_subject_id");
  if (!id) return NextResponse.json({ error: "Choose a paper." }, { status: 400 });

  const { data: paper } = await supabaseAdmin
    .from("exam_subjects")
    .select("id, exam_id, class_id, max_marks, exam_date, start_time, end_time, room, classes(name, grade, section), subjects(name), exams(id, name, block_slip_unpaid)")
    .eq("id", id)
    .maybeSingle();
  if (!paper) return NextResponse.json({ error: "Paper not found." }, { status: 404 });

  const [studs, att] = await Promise.all([
    supabaseAdmin.from("students").select("id, full_name, roll_no, is_active").eq("class_id", paper.class_id),
    supabaseAdmin.from("exam_attendance").select("student_id, status, marked_at").eq("exam_subject_id", id),
  ]);
  const students = (studs.data || []).filter((s: any) => s.is_active !== false);
  students.sort((a: any, b: any) => String(a.roll_no).localeCompare(String(b.roll_no), undefined, { numeric: true }));
  const attBy: Record<string, any> = {};
  (att.data || []).forEach((a: any) => (attBy[a.student_id] = a));

  const exam: any = (paper as any).exams;
  const owing = exam?.block_slip_unpaid ? await examFeeBlocked(exam, students.map((s: any) => s.id)) : {};

  const list = students.map((s: any) => ({
    id: s.id,
    roll_no: s.roll_no,
    full_name: s.full_name,
    status: attBy[s.id]?.status || null,
    marked_at: attBy[s.id]?.marked_at || null,
    fee_due: owing[s.id] || 0,
  }));
  return NextResponse.json({
    paper: {
      id: paper.id,
      exam_name: exam?.name || "",
      subject: (paper as any).subjects?.name || "",
      class_label: classLabelOf((paper as any).classes),
      exam_date: paper.exam_date,
      start_time: paper.start_time,
      end_time: paper.end_time,
      room: paper.room || "",
      max_marks: paper.max_marks,
    },
    students: list,
    counts: { total: list.length, present: list.filter((s) => s.status === "present").length, absent: list.filter((s) => s.status === "absent").length },
  });
}
