import { createHmac } from "crypto";
import { supabaseAdmin } from "@/lib/roleAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { getSetting } from "@/lib/settings";
import { timesOverlap, fmtTimeRange, fmtDate } from "@/lib/examHelpers";

// ---------- Settings ----------
export async function getPassPercentage(): Promise<number> {
  const v = parseInt(await getSetting("pass_percentage", "33"), 10);
  return Number.isFinite(v) ? Math.max(1, Math.min(100, v)) : 33;
}

// ---------- Who is calling (login optional) ----------
export async function optionalAuth(request: Request): Promise<{ userId: string; role: string } | null> {
  const token = request.headers.get("authorization")?.replace("Bearer ", "");
  if (!token) return null;
  const { data } = await supabaseAdmin.auth.getUser(token);
  if (!data?.user) return null;
  const { data: profile } = await supabaseAdmin.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
  if (!profile) return null;
  return { userId: data.user.id, role: profile.role };
}

// Does this student belong to the logged-in student/parent?
export function ownsStudent(auth: { userId: string; role: string }, student: any): boolean {
  if (auth.role === "student") return student?.profile_id === auth.userId;
  if (auth.role === "parent") return student?.parent_profile_id === auth.userId;
  return false;
}

// ---------- Result status of an exam ----------
// Old exams (and class tests made by teachers) have no status and count as published.
export const examStatus = (exam: any): "open" | "locked" | "published" => (exam?.results_status as any) || "published";
export const isPublished = (exam: any) => examStatus(exam) === "published";

// Can a teacher still change marks of this exam?
export function teacherMayEnterMarks(exam: any): boolean {
  const s = examStatus(exam);
  if (s === "open") return true;
  if (s === "locked") return false;
  return !exam?.is_formal; // published formal exams are closed to teachers; class tests stay open
}

// ---------- Ranking ----------
export type Standing = {
  student_id: string;
  total: number;
  max: number;
  pct: number;
  rank: number;
  of: number;
  result: "PASS" | "FAIL";
  failed: string[];
  absent: number;
  excused: number;
};

// Works out the marks, percentage, class position and pass/fail of every active student of a class for one exam.
// Medical-leave and withdrawn papers are left out of the totals; an absent paper counts as zero and as a fail.
export async function classStandings(examId: string, classId: string, passPct: number): Promise<Map<string, Standing>> {
  const { data: studs } = await supabaseAdmin.from("students").select("id, is_active").eq("class_id", classId);
  const ids = (studs || []).filter((s: any) => s.is_active !== false).map((s: any) => s.id);
  const out = new Map<string, Standing>();
  if (ids.length === 0) return out;

  const rows = await fetchAllRows((from, to) =>
    supabaseAdmin.from("exam_results").select("student_id, subject, marks_obtained, total_marks, result_status").eq("exam_id", examId).in("student_id", ids).range(from, to)
  );

  const by: Record<string, any[]> = {};
  rows.forEach((r) => (by[r.student_id] = by[r.student_id] || []).push(r));

  const list: Standing[] = [];
  Object.keys(by).forEach((sid) => {
    let total = 0, max = 0, absent = 0, excused = 0;
    const failed: string[] = [];
    by[sid].forEach((r) => {
      const st = r.result_status || "present";
      const got = Number(r.marks_obtained || 0);
      const tm = Number(r.total_marks || 0);
      if (st === "medical" || st === "withdrawn") { excused++; return; }
      total += st === "absent" ? 0 : got;
      max += tm;
      if (st === "absent") { absent++; failed.push(r.subject); }
      else if (tm > 0 && (got / tm) * 100 < passPct) failed.push(r.subject);
    });
    if (max <= 0) return;
    list.push({ student_id: sid, total, max, pct: (total / max) * 100, rank: 0, of: 0, result: failed.length ? "FAIL" : "PASS", failed, absent, excused });
  });

  list.sort((a, b) => b.pct - a.pct || b.total - a.total);
  list.forEach((s, i) => {
    s.of = list.length;
    s.rank = i > 0 && Math.abs(list[i - 1].pct - s.pct) < 1e-9 ? list[i - 1].rank : i + 1;
    out.set(s.student_id, s);
  });
  return out;
}

// ---------- Report-card signature (tamper-proof QR) ----------
const secret = () => process.env.REPORT_SIGNING_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "gbhs-report";

export function signExam(
  studentId: string,
  examId: string,
  rows: { subject_id?: string | null; subject: string; marks_obtained: any; total_marks: any; result_status?: string | null }[]
): string {
  const body = rows
    .map((r) => `${r.subject_id || r.subject}:${Number(r.marks_obtained || 0)}/${Number(r.total_marks || 0)}:${r.result_status || "present"}`)
    .sort()
    .join(";");
  return createHmac("sha256", secret()).update(`${studentId}|${examId}|${body}`).digest("hex").slice(0, 10);
}

