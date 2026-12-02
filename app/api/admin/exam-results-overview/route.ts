import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { classLabelOf, examStatus } from "@/lib/examServer";

// For every formal exam: its status and how many marks have been entered paper by paper.
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { data: exams } = await supabaseAdmin.from("exams").select("*").order("created_at", { ascending: false });
  const formal = (exams || []).filter((e: any) => e.is_formal);
  if (formal.length === 0) return NextResponse.json({ exams: [] });
  const ids = formal.map((e: any) => e.id);

  const [papersRes, studs] = await Promise.all([
    supabaseAdmin.from("exam_subjects").select("id, exam_id, class_id, subject_id, max_marks, exam_date, classes(name, grade, section), subjects(name)").in("exam_id", ids),
    supabaseAdmin.from("students").select("id, class_id, is_active"),
  ]);
  const papers = papersRes.data || [];
  const active = (studs.data || []).filter((s: any) => s.is_active !== false);
  const classOf: Record<string, string> = {};
  const classCount: Record<string, number> = {};
  active.forEach((s: any) => {
    classOf[s.id] = String(s.class_id);
    classCount[String(s.class_id)] = (classCount[String(s.class_id)] || 0) + 1;
  });

  const results = await fetchAllRows((from, to) => supabaseAdmin.from("exam_results").select("exam_id, subject_id, student_id").in("exam_id", ids).range(from, to));
  const entered: Record<string, number> = {};
  results.forEach((r) => {
    const cls = classOf[r.student_id];
    if (!cls) return;
    const key = `${r.exam_id}|${cls}|${r.subject_id}`;
    entered[key] = (entered[key] || 0) + 1;
  });

  return NextResponse.json({
    exams: formal.map((e: any) => ({
      id: e.id,
      name: e.name,
      term: e.term,
      status: examStatus(e),
      papers: papers
        .filter((p: any) => String(p.exam_id) === String(e.id))
        .map((p: any) => ({
          id: p.id,
          class_label: classLabelOf(p.classes),
          subject: p.subjects?.name || "",
          exam_date: p.exam_date,
          entered: entered[`${p.exam_id}|${p.class_id}|${p.subject_id}`] || 0,
          expected: classCount[String(p.class_id)] || 0,
        }))
        .sort((a: any, b: any) => a.class_label.localeCompare(b.class_label, undefined, { numeric: true }) || a.subject.localeCompare(b.subject)),
    })),
  });
}
