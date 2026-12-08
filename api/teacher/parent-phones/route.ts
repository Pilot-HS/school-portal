import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { canAccessClass, noAccessResponse } from "@/lib/teacherAccess";

// Parent WhatsApp numbers of the students of one class (only for classes the teacher can access).
export async function GET(request: Request) {
  const auth = await requireRole(request, ["teacher", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const classId = new URL(request.url).searchParams.get("class_id");
  if (!classId) return NextResponse.json({ error: "Class is required" }, { status: 400 });
  if (!(await canAccessClass(auth, classId))) return noAccessResponse();
  const { data, error } = await supabaseAdmin.from("students").select("id, parent_phone").eq("class_id", classId);
  if (error) return NextResponse.json({ phones: {} }); // column missing before the latest setup script
  const phones: Record<string, string> = {};
  (data || []).forEach((s: any) => s.parent_phone && (phones[s.id] = s.parent_phone));
  return NextResponse.json({ phones });
}
