import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/roleAuth";
import { getSchool } from "@/lib/school";
import { fetchAllRows } from "@/lib/fetchAll";
import { classStandings, getPassPercentage, isPublished, signExam } from "@/lib/examServer";

// PUBLIC: anyone who scans the QR printed on a report card can check that the card is genuine.
// It only shows name, class, exam, total marks and class position, never subject-wise marks.
// ?token=<student code>&e=<examId8>.<sig10>,<examId8>.<sig10>
export async function GET(request: Request) {
  const p = new URL(request.url).searchParams;
  const token = (p.get("token") || "").trim();
  const e = (p.get("e") || "").trim();
  if (!/^[A-Za-z0-9]{16,64}$/.test(token) || !e) return NextResponse.json({ valid: false, error: "This code is not valid." }, { status: 400 });

  const { data: student } = await supabaseAdmin.from("students").select("id, full_name, roll_no, class_id, classes(name, grade, section)").eq("qr_token", token).maybeSingle();
  if (!student) return NextResponse.json({ valid: false, error: "No student matches this code." }, { status: 404 });

  const pairs = e.split(",").map((x) => x.split(".")).filter((x) => x.length === 2 && /^[0-9a-f]{8}$/i.test(x[0]) && /^[0-9a-f]{10}$/i.test(x[1])).slice(0, 12);
  if (pairs.length === 0) return NextResponse.json({ valid: false, error: "This code is not valid." }, { status: 400 });

  const results = await fetchAllRows((from, to) =>
    supabaseAdmin.from("exam_results").select("exam_id, subject, subject_id, marks_obtained, total_marks, result_status").eq("student_id", student.id).not("exam_id", "is", null).range(from, to)
  );
  const byExam: Record<string, any[]> = {};
  results.forEach((r) => (byExam[String(r.exam_id)] = byExam[String(r.exam_id)] || []).push(r));

  const examIds = Object.keys(byExam);
  const { data: exams } = examIds.length ? await supabaseAdmin.from("exams").select("*").in("id", examIds) : { data: [] as any[] };
  const passPct = await getPassPercentage();
  const className = student.classes ? (student.classes as any).name || [(student.classes as any).grade, (student.classes as any).section].filter(Boolean).join("-") : "";

  const checks: any[] = [];
  for (const [id8, sig] of pairs) {
    const exam = (exams || []).find((x: any) => String(x.id).toLowerCase().startsWith(id8.toLowerCase()));
    if (!exam || !isPublished(exam)) {
      checks.push({ exam: exam?.name || "Unknown exam", genuine: false, reason: "No published result found for this exam." });
      continue;
    }
    const rows = byExam[String(exam.id)] || [];
    const expected = signExam(student.id, String(exam.id), rows);
    const genuine = expected === sig.toLowerCase();
    let info: any = {};
    if (genuine && student.class_id) {
      const st = (await classStandings(String(exam.id), String(student.class_id), passPct)).get(student.id);
      if (st) info = { total: st.total, max: st.max, pct: Math.round(st.pct * 10) / 10, rank: st.rank, of: st.of, result: st.result };
    }
    checks.push({ exam: exam.name, term: exam.term || null, genuine, ...info, reason: genuine ? "" : "The marks on this card do not match the school record." });
  }

  return NextResponse.json({
    valid: true,
    school: (await getSchool()).name,
    student: { full_name: student.full_name, roll_no: student.roll_no, class_name: className },
    all_genuine: checks.length > 0 && checks.every((c) => c.genuine),
    checks,
  });
}
