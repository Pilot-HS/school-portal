import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { ownsStudent } from "@/lib/examServer";
import { gradeOfClass, stbbBooksForGrade, stbbClassUrl } from "@/lib/stbbCatalog";

// The books of a class: the STBB textbook list plus any extra books the school added.
// ?student_id=...  (a student/parent: only their own child)   or   ?grade=6  (staff)
export async function GET(request: Request) {
  const auth = await requireRole(request, ["student", "parent", "teacher", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const p = new URL(request.url).searchParams;

  let grade: number | null = null;
  const studentId = p.get("student_id");
  if (studentId) {
    const { data: s } = await supabaseAdmin.from("students").select("id, profile_id, parent_profile_id, classes(name, grade)").eq("id", studentId).maybeSingle();
    if (!s) return NextResponse.json({ error: "Student not found." }, { status: 404 });
    if ((auth.role === "student" || auth.role === "parent") && !ownsStudent(auth, s)) return NextResponse.json({ error: "Not allowed" }, { status: 403 });
    grade = gradeOfClass((s as any).classes);
  } else {
    if (auth.role === "student" || auth.role === "parent") return NextResponse.json({ error: "Choose a student." }, { status: 400 });
    const g = parseInt(p.get("grade") || "", 10);
    grade = Number.isFinite(g) && g >= 1 && g <= 12 ? g : null;
  }
  if (!grade) return NextResponse.json({ grade: null, stbb: [], custom: [], links: [] });

  let custom: any[] = [];
  try {
    const { data } = await supabaseAdmin.from("books").select("id, title, grade, subject, medium, url, note").or(`grade.eq.${grade},grade.is.null`).order("title");
    custom = data || [];
  } catch {
    /* table not created yet */
  }
  return NextResponse.json({
    grade,
    stbb: stbbBooksForGrade(grade),
    custom,
    links: ["English", "Urdu", "Sindhi"].map((m) => ({ medium: m, url: stbbClassUrl(grade as number, m) })),
    all_url: stbbClassUrl(grade),
  });
}
