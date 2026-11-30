import { NextResponse } from "next/server";
import { supabaseAdmin, requireAdmin } from "@/lib/adminAuth";
import { logAudit } from "@/lib/audit";

// Removes a class that nobody uses. A class with students, a timetable, homework or exams is kept.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  const { id } = await request.json();
  if (!id) return NextResponse.json({ error: "Choose a class." }, { status: 400 });

  const { data: cls } = await supabaseAdmin.from("classes").select("id, grade, section").eq("id", id).maybeSingle();
  if (!cls) return NextResponse.json({ error: "Class not found." }, { status: 404 });

  const used: string[] = [];
  const check = async (table: string, label: string) => {
    const { count } = await supabaseAdmin.from(table).select("id", { count: "exact", head: true }).eq("class_id", id);
    if ((count || 0) > 0) used.push(`${count} ${label}`);
  };
  await check("students", "student(s)");
  await check("timetable_entries", "timetable entries");
  await check("assignments", "homework item(s)");
  await check("exam_subjects", "exam or test entries");
  if (used.length) {
    return NextResponse.json({ error: `Class ${cls.grade}-${cls.section} is still in use (${used.join(", ")}). Move or remove those first.` }, { status: 400 });
  }

  const { error } = await supabaseAdmin.from("classes").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  await logAudit(auth.userId, "setup", `Deleted the empty class ${cls.grade}-${cls.section}`);
  return NextResponse.json({ success: true });
}
