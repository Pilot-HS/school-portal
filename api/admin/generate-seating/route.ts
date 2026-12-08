import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";

const byRoll = (a: any, b: any) => String(a.roll_no).localeCompare(String(b.roll_no), undefined, { numeric: true });

// Gives every student of the chosen classes a room and seat number.
// mode "interleave": students of different classes sit side by side (less copying)
// mode "sequential": one class after the other
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  const examId = body.exam_id;
  const classIds: string[] = Array.isArray(body.class_ids) ? body.class_ids : [];
  const rooms: { name: string; capacity: number }[] = (Array.isArray(body.rooms) ? body.rooms : [])
    .map((r: any) => ({ name: String(r.name || "").trim(), capacity: Math.floor(Number(r.capacity)) }))
    .filter((r: any) => r.name && r.capacity > 0);

  if (!examId || classIds.length === 0) return NextResponse.json({ error: "Choose an exam and at least one class." }, { status: 400 });
  if (rooms.length === 0) return NextResponse.json({ error: "Add at least one room with its number of seats." }, { status: 400 });

  const { data: studs, error } = await supabaseAdmin.from("students").select("id, roll_no, class_id, is_active").in("class_id", classIds);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  const queues: Record<string, any[]> = {};
  classIds.forEach((c) => (queues[String(c)] = []));
  (studs || []).filter((s: any) => s.is_active !== false).forEach((s: any) => queues[String(s.class_id)]?.push(s));
  Object.values(queues).forEach((q) => q.sort(byRoll));

  const order: any[] = [];
  if (body.mode === "sequential") {
    classIds.forEach((c) => order.push(...queues[String(c)]));
  } else {
    const lists = classIds.map((c) => queues[String(c)]);
    const longest = Math.max(0, ...lists.map((l) => l.length));
    for (let i = 0; i < longest; i++) lists.forEach((l) => l[i] && order.push(l[i]));
  }

  const capacity = rooms.reduce((a, r) => a + r.capacity, 0);
  if (order.length > capacity) {
    return NextResponse.json({ error: `There are ${order.length} students but only ${capacity} seats. Add more seats or rooms.` }, { status: 400 });
  }

  const rows: any[] = [];
  let idx = 0;
  for (const room of rooms) {
    for (let seat = 1; seat <= room.capacity && idx < order.length; seat++, idx++) {
      rows.push({ exam_id: examId, student_id: order[idx].id, class_id: order[idx].class_id, room: room.name, seat_no: seat });
    }
  }

  const { error: delErr } = await supabaseAdmin.from("exam_seating").delete().eq("exam_id", examId).in("class_id", classIds);
  if (delErr) {
    if (/exam_seating/.test(delErr.message)) return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });
    return NextResponse.json({ error: delErr.message }, { status: 400 });
  }
  for (let i = 0; i < rows.length; i += 300) {
    const { error: insErr } = await supabaseAdmin.from("exam_seating").insert(rows.slice(i, i + 300));
    if (insErr) return NextResponse.json({ error: insErr.message }, { status: 400 });
  }
  await logAudit(auth.userId, "exams", `Seating plan made for ${rows.length} students`, { exam_id: examId });
  return NextResponse.json({ success: true, seated: rows.length });
}
