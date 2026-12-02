import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";
import { paymentTotals } from "@/lib/examServer";
import { feeBalance } from "@/lib/examHelpers";

// Records a (full or part) payment and gives back the receipt.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  const amount = Number(body.amount);
  if (!body.fee_id) return NextResponse.json({ error: "Fee not found." }, { status: 400 });
  if (!Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: "Enter the amount received." }, { status: 400 });

  const { data: fee } = await supabaseAdmin.from("fees").select("*").eq("id", body.fee_id).maybeSingle();
  if (!fee) return NextResponse.json({ error: "Fee not found." }, { status: 404 });

  const paid = (await paymentTotals([String(fee.id)]))[String(fee.id)] || 0;
  const balance = feeBalance(fee, paid);
  if (balance <= 0) return NextResponse.json({ error: "This fee is already fully paid." }, { status: 400 });
  if (amount > balance + 0.0001) return NextResponse.json({ error: `The amount is more than the balance (PKR ${balance.toLocaleString()}).` }, { status: 400 });

  const paidOn = /^\d{4}-\d{2}-\d{2}$/.test(String(body.paid_on || "")) ? body.paid_on : new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10);
  const { data: payment, error } = await supabaseAdmin
    .from("fee_payments")
    .insert({
      fee_id: String(fee.id),
      student_id: String(fee.student_id),
      amount,
      paid_on: paidOn,
      method: body.method ? String(body.method).slice(0, 40) : "Cash",
      note: body.note ? String(body.note).slice(0, 200) : null,
      received_by: auth.userId,
    })
    .select()
    .single();
  if (error || !payment) {
    if (error && /fee_payments/.test(error.message)) {
      return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });
    }
    return NextResponse.json({ error: error?.message || "Could not save the payment." }, { status: 400 });
  }

  const newBalance = Math.max(0, balance - amount);
  if (newBalance <= 0.0001) await supabaseAdmin.from("fees").update({ status: "paid" }).eq("id", fee.id);
  await logAudit(auth.userId, "fees", `Received PKR ${amount} (${payment.receipt_no}) for ${fee.charge_name}`, { fee_id: fee.id, student_id: fee.student_id });
  return NextResponse.json({ success: true, payment_id: payment.id, receipt_no: payment.receipt_no, balance: newBalance });
}