// ---------- Fees ----------
// Sum of payments for a list of fee ids: { feeId: totalPaid }
export async function paymentTotals(feeIds: string[]): Promise<Record<string, number>> {
  const totals: Record<string, number> = {};
  if (feeIds.length === 0) return totals;
  try {
    const rows = await fetchAllRows((from, to) => supabaseAdmin.from("fee_payments").select("fee_id, amount").in("fee_id", feeIds).range(from, to));
    rows.forEach((r) => (totals[String(r.fee_id)] = (totals[String(r.fee_id)] || 0) + Number(r.amount || 0)));
  } catch {
    /* table missing: treat as no payments */
  }
  return totals;
}

// Is a student blocked from getting this exam's slip because the exam fee is unpaid?
export async function examFeeBlocked(exam: any, studentIds: string[]): Promise<Record<string, number>> {
  // returns { studentId: balance } for students with a balance; empty when the exam does not block slips
  const result: Record<string, number> = {};
  if (!exam?.id || studentIds.length === 0) return result;
  let fees: any[] = [];
  try {
    fees = await fetchAllRows((from, to) =>
      supabaseAdmin.from("fees").select("id, student_id, amount, discount, status").eq("exam_id", exam.id).in("student_id", studentIds).range(from, to)
    );
  } catch {
    return result;
  }
  const paid = await paymentTotals(fees.map((f) => f.id));
  fees.forEach((f) => {
    const payable = Math.max(0, Number(f.amount || 0) - Number(f.discount || 0));
    const bal = f.status === "paid" ? 0 : Math.max(0, payable - (paid[String(f.id)] || 0));
    if (bal > 0) result[f.student_id] = (result[f.student_id] || 0) + bal;
  });
  return result;
}

export const classLabelOf = (c: any): string => (c ? c.name || [c.grade, c.section].filter(Boolean).join("-") : "");

// ---------- Paper clash check ----------

// hard = a class would have two papers at the same time (not allowed)
// soft = a warning the admin can accept (room already in use by a different paper, date outside the exam period)
export async function paperConflicts(p: {
  exam_id: string;
  class_id: string;
  subject_id: string;
  exam_date: string;
  start_time: string;
  end_time: string;
  room?: string | null;
  ignoreId?: string;
}): Promise<{ hard: string[]; soft: string[] }> {
  const hard: string[] = [];
  const soft: string[] = [];

  const { data: same } = await supabaseAdmin
    .from("exam_subjects")
    .select("id, exam_id, class_id, subject_id, start_time, end_time, room, classes(name, grade, section), subjects(name)")
    .eq("exam_date", p.exam_date);

  (same || []).forEach((r: any) => {
    if (p.ignoreId && r.id === p.ignoreId) return;
    if (!timesOverlap(p.start_time, p.end_time, r.start_time, r.end_time)) return;
    const when = `${fmtDate(p.exam_date)}, ${fmtTimeRange(r.start_time, r.end_time)}`;
    if (String(r.class_id) === String(p.class_id)) {
      hard.push(`Class ${classLabelOf(r.classes)} already has ${r.subjects?.name || "a paper"} on ${when}.`);
    } else if (p.room && r.room && p.room.trim().toLowerCase() === String(r.room).trim().toLowerCase() && String(r.subject_id) !== String(p.subject_id)) {
      soft.push(`Room "${r.room}" is already used by Class ${classLabelOf(r.classes)} (${r.subjects?.name || "paper"}) on ${when}.`);
    }
  });

  const { data: exam } = await supabaseAdmin.from("exams").select("start_date, end_date").eq("id", p.exam_id).maybeSingle();
  if (exam?.start_date && p.exam_date < exam.start_date) soft.push(`This date is before the exam starts (${fmtDate(exam.start_date)}).`);
  if (exam?.end_date && p.exam_date > exam.end_date) soft.push(`This date is after the exam ends (${fmtDate(exam.end_date)}).`);

  return { hard, soft };
}

// Checks the date/time fields of a paper. Returns an error message or null.
export function validatePaperTimes(exam_date: any, start_time: any, end_time: any): string | null {
  if (!exam_date || !/^\d{4}-\d{2}-\d{2}$/.test(String(exam_date))) return "Choose the paper date.";
  if (!start_time || !end_time) return "Choose the start and end time of the paper.";
  const s = String(start_time).slice(0, 5);
  const e = String(end_time).slice(0, 5);
  if (!/^\d{2}:\d{2}$/.test(s) || !/^\d{2}:\d{2}$/.test(e)) return "The time is not valid.";
  if (e <= s) return "The end time must be after the start time.";
  return null;
}
