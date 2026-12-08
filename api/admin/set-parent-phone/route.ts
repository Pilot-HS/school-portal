import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";

// Saves the parent's WhatsApp number of one student (used for fee reminders).
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { student_id, phone } = await request.json();
  if (!student_id) return NextResponse.json({ error: "Choose a student." }, { status: 400 });
  const clean = String(phone || "").trim();
  if (clean && !/^[0-9+\-\s()]{7,20}$/.test(clean)) return NextResponse.json({ error: "The phone number is not valid." }, { status: 400 });
  const { error } = await supabaseAdmin.from("students").update({ parent_phone: clean || null }).eq("id", student_id);
  if (error) {
    if (/parent_phone/.test(error.message)) return NextResponse.json({ error: "Run the latest database/exam-system-setup.sql in Supabase first." }, { status: 400 });
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  return NextResponse.json({ success: true });
}
