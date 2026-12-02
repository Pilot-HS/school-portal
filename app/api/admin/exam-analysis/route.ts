import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { classLabelOf, classStandings, getPassPercentage } from "@/lib/examServer";

// Result analysis for one exam: pass %, averages, top three and weak students, class by class.
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const p = new URL(request.url).searchParams;
  const examId = p.get("exam_id");
  const onlyClass = p.get("class_id");
  if (!examId) return NextResponse.json({ error: "Choose an exam." }, { status: 400 });

  const { data: exam } = await supabaseAdmin.from("exams").select("id, name, term").eq("id", examId).maybeSingle();
  if (!exam) return NextResponse.json({ error: "Exam not found." }, { status: 404 });

  let pq = supabaseAdmin.from("exam_subjects").select("class_id, classes(name, grade, section)").eq("exam_id", examId);
  if (onlyClass) pq = pq.eq("class_id", onlyClass);
  const { data: papers } = await pq;
  const classes = new Map<string, any>();
  (papers || []).forEach((r: any) => classes.set(String(r.class_id), r.classes));

  const passPct = await getPassPercentage();
  const weakLine = Math.max(passPct, 40);
  const out: any[] = [];

  for (const [classId, cls] of Array.from(classes.entries())) {
    const { data: studs } = await supabaseAdmin.from("students").select("id, full_name, roll_no, is_active").eq("class_id", classId);
    const active = (studs || []).filter((s: any) => s.is_active !== false);
    const ids = active.map((s: any) => s.id);
    const nameOf: Record<string, any> = {};
    active.forEach((s: any) => (nameOf[s.id] = s));

    const standings = await classStandings(examId, classId, passPct);
    const rows = ids.length
      ? await fetchAllRows((from, to) => supabaseAdmin.from("exam_results").select("student_id, subject, marks_obtained, total_marks, result_status").eq("exam_id", examId).in("student_id", ids).range(from, to))
      : [];

    const list = Array.from(standings.values()).sort((a, b) => a.rank - b.rank);
    const pass = list.filter((s) => s.result === "PASS").length;

    // subject-wise
    const subj: Record<string, { sum: number; n: number; pass: number; absent: number }> = {};
    rows.forEach((r) => {
      const st = r.result_status || "present";
      const s = (subj[r.subject] = subj[r.subject] || { sum: 0, n: 0, pass: 0, absent: 0 });
      if (st === "absent") { s.absent++; s.n++; return; }
      if (st !== "present") return;
      const tm = Number(r.total_marks || 0);
      if (tm <= 0) return;
      const pct = (Number(r.marks_obtained || 0) / tm) * 100;
      s.sum += pct; s.n++;
      if (pct >= passPct) s.pass++;
    });

    out.push({
      class_id: classId,
      class_label: classLabelOf(cls),
      students: active.length,
      with_results: list.length,
      pass,
      fail: list.length - pass,
      pass_percent: list.length ? Math.round((pass / list.length) * 100) : null,
      average: list.length ? Math.round((list.reduce((a, s) => a + s.pct, 0) / list.length) * 10) / 10 : null,
      highest: list.length ? Math.round(list[0].pct * 10) / 10 : null,
      lowest: list.length ? Math.round(list[list.length - 1].pct * 10) / 10 : null,
      top: list.slice(0, 3).map((s) => ({ rank: s.rank, name: nameOf[s.student_id]?.full_name || "", roll_no: nameOf[s.student_id]?.roll_no || "", total: s.total, max: s.max, pct: Math.round(s.pct * 10) / 10 })),
      weak: list
        .filter((s) => s.result === "FAIL" || s.pct < weakLine)
        .reverse()
        .map((s) => ({ name: nameOf[s.student_id]?.full_name || "", roll_no: nameOf[s.student_id]?.roll_no || "", pct: Math.round(s.pct * 10) / 10, failed: s.failed })),
      subjects: Object.keys(subj)
        .sort()
        .map((name) => ({ name, average: subj[name].n ? Math.round((subj[name].sum / Math.max(1, subj[name].n - subj[name].absent)) * 10) / 10 : null, pass_percent: subj[name].n ? Math.round((subj[name].pass / subj[name].n) * 100) : null, absent: subj[name].absent })),
    });
  }
  out.sort((a, b) => a.class_label.localeCompare(b.class_label, undefined, { numeric: true }));
  return NextResponse.json({ exam, pass_percentage: passPct, weak_line: weakLine, classes: out });
}
