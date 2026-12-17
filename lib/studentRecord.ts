import { supabaseAdmin } from "@/lib/roleAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { classStandings, getPassPercentage, isPublished, examStatus, paymentTotals } from "@/lib/examServer";
import { dayName, feeBalance } from "@/lib/examHelpers";
import { todayInSchool } from "@/lib/teacherAccess";

// Builders shared by the student/parent portal and the QR scan page.

export async function buildExamOverview(studentId: string, classId: string | null, includeUnpublished: boolean) {
  const results = await fetchAllRows((from, to) =>
    supabaseAdmin
      .from("exam_results")
      .select("id, exam_id, exam_name, term, subject, subject_id, marks_obtained, total_marks, result_status")
      .eq("student_id", studentId)
      .range(from, to)
  );
  const examIds = Array.from(new Set(results.map((r) => r.exam_id).filter(Boolean)));
  const { data: exams } = examIds.length ? await supabaseAdmin.from("exams").select("*").in("id", examIds) : { data: [] as any[] };
  const examBy: Record<string, any> = {};
  (exams || []).forEach((e: any) => (examBy[String(e.id)] = e));

  // re-check requests for these results (table may not exist before the setup script is run)
  const recheckBy: Record<string, any> = {};
  try {
    const { data } = await supabaseAdmin.from("recheck_requests").select("exam_result_id, status, new_marks, old_marks, admin_note, created_at").eq("student_id", studentId).order("created_at");
    (data || []).forEach((r: any) => (recheckBy[String(r.exam_result_id)] = r));
  } catch {
    /* ignore */
  }

  const groups = new Map<string, { exam: any | null; rows: any[]; key: string }>();
  results.forEach((r) => {
    const exam = r.exam_id ? examBy[String(r.exam_id)] : null;
    const key = r.exam_id ? String(r.exam_id) : `legacy:${r.exam_name}|${r.term || ""}`;
    if (!groups.has(key)) groups.set(key, { exam, rows: [], key });
    groups.get(key)!.rows.push(r);
  });

  const passPct = await getPassPercentage();
  const out: any[] = [];
  const visible = Array.from(groups.values()).filter((g) => !g.exam || isPublished(g.exam) || includeUnpublished);
  // all class rankings are worked out at the same time
  const standings = await Promise.all(
    visible.map((g) => (g.exam && classId ? classStandings(String(g.exam.id), String(classId), passPct).then((m) => m.get(studentId) || null) : Promise.resolve(null)))
  );
  visible.forEach((g, i) => {
    const first = g.rows[0];
    const standing: any = standings[i];
    out.push({
      exam_id: g.exam ? g.exam.id : null,
      name: g.exam?.name || first.exam_name || "Exam",
      term: g.exam?.term || first.term || null,
      status: g.exam ? examStatus(g.exam) : "published",
      date: g.exam?.start_date || null,
      created_at: g.exam?.created_at || null,
      rows: g.rows
        .map((r) => ({
          id: r.id,
          subject: r.subject,
          marks_obtained: Number(r.marks_obtained || 0),
          total_marks: Number(r.total_marks || 0),
          result_status: r.result_status || "present",
          recheck: recheckBy[String(r.id)] || null,
        }))
        .sort((a, b) => a.subject.localeCompare(b.subject)),
      standing: standing
        ? { total: standing.total, max: standing.max, pct: standing.pct, rank: standing.rank, of: standing.of, result: standing.result, failed: standing.failed }
        : null,
    });
  });
  out.sort((a, b) => String(b.created_at || b.date || "").localeCompare(String(a.created_at || a.date || "")));
  return { pass_percentage: passPct, exams: out };
}

export async function buildFeeOverview(studentId: string) {
  const { data: fees } = await supabaseAdmin.from("fees").select("*").eq("student_id", studentId);
  const list = fees || [];
  const paid = await paymentTotals(list.map((f: any) => String(f.id)));
  let payments: any[] = [];
  if (list.length) {
    try {
      const { data } = await supabaseAdmin.from("fee_payments").select("id, fee_id, amount, paid_on, method, receipt_no").in("fee_id", list.map((f: any) => String(f.id))).order("created_at");
      payments = data || [];
    } catch {
      /* ignore */
    }
  }
  const rows = list.map((f: any) => {
    const p = paid[String(f.id)] || 0;
    return {
      id: f.id,
      charge_name: f.charge_name,
      amount: Number(f.amount || 0),
      discount: Number(f.discount || 0),
      discount_reason: f.discount_reason || "",
      status: f.status,
      due_date: f.due_date || null,
      paid: f.status === "paid" ? Math.max(p, Math.max(0, Number(f.amount || 0) - Number(f.discount || 0))) : p,
      balance: feeBalance(f, p),
      payments: payments.filter((x) => String(x.fee_id) === String(f.id)),
    };
  });
  return { fees: rows, total_due: rows.reduce((a, r) => a + r.balance, 0) };
}

// Upcoming papers of this class, grouped by exam.
export async function buildSchedule(classId: string | null) {
  if (!classId) return [];
  const { data } = await supabaseAdmin
    .from("exam_subjects")
    .select("id, exam_id, exam_date, start_time, end_time, room, subjects(name), exams(name, term, block_slip_unpaid)")
    .eq("class_id", classId)
    .not("exam_date", "is", null)
    .gte("exam_date", todayInSchool())
    .order("exam_date")
    .order("start_time");
  const by = new Map<string, any>();
  (data || []).forEach((r: any) => {
    const k = String(r.exam_id);
    if (!by.has(k)) by.set(k, { exam_id: r.exam_id, exam_name: r.exams?.name || "Exam", term: r.exams?.term || null, papers: [] });
    by.get(k).papers.push({ id: r.id, subject: r.subjects?.name || "", exam_date: r.exam_date, day: dayName(r.exam_date), start_time: r.start_time, end_time: r.end_time, room: r.room || "" });
  });
  return Array.from(by.values());
}
