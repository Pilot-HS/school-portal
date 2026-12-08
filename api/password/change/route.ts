import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";
import { vaultClear } from "@/lib/vault";

// Sets the student's own new password, once, after a teacher or the admin approved the request.
export async function POST(request: Request) {
  const auth = await requireRole(request, ["student", "parent"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { new_password } = await request.json();
  const pw = String(new_password || "");
  if (pw.length < 8) return NextResponse.json({ error: "The password must be at least 8 characters." }, { status: 400 });
  if (pw.length > 72) return NextResponse.json({ error: "The password is too long." }, { status: 400 });

  const { data: req } = await supabaseAdmin.from("password_requests").select("id").eq("profile_id", auth.userId).eq("status", "approved").maybeSingle();
  if (!req) return NextResponse.json({ error: "Your request has not been approved yet." }, { status: 403 });

  const { error } = await supabaseAdmin.auth.admin.updateUserById(auth.userId, { password: pw });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  await supabaseAdmin.from("password_requests").update({ status: "used", used_at: new Date().toISOString() }).eq("id", req.id);
  await vaultClear(auth.userId); // a password chosen by the student is never kept anywhere readable
  await logAudit(auth.userId, "logins", "A student/parent changed their own password (one-time change)", {});
  return NextResponse.json({ success: true });
}
