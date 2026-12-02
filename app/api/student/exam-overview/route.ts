import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { canAccessClass, noAccessResponse } from "@/lib/teacherAccess";
import { ownsStudent } from "@/lib/examServer";
import { buildExamOverview, buildFeeOverview, buildSchedule } from "@/lib/studentRecord";

// Results with class position, fees with receipts and the upcoming exam schedule of one student.
// A student or parent only gets published results of their own child.
export async function GET(request: Request) {
  const auth = await requireRole(request, ["student", "parent", "teacher", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const studentId = new URL(request.url).searchParams.get("student_id");
  if (!studentId) return NextResponse.json({ error: "Student not found." }, { status: 400 });

  const { data: student } = await supabaseAdmin.from("students").select("id, class_id, profile_id, parent_profile_id").eq("id", studentId).maybeSingle();
  if (!student) return NextResponse.json({ error: "Student not found." }, { status: 404 });
  const isOwner = ownsStudent(auth, student);
  if ((auth.role === "student" || auth.role === "parent") && !isOwner) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  if (auth.role === "teacher" && !(await canAccessClass(auth, student.class_id))) return noAccessResponse();

  const staff = auth.role === "admin" || auth.role === "teacher";
  const [exams, fees, schedule] = await Promise.all([
    buildExamOverview(student.id, student.class_id, staff),
    buildFeeOverview(student.id),
    buildSchedule(student.class_id),
  ]);
  return NextResponse.json({ ...exams, ...fees, schedule });
}
