import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";

// Saves the exam fee amount, due date and the "no slip until paid" rule for one exam.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  if (!body.exam_id) return NextResponse.json({ error: "Choose an exam." }, { status: 400 });

  const amount = body.fee_amount === "" || body.fee_amount === null || body.fee_amount === undefined ? null : Number(body.fee_amount);
  if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
    return NextResponse.json({ error: "The fee must be a number (or left empty)." }, { status: 400 });
  }
  const { error } = await supabaseAdmin
    .from("exams")
    .update({ fee_amount: amount, fee_due_date: body.fee_due_date || null, block_slip_unpaid: !!body.block_slip_unpaid })
    .eq("id", body.exam_id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logAudit(auth.userId, "fees", `Exam fee settings saved (fee ${amount ?? "none"}, block slip: ${!!body.block_slip_unpaid})`, { exam_id: body.exam_id });
  return NextResponse.json({ success: true });
}
