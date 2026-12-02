import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";
import { fmtDate, fmtTimeRange, timesOverlap } from "@/lib/examHelpers";

// Invigilation duty roster: who watches which room, when.
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const examId = new URL(request.url).searchParams.get("exam_id");
  if (!examId) return NextResponse.json({ error: "Choose an exam." }, { status: 400 });

  const [duties, teachers, papers] = await Promise.all([
    supabaseAdmin.from("exam_duties").select("*").eq("exam_id", examId).order("duty_date").order("start_time"),
    supabaseAdmin.from("teachers").select("id, full_name").order("full_name"),
    supabaseAdmin.from("exam_subjects").select("exam_date, start_time, end_time").eq("exam_id", examId),
  ]);
  if (duties.error) {
    return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });
  }
  const nameOf: Record<string, string> = {};
  (teachers.data || []).forEach((t: any) => (nameOf[String(t.id)] = t.full_name));

  // the distinct paper windows of this exam (to pick dates and times from)
  const seen = new Set<string>();
  const slots: any[] = [];
  (papers.data || []).forEach((p: any) => {
    if (!p.exam_date) return;
    const k = `${p.exam_date}|${p.start_time}|${p.end_time}`;
    if (seen.has(k)) return;
    seen.add(k);
    slots.push({ exam_date: p.exam_date, start_time: p.start_time, end_time: p.end_time });
  });
  slots.sort((a, b) => String(a.exam_date).localeCompare(String(b.exam_date)) || String(a.start_time).localeCompare(String(b.start_time)));

  return NextResponse.json({
    duties: (duties.data || []).map((d: any) => ({ ...d, teacher_name: nameOf[String(d.teacher_id)] || "Teacher" })),
    teachers: teachers.data || [],
    slots,
  });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();

  if (body.action === "delete") {
    if (!body.id) return NextResponse.json({ error: "Duty not found." }, { status: 400 });
    const { error } = await supabaseAdmin.from("exam_duties").delete().eq("id", body.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  }

  const { exam_id, teacher_id, duty_date, start_time, end_time } = body;
  const room = body.room ? String(body.room).trim() : null;
  if (!exam_id || !teacher_id || !duty_date || !start_time || !end_time) {
    return NextResponse.json({ error: "Choose the teacher, date and time of the duty." }, { status: 400 });
  }
  if (String(end_time).slice(0, 5) <= String(start_time).slice(0, 5)) {
    return NextResponse.json({ error: "The end time must be after the start time." }, { status: 400 });
  }

  // The same teacher cannot be on two duties at the same time (any exam)
  const { data: same } = await supabaseAdmin.from("exam_duties").select("id, start_time, end_time, room").eq("teacher_id", teacher_id).eq("duty_date", duty_date);
  const clash = (same || []).find((d: any) => timesOverlap(start_time, end_time, d.start_time, d.end_time));
  if (clash) {
    return NextResponse.json({ error: `This teacher already has a duty on ${fmtDate(duty_date)}, ${fmtTimeRange(clash.start_time, clash.end_time)}${clash.room ? ` (${clash.room})` : ""}.` }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("exam_duties").insert({
    exam_id,
    teacher_id,
    duty_date,
    start_time: String(start_time).slice(0, 5),
    end_time: String(end_time).slice(0, 5),
    room,
    note: body.note ? String(body.note).slice(0, 120) : null,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logAudit(auth.userId, "exams", `Invigilation duty assigned on ${duty_date}`, { exam_id, teacher_id });
  return NextResponse.json({ success: true });
}
