import { NextResponse } from "next/server";
import { supabaseAdmin, requireAdmin } from "@/lib/adminAuth";
import { logAudit } from "@/lib/audit";
import { paperConflicts, validatePaperTimes } from "@/lib/examServer";

// Changes the date, time, room or max marks of a paper that is already scheduled.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const body = await request.json();
  const { id, exam_date, start_time, end_time } = body;
  const room = body.room ? String(body.room).trim() : null;
  if (!id) return NextResponse.json({ error: "Paper id is required" }, { status: 400 });

  const timeError = validatePaperTimes(exam_date, start_time, end_time);
  if (timeError) return NextResponse.json({ error: timeError }, { status: 400 });

  const { data: current } = await supabaseAdmin.from("exam_subjects").select("*").eq("id", id).maybeSingle();
  if (!current) return NextResponse.json({ error: "Paper not found" }, { status: 404 });

  const update: any = { exam_date, start_time: String(start_time).slice(0, 5), end_time: String(end_time).slice(0, 5), room };
  if (body.max_marks !== undefined && body.max_marks !== "") {
    const marks = Number(body.max_marks);
    if (!Number.isFinite(marks) || marks <= 0 || marks > 1000) {
      return NextResponse.json({ error: "Max marks must be a number between 1 and 1000." }, { status: 400 });
    }
    update.max_marks = marks;
  }

  const c = await paperConflicts({
    exam_id: current.exam_id,
    class_id: current.class_id,
    subject_id: current.subject_id,
    exam_date,
    start_time,
    end_time,
    room,
    ignoreId: id,
  });
  if (c.hard.length > 0) return NextResponse.json({ error: c.hard.join(" "), conflicts: c.hard }, { status: 400 });
  if (c.soft.length > 0 && !body.force) return NextResponse.json({ warning: true, warnings: c.soft, error: c.soft.join(" ") }, { status: 409 });

  const { error } = await supabaseAdmin.from("exam_subjects").update(update).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logAudit(auth.userId, "exams", `Changed paper schedule to ${exam_date} ${start_time}-${end_time}`, { id });
  return NextResponse.json({ success: true });
}
