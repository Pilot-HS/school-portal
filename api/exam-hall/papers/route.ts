import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { classLabelOf } from "@/lib/examServer";
import { dayName } from "@/lib/examHelpers";

// The exams that have dated papers, and (when exam_id is given) the papers of that exam.
export async function GET(request: Request) {
  const auth = await requireRole(request, ["teacher", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const examId = new URL(request.url).searchParams.get("exam_id");

  const { data: dated, error } = await supabaseAdmin.from("exam_subjects").select("exam_id").not("exam_date", "is", null);
  if (error) return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });
  const ids = Array.from(new Set((dated || []).map((r: any) => r.exam_id)));
  const { data: exams } = ids.length ? await supabaseAdmin.from("exams").select("id, name, term, start_date").in("id", ids).order("created_at", { ascending: false }) : { data: [] as any[] };

  let papers: any[] = [];
  if (examId) {
    const { data } = await supabaseAdmin
      .from("exam_subjects")
      .select("id, class_id, exam_date, start_time, end_time, room, classes(name, grade, section), subjects(name)")
      .eq("exam_id", examId)
      .not("exam_date", "is", null)
      .order("exam_date")
      .order("start_time");
    papers = (data || []).map((r: any) => ({
      id: r.id,
      class_id: r.class_id,
      class_label: classLabelOf(r.classes),
      subject: r.subjects?.name || "",
      exam_date: r.exam_date,
      day: dayName(r.exam_date),
      start_time: r.start_time,
      end_time: r.end_time,
      room: r.room || "",
    }));
  }
  return NextResponse.json({ exams: exams || [], papers });
}
