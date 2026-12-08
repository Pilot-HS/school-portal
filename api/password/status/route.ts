import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";

// Where the logged-in student/parent stands with their one-time password change.
export async function GET(request: Request) {
  const auth = await requireRole(request, ["student", "parent"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { data, error } = await supabaseAdmin.from("password_requests").select("id, status, created_at, approved_at, used_at").eq("profile_id", auth.userId).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ state: "unavailable" });
  const list = data || [];
  if (list.some((r: any) => r.status === "used")) return NextResponse.json({ state: "used", used_at: list.find((r: any) => r.status === "used").used_at });
  const open = list.find((r: any) => r.status === "approved") || list.find((r: any) => r.status === "pending");
  if (open) return NextResponse.json({ state: open.status, created_at: open.created_at });
  const last = list[0];
  return NextResponse.json({ state: last?.status === "rejected" ? "rejected" : "none" });
}
