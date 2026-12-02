import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";
import { paymentTotals } from "@/lib/examServer";

// Gives a discount or full waiver (siblings, orphans, staff children...) with a reason.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  const discount = Number(body.discount);
  if (!body.fee_id) return NextResponse.json({ error: "Fee not found." }, { status: 400 });

  const { data: fee } = await supabaseAdmin.from("fees").select("*").eq("id", body.fee_id).maybeSingle();
  if (!fee) return NextResponse.json({ error: "Fee not found." }, { status: 404 });
  const amount = Number(fee.amount || 0);
  if (!Number.isFinite(discount) || discount < 0 || discount > amount) {
    return NextResponse.json({ error: `The discount must be between 0 and ${amount}.` }, { status: 400 });
  }
  const reason = String(body.reason || "").trim().slice(0, 120);
  if (discount > 0 && !reason) return NextResponse.json({ error: "Write the reason for the discount (for example: sibling, orphan, staff child)." }, { status: 400 });

  const paid = (await paymentTotals([String(fee.id)]))[String(fee.id)] || 0;
  const remaining = amount - discount - paid;
  const update: any = { discount, discount_reason: discount > 0 ? reason : null };
  if (remaining <= 0.0001) update.status = "paid";
  else if (fee.status === "paid" && paid > 0) update.status = "unpaid";

  const { error } = await supabaseAdmin.from("fees").update(update).eq("id", fee.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logAudit(auth.userId, "fees", `Discount PKR ${discount} on ${fee.charge_name}${reason ? ` (${reason})` : ""}`, { fee_id: fee.id, student_id: fee.student_id });
  return NextResponse.json({ success: true });
}
