import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { getPassPercentage } from "@/lib/examServer";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json({ pass_percentage: await getPassPercentage() });
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const v = Math.round(Number((await request.json()).pass_percentage));
  if (!Number.isFinite(v) || v < 1 || v > 100) return NextResponse.json({ error: "The pass mark must be between 1 and 100." }, { status: 400 });
  const { error } = await supabaseAdmin.from("portal_settings").upsert({ key: "pass_percentage", value: String(v) }, { onConflict: "key" });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ success: true, pass_percentage: v });
}
