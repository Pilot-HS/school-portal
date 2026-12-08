import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";

// Approve (optionally with corrected marks) or reject a re-check request.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  if (!body.id || !["approve", "reject"].includes(body.action)) return NextResponse.json({ error: "Choose approve or reject." }, { status: 400 });

  const { data: req } = await supabaseAdmin.from("recheck_requests").select("*").eq("id", body.id).maybeSingle();
  if (!req) return NextResponse.json({ error: "Request not found." }, { status: 404 });
  if (req.status !== "pending") return NextResponse.json({ error: "This request was already answered." }, { status: 400 });

  const note = body.note ? String(body.note).trim().slice(0, 200) : null;
  const update: any = { status: body.action === "approve" ? "approved" : "rejected", admin_note: note, resolved_by: auth.userId, resolved_at: new Date().toISOString() };

  if (body.action === "approve" && body.new_marks !== undefined && body.new_marks !== null && body.new_marks !== "") {
    const marks = Number(body.new_marks);
    const { data: result } = await supabaseAdmin.from("exam_results").select("id, marks_obtained, total_marks").eq("id", req.exam_result_id).maybeSingle();
    if (!result) return NextResponse.json({ error: "The original result no longer exists." }, { status: 404 });
    if (!Number.isFinite(marks) || marks < 0 || marks > Number(result.total_marks)) {
      return NextResponse.json({ error: `The corrected marks must be between 0 and ${result.total_marks}.` }, { status: 400 });
    }
    const { error: upErr } = await supabaseAdmin.from("exam_results").update({ marks_obtained: marks }).eq("id", result.id);
    if (upErr) return NextResponse.json({ error: upErr.message }, { status: 400 });
    update.new_marks = marks;
    await logAudit(auth.userId, "marks", `Re-check: ${req.subject} changed from ${result.marks_obtained} to ${marks}`, { recheck_id: req.id, student_id: req.student_id });
  }

  const { error } = await supabaseAdmin.from("recheck_requests").update(update).eq("id", req.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ success: true });
}
