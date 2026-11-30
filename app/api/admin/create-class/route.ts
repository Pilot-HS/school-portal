import { NextResponse } from "next/server";
import { supabaseAdmin, requireAdmin } from "@/lib/adminAuth";
import { cleanGrade, cleanSection } from "@/lib/classSort";
import { logAudit } from "@/lib/audit";

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await request.json();
  // Tidy the spelling: "6" not " 06", and "B" not "b"
  const grade = cleanGrade(body.grade);
  const section = cleanSection(body.section);

  if (!grade || !section) {
    return NextResponse.json({ error: "Please choose a class (grade) and a section." }, { status: 400 });
  }
  if (Number(grade) < 1 || Number(grade) > 12) {
    return NextResponse.json({ error: "The class must be between 1 and 12." }, { status: 400 });
  }

  // Compare ignoring capital letters, so "b" and "B" count as the same section
  const { data: all, error: listError } = await supabaseAdmin.from("classes").select("grade, section");
  if (listError) return NextResponse.json({ error: listError.message }, { status: 400 });
  const exists = (all || []).some((c: any) => cleanGrade(c.grade) === grade && cleanSection(c.section) === section);
  if (exists) {
    return NextResponse.json({ error: `Class ${grade}-${section} already exists.` }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin.from("classes").insert({ grade, section }).select().single();
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  await logAudit(auth.userId, "setup", `Added class ${grade}-${section}`);
  return NextResponse.json({ success: true, class: data });
}
