import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { classLabelOf } from "@/lib/examServer";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const status = new URL(request.url).searchParams.get("status") || "pending";

  let q = supabaseAdmin.from("recheck_requests").select("*").order("created_at", { ascending: false }).limit(300);
  if (status !== "all") q = q.eq("status", status);
  const { data, error } = await q;
  if (error) return NextResponse.json({ error: "The exam database setup hasn't been run yet. Run database/exam-system-setup.sql in Supabase first." }, { status: 400 });

  const list = data || [];
  const sids = Array.from(new Set(list.map((r: any) => r.student_id)));
  const eids = Array.from(new Set(list.map((r: any) => r.exam_id).filter(Boolean)));
  const [studs, exams] = await Promise.all([
    sids.length ? supabaseAdmin.from("students").select("id, full_name, roll_no, classes(name, grade, section)").in("id", sids) : Promise.resolve({ data: [] as any[] }),
    eids.length ? supabaseAdmin.from("exams").select("id, name").in("id", eids) : Promise.resolve({ data: [] as any[] }),
  ]);
  const sBy: Record<string, any> = {};
  (studs.data || []).forEach((s: any) => (sBy[String(s.id)] = s));
  const eBy: Record<string, string> = {};
  (exams.data || []).forEach((e: any) => (eBy[String(e.id)] = e.name));

  return NextResponse.json({
    requests: list.map((r: any) => ({
      ...r,
      student_name: sBy[String(r.student_id)]?.full_name || "",
      roll_no: sBy[String(r.student_id)]?.roll_no || "",
      class_label: classLabelOf(sBy[String(r.student_id)]?.classes),
      exam_name: r.exam_id ? eBy[String(r.exam_id)] || "" : "",
    })),
  });
}
