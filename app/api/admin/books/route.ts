import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";

// Admin: add or remove an extra book (a web link, for example a Google Drive PDF or a publisher page).
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();

  if (body.action === "delete") {
    if (!body.id) return NextResponse.json({ error: "Book not found." }, { status: 400 });
    const { error } = await supabaseAdmin.from("books").delete().eq("id", body.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ success: true });
  }

  const title = String(body.title || "").trim();
  const url = String(body.url || "").trim();
  if (!title) return NextResponse.json({ error: "Write the book title." }, { status: 400 });
  if (!/^https?:\/\/\S+$/i.test(url)) return NextResponse.json({ error: "The link must start with http:// or https://" }, { status: 400 });
  const grade = body.grade === "" || body.grade === null || body.grade === undefined ? null : parseInt(body.grade, 10);
  if (grade !== null && !(grade >= 1 && grade <= 12)) return NextResponse.json({ error: "The class must be between 1 and 12." }, { status: 400 });

  const { error } = await supabaseAdmin.from("books").insert({
    title: title.slice(0, 120),
    grade,
    subject: body.subject ? String(body.subject).slice(0, 60) : null,
    medium: ["English", "Urdu", "Sindhi"].includes(body.medium) ? body.medium : null,
    url,
    note: body.note ? String(body.note).slice(0, 200) : null,
    added_by: auth.userId,
  });
  if (error) {
    if (/books/.test(error.message)) return NextResponse.json({ error: "Run the latest database/exam-system-setup.sql in Supabase first." }, { status: 400 });
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  await logAudit(auth.userId, "books", `Added book "${title}"`, { grade });
  return NextResponse.json({ success: true });
}
