import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { classLabelOf } from "@/lib/examServer";

// All students' exam-fee rows for one exam with discounts, payments and balances.
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const p = new URL(request.url).searchParams;
  const examId = p.get("exam_id");
  const classId = p.get("class_id");
  if (!examId) return NextResponse.json({ error: "Choose an exam." }, { status: 400 });

  const { data: exam } = await supabaseAdmin.from("exams").select("*").eq("id", examId).maybeSingle();
  if (!exam) return NextResponse.json({ error: "Exam not found." }, { status: 404 });

  let fees: any[] = [];
  try {
    fees = await fetchAllRows((from, to) =>
      supabaseAdmin.from("fees").select("id, student_id, amount, discount, discount_reason, status, students(full_name, roll_no, class_id, is_active, classes(name, grade, section))").eq("exam_id", examId).range(from, to)
    );
  } catch (e: any) {
    return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });
  }
  if (classId) fees = fees.filter((f) => String(f.students?.class_id) === String(classId));

  const feeIds = fees.map((f) => f.id);
  let payments: any[] = [];
  if (feeIds.length) {
    for (let i = 0; i < feeIds.length; i += 200) {
      const chunk = feeIds.slice(i, i + 200);
      const part = await fetchAllRows((from, to) =>
        supabaseAdmin.from("fee_payments").select("id, fee_id, amount, paid_on, method, receipt_no, note").in("fee_id", chunk).order("created_at").range(from, to)
      );
      payments.push(...part);
    }
  }
  const payBy: Record<string, any[]> = {};
  payments.forEach((pm) => (payBy[String(pm.fee_id)] = payBy[String(pm.fee_id)] || []).push(pm));

  // parent phone numbers (column exists only after the latest setup script, so ask for it separately)
  const phoneBy: Record<string, string> = {};
  try {
    const sids = Array.from(new Set(fees.map((f) => f.student_id)));
    for (let i = 0; i < sids.length; i += 200) {
      const { data: ph, error: phErr } = await supabaseAdmin.from("students").select("id, parent_phone").in("id", sids.slice(i, i + 200));
      if (phErr) break;
      (ph || []).forEach((x: any) => x.parent_phone && (phoneBy[x.id] = x.parent_phone));
    }
  } catch {
    /* ignore */
  }

  let expected = 0, collected = 0, outstanding = 0;
  const rows = fees.map((f) => {
    const pays = payBy[String(f.id)] || [];
    const paid = pays.reduce((a, x) => a + Number(x.amount || 0), 0);
    const discount = Number(f.discount || 0);
    const payable = Math.max(0, Number(f.amount || 0) - discount);
    const balance = f.status === "paid" ? 0 : Math.max(0, payable - paid);
    // a fee marked paid by hand has no payment rows: count the whole payable amount as collected
    const collectedHere = f.status === "paid" ? Math.max(paid, payable) : paid;
    expected += payable;
    collected += collectedHere;
    outstanding += balance;
    return {
      fee_id: f.id,
      student_id: f.student_id,
      phone: phoneBy[f.student_id] || "",
      name: f.students?.full_name || "",
      roll_no: f.students?.roll_no || "",
      class_id: f.students?.class_id || null,
      class_label: classLabelOf(f.students?.classes),
      amount: Number(f.amount || 0),
      discount,
      discount_reason: f.discount_reason || "",
      payable,
      paid,
      balance,
      status: balance <= 0 ? "paid" : paid > 0 ? "partial" : "unpaid",
      payments: pays,
    };
  });
  rows.sort((a, b) => a.class_label.localeCompare(b.class_label, undefined, { numeric: true }) || String(a.roll_no).localeCompare(String(b.roll_no), undefined, { numeric: true }));

  // students who do not have the fee yet
  let sq = supabaseAdmin.from("students").select("id, is_active");
  if (classId) sq = sq.eq("class_id", classId);
  const { data: studs } = await sq;
  const active = (studs || []).filter((s: any) => s.is_active !== false);
  const have = new Set(rows.map((r) => r.student_id));
  const notApplied = active.filter((s: any) => !have.has(s.id)).length;

  return NextResponse.json({ exam, rows, summary: { expected, collected, outstanding, not_applied: notApplied } });
}
