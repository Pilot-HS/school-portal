import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { ownsStudent, paymentTotals, classLabelOf } from "@/lib/examServer";
import { feeBalance } from "@/lib/examHelpers";

// One payment receipt. Admin: any. Student/parent: only their own.
export async function GET(request: Request) {
  const auth = await requireRole(request, ["admin", "student", "parent"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const id = new URL(request.url).searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Receipt not found." }, { status: 400 });

  const { data: payment } = await supabaseAdmin.from("fee_payments").select("*").eq("id", id).maybeSingle();
  if (!payment) return NextResponse.json({ error: "Receipt not found." }, { status: 404 });

  const { data: student } = await supabaseAdmin
    .from("students")
    .select("id, full_name, roll_no, gr_number, profile_id, parent_profile_id, classes(name, grade, section)")
    .eq("id", payment.student_id)
    .maybeSingle();
  if (!student) return NextResponse.json({ error: "Receipt not found." }, { status: 404 });
  if (auth.role !== "admin" && !ownsStudent(auth, student)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });

  const { data: fee } = await supabaseAdmin.from("fees").select("*").eq("id", payment.fee_id).maybeSingle();
  const paidTotal = fee ? (await paymentTotals([String(fee.id)]))[String(fee.id)] || 0 : Number(payment.amount);
  return NextResponse.json({
    payment,
    student: { full_name: student.full_name, roll_no: student.roll_no, gr_number: student.gr_number, class_name: classLabelOf(student.classes) },
    fee: fee ? { charge_name: fee.charge_name, amount: Number(fee.amount || 0), discount: Number(fee.discount || 0), discount_reason: fee.discount_reason || "" } : null,
    paid_total: paidTotal,
    balance: fee ? feeBalance(fee, paidTotal) : 0,
  });
}
