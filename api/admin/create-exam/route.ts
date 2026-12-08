import { NextResponse } from "next/server";
import { supabaseAdmin, requireAdmin } from "@/lib/adminAuth";

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const body = await request.json();
  const { name, term, academic_year_id, start_date, end_date } = body;
  if (!name) {
    return NextResponse.json({ error: "Exam name is required" }, { status: 400 });
  }
  if (start_date && end_date && end_date < start_date) {
    return NextResponse.json({ error: "The end date can't be before the start date." }, { status: 400 });
  }

  const feeAmount = body.fee_amount === "" || body.fee_amount === null || body.fee_amount === undefined ? null : Number(body.fee_amount);
  if (feeAmount !== null && (!Number.isFinite(feeAmount) || feeAmount < 0)) {
    return NextResponse.json({ error: "The exam fee must be a number (or left empty)." }, { status: 400 });
  }

  const row: any = {
    name,
    term: term || null,
    academic_year_id: academic_year_id || null,
    start_date: start_date || null,
    end_date: end_date || null,
    // Exams made here are "formal": marks stay hidden from students until the admin publishes them
    is_formal: true,
    results_status: "open",
    fee_amount: feeAmount,
    fee_due_date: body.fee_due_date || null,
    block_slip_unpaid: !!body.block_slip_unpaid,
  };

  let { data, error } = await supabaseAdmin.from("exams").insert(row).select().single();
  if (error && /is_formal|results_status|fee_amount|fee_due_date|block_slip_unpaid/.test(error.message)) {
    return NextResponse.json(
      { error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." },
      { status: 400 }
    );
  }
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ success: true, exam: data });
}
