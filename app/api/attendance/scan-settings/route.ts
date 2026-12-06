import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { getSetting } from "@/lib/settings";

export async function GET(request: Request) {
  const auth = await requireRole(request, ["teacher", "admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json({ late_after: await getSetting("attendance_late_after", "") });
}

// Admin only. Empty = a scan is never counted as late.
export async function POST(request: Request) {
  const auth = await requireRole(request, ["admin"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const v = String((await request.json()).late_after || "").trim();
  if (v && !/^\d{2}:\d{2}$/.test(v)) return NextResponse.json({ error: "Enter the time like 08:15." }, { status: 400 });
  const { error } = await supabaseAdmin.from("portal_settings").upsert({ key: "attendance_late_after", value: v }, { onConflict: "key" });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ success: true, late_after: v });
}
