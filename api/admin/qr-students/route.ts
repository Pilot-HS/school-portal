import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { fetchAllRows } from "@/lib/fetchAll";
import { classLabelOf } from "@/lib/examServer";

// Students with their QR codes (optionally one class), for the QR page and card printing.
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const classId = new URL(request.url).searchParams.get("class_id");
  let rows: any[] = [];
  try {
    rows = await fetchAllRows((from, to) => {
      let q = supabaseAdmin.from("students").select("id, full_name, roll_no, gr_number, class_id, is_active, qr_token, classes(name, grade, section)").order("roll_no").range(from, to);
      if (classId) q = q.eq("class_id", classId);
      return q;
    });
  } catch (e: any) {
    return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });
  }
  const students = rows
    .filter((s) => s.is_active !== false)
    .map((s) => ({ id: s.id, full_name: s.full_name, roll_no: s.roll_no, gr_number: s.gr_number, class_id: s.class_id, class_label: classLabelOf(s.classes), qr_token: s.qr_token || null }))
    .sort((a, b) => a.class_label.localeCompare(b.class_label, undefined, { numeric: true }) || String(a.roll_no).localeCompare(String(b.roll_no), undefined, { numeric: true }));
  return NextResponse.json({ students, missing: students.filter((s) => !s.qr_token).length });
}
