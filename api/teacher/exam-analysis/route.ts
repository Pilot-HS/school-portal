import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { getAllowedClassIds } from "@/lib/teacherAccess";
import { buildExamAnalysis } from "@/lib/examAnalysis";

// Result analysis for a teacher: only the classes they can access.
// Without exam_id it lists the exams that have papers in those classes.
export async function GET(request: Request) {
  const auth = await requireRole(request, ["teacher", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const examId = new URL(request.url).searchParams.get("exam_id");

  const allowed = auth.role === "admin" ? null : (await getAllowedClassIds(auth.userId)).classIds;
  if (allowed && allowed.length === 0) return examId ? NextResponse.json({ exam: { name: "" }, pass_percentage: 33, weak_line: 40, classes: [] }) : NextResponse.json({ exams: [] });

  if (!examId) {
    let q = supabaseAdmin.from("exam_subjects").select("exam_id");
    if (allowed) q = q.in("class_id", allowed);
    const { data } = await q;
    const ids = Array.from(new Set((data || []).map((r: any) => r.exam_id)));
    const { data: exams } = ids.length ? await supabaseAdmin.from("exams").select("id, name, term").in("id", ids).order("created_at", { ascending: false }) : { data: [] as any[] };
    return NextResponse.json({ exams: exams || [] });
  }

  const result = await buildExamAnalysis(examId, null, allowed);
  if (!result) return NextResponse.json({ error: "Exam not found." }, { status: 404 });
  return NextResponse.json(result);
}
