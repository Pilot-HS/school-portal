import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { canAccessClass, noAccessResponse } from "@/lib/teacherAccess";
import { classLabelOf, examFeeBlocked, ownsStudent } from "@/lib/examServer";
import { dayName } from "@/lib/examHelpers";

// Everything needed to print exam slips (admit cards).
// ?exam_id=...&class_id=...    a whole class (admin, or a teacher of that class)
// ?exam_id=...&student_id=...  one student (a student/parent: only their own)
export async function GET(request: Request) {
  const auth = await requireRole(request, ["admin", "teacher", "student", "parent"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const p = new URL(request.url).searchParams;
  const examId = p.get("exam_id");
  const classId = p.get("class_id");
  const studentId = p.get("student_id");
  if (!examId || (!classId && !studentId)) return NextResponse.json({ error: "Choose an exam and a class or student." }, { status: 400 });

  const { data: exam } = await supabaseAdmin.from("exams").select("*").eq("id", examId).maybeSingle();
  if (!exam) return NextResponse.json({ error: "Exam not found." }, { status: 404 });

  const select = "id, full_name, roll_no, gr_number, house, class_id, qr_token, photo_path, is_active, profile_id, parent_profile_id, classes(name, grade, section)";
  let students: any[] = [];
  if (studentId) {
    const { data } = await supabaseAdmin.from("students").select(select).eq("id", studentId).maybeSingle();
    if (!data) return NextResponse.json({ error: "Student not found." }, { status: 404 });
    if ((auth.role === "student" || auth.role === "parent") && !ownsStudent(auth, data)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
    if (auth.role === "teacher" && !(await canAccessClass(auth, data.class_id))) return noAccessResponse();
    students = [data];
  } else {
    if (auth.role === "student" || auth.role === "parent") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
    if (!(await canAccessClass(auth, classId))) return noAccessResponse();
    const { data, error } = await supabaseAdmin.from("students").select(select).eq("class_id", classId).order("roll_no");
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    students = (data || []).filter((s: any) => s.is_active !== false);
    students.sort((a, b) => String(a.roll_no).localeCompare(String(b.roll_no), undefined, { numeric: true }));
  }

  // Student photos (private storage), shown on the slip
  const photoBy: Record<string, string> = {};
  try {
    const withPhoto = students.filter((s) => s.photo_path);
    if (withPhoto.length) {
      const { data: signed } = await supabaseAdmin.storage.from("admission-documents").createSignedUrls(withPhoto.map((s) => s.photo_path), 3600);
      (signed || []).forEach((x: any, i: number) => {
        if (x?.signedUrl) photoBy[withPhoto[i].id] = x.signedUrl;
      });
    }
  } catch {
    /* slips still work without photos */
  }

  const classIds = Array.from(new Set(students.map((s) => String(s.class_id)).filter(Boolean)));
  const ids = students.map((s) => s.id);

  const [papersRes, year, seatRes] = await Promise.all([
    classIds.length
      ? supabaseAdmin.from("exam_subjects").select("id, class_id, exam_date, start_time, end_time, room, subjects(name)").eq("exam_id", examId).in("class_id", classIds)
      : Promise.resolve({ data: [] as any[] }),
    exam.academic_year_id ? supabaseAdmin.from("academic_years").select("label").eq("id", exam.academic_year_id).maybeSingle() : Promise.resolve({ data: null as any }),
    ids.length ? supabaseAdmin.from("exam_seating").select("student_id, room, seat_no").eq("exam_id", examId).in("student_id", ids) : Promise.resolve({ data: [] as any[] }),
  ]);

  const papersBy: Record<string, any[]> = {};
  (papersRes.data || []).forEach((r: any) => {
    (papersBy[String(r.class_id)] = papersBy[String(r.class_id)] || []).push({
      id: r.id,
      subject: r.subjects?.name || "",
      exam_date: r.exam_date,
      day: dayName(r.exam_date),
      start_time: r.start_time,
      end_time: r.end_time,
      room: r.room || "",
    });
  });
  Object.values(papersBy).forEach((list) =>
    list.sort((a, b) => String(a.exam_date || "9999").localeCompare(String(b.exam_date || "9999")) || String(a.start_time || "").localeCompare(String(b.start_time || "")))
  );

  const seatBy: Record<string, any> = {};
  ((seatRes as any).data || []).forEach((r: any) => (seatBy[r.student_id] = { room: r.room, seat_no: r.seat_no }));

  // Is the exam fee still unpaid?
  const owing = exam.block_slip_unpaid ? await examFeeBlocked(exam, ids) : {};

  const slips = students.map((s) => ({
    student: {
      id: s.id,
      full_name: s.full_name,
      roll_no: s.roll_no,
      gr_number: s.gr_number,
      house: s.house,
      class_id: s.class_id,
      class_label: classLabelOf(s.classes),
      qr_token: s.qr_token || null,
      photo_url: photoBy[s.id] || "",
    },
    papers: papersBy[String(s.class_id)] || [],
    seat: seatBy[s.id] || null,
    blocked: !!owing[s.id],
    balance: owing[s.id] || 0,
  }));

  return NextResponse.json({
    exam: { id: exam.id, name: exam.name, term: exam.term, start_date: exam.start_date, end_date: exam.end_date, block_slip_unpaid: !!exam.block_slip_unpaid },
    year_label: (year as any).data?.label || "",
    slips,
  });
}
