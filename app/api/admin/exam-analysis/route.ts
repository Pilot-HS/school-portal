import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { buildExamAnalysis } from "@/lib/examAnalysis";

// Result analysis for one exam (all classes).
export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const p = new URL(request.url).searchParams;
  const examId = p.get("exam_id");
  if (!examId) return NextResponse.json({ error: "Choose an exam." }, { status: 400 });
  const result = await buildExamAnalysis(examId, p.get("class_id"), null);
  if (!result) return NextResponse.json({ error: "Exam not found." }, { status: 404 });
  return NextResponse.json(result);
}
