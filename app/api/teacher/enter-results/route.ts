import { NextResponse } from "next/server";
import { logAudit } from "@/lib/audit";
import { supabaseAdmin, requireRole } from "@/lib/roleAuth";
import { canAccessClass, getAllowedClassIds, noAccessResponse } from "@/lib/teacherAccess";
import { teacherMayEnterMarks } from "@/lib/examServer";

const STATUSES = ["present", "absent", "medical", "withdrawn"];

export async function POST(request: Request) {
  const auth = await requireRole(request, ["teacher", "admin"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json();
  const { exam_id, class_id, subject_id, records } = body;

  if (!exam_id || !class_id || !subject_id || !Array.isArray(records) || records.length === 0) {
    return NextResponse.json({ error: "Exam, class, subject, and at least one student are required" }, { status: 400 });
  }

  if (!(await canAccessClass(auth, class_id))) return noAccessResponse();

  const [{ data: exam }, { data: subject }, { data: examSubject }] = await Promise.all([
    supabaseAdmin.from("exams").select("*").eq("id", exam_id).single(),
    supabaseAdmin.from("subjects").select("*").eq("id", subject_id).single(),
    supabaseAdmin.from("exam_subjects").select("*").eq("exam_id", exam_id).eq("class_id", class_id).eq("subject_id", subject_id).single(),
  ]);

  if (!exam || !subject || !examSubject) {
    return NextResponse.json({ error: "This subject isn't scheduled for this exam and class. Check Exam Scheduling first." }, { status: 400 });
  }

  // Once the admin locks or publishes a formal exam, only the admin can still change marks
  if (auth.role === "teacher" && !teacherMayEnterMarks(exam)) {
    return NextResponse.json({ error: "The marks of this exam are locked. Ask the admin if something needs to be corrected." }, { status: 403 });
  }

  const totalMarks = examSubject.max_marks;

  // Absent / medical leave / withdrawn students get 0 marks and a flag
  const normalized = records.map((r: any) => {
    const st = STATUSES.includes(r.result_status) ? r.result_status : "present";
    return { ...r, result_status: st, marks_obtained: st === "present" ? r.marks_obtained : 0 };
  });

  const invalidRecord = normalized.find(
    (r: any) =>
      r.marks_obtained === null ||
      r.marks_obtained === undefined ||
      !Number.isFinite(Number(r.marks_obtained)) ||
      Number(r.marks_obtained) < 0 ||
      Number(r.marks_obtained) > Number(totalMarks)
  );
  if (invalidRecord) {
    return NextResponse.json({ error: `One or more marks are invalid — each score must be between 0 and ${totalMarks}.` }, { status: 400 });
  }

  // Only accept students who really belong to this class
  const { data: classStudents } = await supabaseAdmin.from("students").select("id, full_name").eq("class_id", class_id);
  const allowed = new Set((classStudents || []).map((s: any) => s.id));
  const nameOf: Record<string, string> = {};
  (classStudents || []).forEach((s: any) => {
    nameOf[s.id] = s.full_name;
  });
  const cleanRecords = normalized.filter((r: any) => allowed.has(r.student_id));
  if (cleanRecords.length === 0) {
    return NextResponse.json({ error: "None of these students belong to the selected class." }, { status: 400 });
  }

  const studentIds = cleanRecords.map((r: any) => r.student_id);

  // Update marks that already exist, insert the new ones. Nothing is deleted,
  // so a failed save can never wipe out marks that were saved before.
  const { data: existing } = await supabaseAdmin
    .from("exam_results")
    .select("id, student_id, marks_obtained")
    .eq("exam_id", exam_id)
    .eq("subject_id", subject_id)
    .in("student_id", studentIds);
  const existingByStudent: Record<string, string> = {};
  const oldMarks: Record<string, number> = {};
  (existing || []).forEach((e: any) => {
    existingByStudent[e.student_id] = e.id;
    oldMarks[e.student_id] = Number(e.marks_obtained);
  });

  const toUpdate = cleanRecords.filter((r: any) => existingByStudent[r.student_id]);
  const toInsert = cleanRecords
    .filter((r: any) => !existingByStudent[r.student_id])
    .map((r: any) => ({
      student_id: r.student_id,
      subject: subject.name,
      exam_name: exam.name,
      marks_obtained: Number(r.marks_obtained),
      total_marks: totalMarks,
      term: exam.term || null,
      exam_id,
      subject_id,
      result_status: r.result_status,
    }));

  // If the exam-system database script has not been run yet, the result_status column is missing:
  // in that case save the marks without it so teachers can keep working.
  let withStatus = true;
  const runUpdates = () =>
    Promise.all(
      toUpdate.map((r: any) =>
        supabaseAdmin
          .from("exam_results")
          .update(withStatus ? { marks_obtained: Number(r.marks_obtained), total_marks: totalMarks, result_status: r.result_status } : { marks_obtained: Number(r.marks_obtained), total_marks: totalMarks })
          .eq("id", existingByStudent[r.student_id])
      )
    );

  let updateResults = await runUpdates();
  let updateError = updateResults.find((u) => u.error);
  if (updateError?.error && /result_status/.test(updateError.error.message)) {
    withStatus = false;
    updateResults = await runUpdates();
    updateError = updateResults.find((u) => u.error);
  }
  if (updateError?.error) {
    return NextResponse.json({ error: updateError.error.message }, { status: 400 });
  }

  if (toInsert.length > 0) {
    let { error } = await supabaseAdmin.from("exam_results").insert(withStatus ? toInsert : toInsert.map(({ result_status, ...rest }: any) => rest));
    if (error && /result_status/.test(error.message)) {
      withStatus = false;
      ({ error } = await supabaseAdmin.from("exam_results").insert(toInsert.map(({ result_status, ...rest }: any) => rest)));
    }
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
  }

  const changed = cleanRecords
    .filter((r: any) => existingByStudent[r.student_id] && oldMarks[r.student_id] !== Number(r.marks_obtained))
    .map((r: any) => ({ student: nameOf[r.student_id] || r.student_id, from: oldMarks[r.student_id], to: Number(r.marks_obtained) }));
  await logAudit(
    auth.userId,
    "marks",
    `${changed.length > 0 ? "Changed" : "Entered"} marks: ${exam.name} · ${subject.name} (${cleanRecords.length} students${changed.length ? `, ${changed.length} changed` : ""})`,
    { exam_id, subject_id, class_id, saved: cleanRecords.length, new: toInsert.length, changed: changed.slice(0, 40) }
  );

  return NextResponse.json({ success: true, count: cleanRecords.length });
}
