import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { logAudit } from "@/lib/audit";

// Adds the exam fee to every active student (or one class). Students who already have it are skipped.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  const { exam_id, class_id } = body;
  if (!exam_id) return NextResponse.json({ error: "Choose an exam." }, { status: 400 });

  const { data: exam } = await supabaseAdmin.from("exams").select("*").eq("id", exam_id).maybeSingle();
  if (!exam) return NextResponse.json({ error: "Exam not found." }, { status: 404 });
  const amount = Number(exam.fee_amount || 0);
  if (!(amount > 0)) return NextResponse.json({ error: "Save an exam fee amount first." }, { status: 400 });

  let q = supabaseAdmin.from("students").select("id, is_active");
  if (class_id) q = q.eq("class_id", class_id);
  const { data: studs, error: sErr } = await q;
  if (sErr) return NextResponse.json({ error: sErr.message }, { status: 400 });
  const ids = (studs || []).filter((s: any) => s.is_active !== false).map((s: any) => s.id);
  if (ids.length === 0) return NextResponse.json({ error: "No students found." }, { status: 400 });

  let existing: any[] = [];
  try {
    existing = await fetchAllRows((from, to) => supabaseAdmin.from("fees").select("student_id").eq("exam_id", exam_id).range(from, to));
  } catch (e: any) {
    return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });
  }
  const has = new Set(existing.map((f) => f.student_id));
  const rows = ids
    .filter((id: string) => !has.has(id))
    .map((student_id: string) => ({
      student_id,
      charge_name: `${exam.name} Exam Fee`,
      amount,
      status: "unpaid",
      exam_id,
      due_date: exam.fee_due_date || null,
      kind: "exam",
    }));

  for (let i = 0; i < rows.length; i += 300) {
    const { error } = await supabaseAdmin.from("fees").insert(rows.slice(i, i + 300));
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }
  await logAudit(auth.userId, "fees", `Applied "${exam.name}" exam fee (PKR ${amount}) to ${rows.length} students`, { exam_id, class_id: class_id || null });
  return NextResponse.json({ success: true, created: rows.length, skipped: ids.length - rows.length });
}
