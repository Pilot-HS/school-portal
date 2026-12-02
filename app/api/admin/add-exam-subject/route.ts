import { NextResponse } from "next/server";
import { supabaseAdmin, requireAdmin } from "@/lib/adminAuth";
import { logAudit } from "@/lib/audit";
import { paperConflicts, validatePaperTimes } from "@/lib/examServer";

// Adds one paper (subject + date + time + room) to an exam, for one or several classes at once.
// Body: { exam_id, class_ids: [..] (or class_id), subject_id, max_marks, exam_date, start_time, end_time, room?, force? }
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const body = await request.json();
  const { exam_id, subject_id, max_marks, exam_date, start_time, end_time } = body;
  const classIds: string[] = Array.isArray(body.class_ids) && body.class_ids.length ? body.class_ids : body.class_id ? [body.class_id] : [];
  const room = body.room ? String(body.room).trim() : null;

  if (!exam_id || classIds.length === 0 || !subject_id || !max_marks) {
    return NextResponse.json({ error: "Exam, class, subject, and max marks are all required" }, { status: 400 });
  }
  const marks = Number(max_marks);
  if (!Number.isFinite(marks) || marks <= 0 || marks > 1000) {
    return NextResponse.json({ error: "Max marks must be a number between 1 and 1000." }, { status: 400 });
  }
  const timeError = validatePaperTimes(exam_date, start_time, end_time);
  if (timeError) return NextResponse.json({ error: timeError }, { status: 400 });

  const hard: string[] = [];
  const soft: string[] = [];
  const toInsert: any[] = [];
  const skipped: string[] = [];

  for (const class_id of classIds) {
    const { data: existing } = await supabaseAdmin
      .from("exam_subjects")
      .select("id")
      .eq("exam_id", exam_id)
      .eq("class_id", class_id)
      .eq("subject_id", subject_id)
      .maybeSingle();
    if (existing) {
      skipped.push(class_id);
      continue;
    }
    const c = await paperConflicts({ exam_id, class_id, subject_id, exam_date, start_time, end_time, room });
    hard.push(...c.hard);
    c.soft.forEach((m) => !soft.includes(m) && soft.push(m));
    toInsert.push({
      exam_id,
      class_id,
      subject_id,
      max_marks: marks,
      exam_date,
      start_time: String(start_time).slice(0, 5),
      end_time: String(end_time).slice(0, 5),
      room,
    });
  }

  if (toInsert.length === 0) {
    return NextResponse.json({ error: "This subject is already assigned to the chosen class(es) for this exam." }, { status: 400 });
  }
  if (hard.length > 0) {
    return NextResponse.json({ error: hard.join(" "), conflicts: hard }, { status: 400 });
  }
  if (soft.length > 0 && !body.force) {
    return NextResponse.json({ warning: true, warnings: soft, error: soft.join(" ") }, { status: 409 });
  }

  const { data, error } = await supabaseAdmin.from("exam_subjects").insert(toInsert).select();
  if (error) {
    if (/exam_date|start_time|end_time|room/.test(error.message)) {
      return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });
    }
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  await logAudit(auth.userId, "exams", `Scheduled paper for ${toInsert.length} class(es) on ${exam_date}`, { exam_id, subject_id, exam_date, start_time, end_time });
  return NextResponse.json({ success: true, added: toInsert.length, skipped: skipped.length, exam_subjects: data });
}
