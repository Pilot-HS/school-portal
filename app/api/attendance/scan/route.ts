import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { canAccessClass, noAccessResponse, todayInSchool } from "@/lib/teacherAccess";
import { holidayOn } from "@/lib/holidays";
import { getSetting } from "@/lib/settings";
import { isSunday } from "@/lib/attendanceStats";
import { classLabelOf } from "@/lib/examServer";
import { timeToMinutes } from "@/lib/examHelpers";

// Marks a student present (or late, after the "late after" time) for TODAY from a scanned QR code.
// body: { token, class_id? }  A teacher must give the class being scanned; an admin may scan every class (gate mode).
export async function POST(request: Request) {
  const auth = await requireRole(request, ["teacher", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  const token = String(body.token || "").trim();
  const classId = body.class_id ? String(body.class_id) : "";
  if (!/^[A-Za-z0-9]{16,64}$/.test(token)) return NextResponse.json({ error: "This is not a student QR code." }, { status: 400 });
  if (auth.role === "teacher" && !classId) return NextResponse.json({ error: "Choose the class first." }, { status: 400 });

  const { data: student } = await supabaseAdmin
    .from("students")
    .select("id, full_name, roll_no, class_id, is_active, classes(name, grade, section)")
    .eq("qr_token", token)
    .maybeSingle();
  if (!student) return NextResponse.json({ error: "No student matches this QR code." }, { status: 404 });

  const info = { id: student.id, full_name: student.full_name, roll_no: student.roll_no, class_label: classLabelOf((student as any).classes) };
  if (student.is_active === false) return NextResponse.json({ error: `${student.full_name} is not an active student.`, student: info }, { status: 400 });
  if (classId && String(student.class_id) !== classId) {
    return NextResponse.json({ error: `${student.full_name} is in Class ${info.class_label}, not in the class you are scanning.`, wrong_class: true, student: info }, { status: 400 });
  }
  if (!(await canAccessClass(auth, student.class_id))) return noAccessResponse();

  const today = todayInSchool();
  if (isSunday(today)) return NextResponse.json({ error: "Today is a Sunday, so there is no attendance to mark." }, { status: 400 });
  const holiday = await holidayOn(today, String(student.class_id));
  if (holiday) return NextResponse.json({ error: `Today is a holiday (${holiday}).` }, { status: 400 });

  // after the "late after" time a scan counts as Late
  const lateAfter = timeToMinutes(await getSetting("attendance_late_after", ""));
  const nowDate = new Date(Date.now() + 5 * 3600 * 1000);
  const nowMinutes = nowDate.getUTCHours() * 60 + nowDate.getUTCMinutes();
  const status = lateAfter !== null && nowMinutes > lateAfter ? "late" : "present";

  const { data: existing } = await supabaseAdmin.from("attendance").select("id, status").eq("student_id", student.id).eq("date", today).maybeSingle();
  if (existing && existing.status !== "absent") {
    return NextResponse.json({ success: true, already: true, status: existing.status, student: info });
  }

  let markedBy: string | null = null;
  if (auth.role === "teacher") {
    const { data: t } = await supabaseAdmin.from("teachers").select("id").eq("profile_id", auth.userId).maybeSingle();
    markedBy = t?.id || null;
  }

  const { error } = existing
    ? await supabaseAdmin.from("attendance").update({ status, ...(markedBy ? { marked_by: markedBy } : {}) }).eq("id", existing.id)
    : await supabaseAdmin.from("attendance").insert({ student_id: student.id, date: today, status, marked_by: markedBy });
  if (error) {
    const lateHelp = "The Late status needs a one-time database update. Ask the admin to run setup-database.sql in Supabase.";
    return NextResponse.json({ error: /invalid input value|violates check constraint|enum/i.test(error.message) && status === "late" ? lateHelp : error.message }, { status: 400 });
  }
  return NextResponse.json({ success: true, already: false, status, student: info });
}
