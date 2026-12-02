import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { classLabelOf } from "@/lib/examServer";

// The saved seating plan of an exam, grouped by room.
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const examId = new URL(request.url).searchParams.get("exam_id");
  if (!examId) return NextResponse.json({ error: "Choose an exam." }, { status: 400 });

  let rows: any[] = [];
  try {
    rows = await fetchAllRows((from, to) =>
      supabaseAdmin.from("exam_seating").select("room, seat_no, student_id, students(full_name, roll_no, classes(name, grade, section))").eq("exam_id", examId).range(from, to)
    );
  } catch {
    return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });
  }
  const rooms: Record<string, any[]> = {};
  rows.forEach((r) => {
    (rooms[r.room] = rooms[r.room] || []).push({ seat_no: r.seat_no, name: r.students?.full_name || "", roll_no: r.students?.roll_no || "", class_label: classLabelOf(r.students?.classes) });
  });
  const list = Object.keys(rooms)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
    .map((name) => ({ name, seats: rooms[name].sort((a, b) => a.seat_no - b.seat_no) }));
  return NextResponse.json({ rooms: list, total: rows.length });
}
