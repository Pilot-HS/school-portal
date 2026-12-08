import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { todayInSchool } from "@/lib/teacherAccess";

// The logged-in teacher's upcoming invigilation duties (an admin sees everyone's).
export async function GET(request: Request) {
  const auth = await requireRole(request, ["teacher", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  let q = supabaseAdmin.from("exam_duties").select("*").gte("duty_date", todayInSchool()).order("duty_date").order("start_time");
  if (auth.role === "teacher") {
    const { data: teacher } = await supabaseAdmin.from("teachers").select("id").eq("profile_id", auth.userId).maybeSingle();
    if (!teacher) return NextResponse.json({ duties: [] });
    q = q.eq("teacher_id", teacher.id);
  }
  const { data, error } = await q;
  if (error) return NextResponse.json({ duties: [] });

  const examIds = Array.from(new Set((data || []).map((d: any) => d.exam_id)));
  const { data: exams } = examIds.length ? await supabaseAdmin.from("exams").select("id, name").in("id", examIds) : { data: [] as any[] };
  const nameOf: Record<string, string> = {};
  (exams || []).forEach((e: any) => (nameOf[String(e.id)] = e.name));
  return NextResponse.json({ duties: (data || []).map((d: any) => ({ ...d, exam_name: nameOf[String(d.exam_id)] || "Exam" })) });
}
