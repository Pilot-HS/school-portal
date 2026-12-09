import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";
import { getSchool } from "@/lib/school";

export async function GET(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json(await getSchool());
}

// Saves the school name, the short name (top bar) and the tagline (login page). An empty name goes back to the default.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const body = await request.json();
  const name = String(body.name || "").trim();
  const shortName = String(body.short_name || "").trim();
  const tagline = String(body.tagline || "").trim();
  if (name.length > 120) return NextResponse.json({ error: "The school name can be at most 120 letters." }, { status: 400 });
  if (shortName.length > 40) return NextResponse.json({ error: "The short name can be at most 40 letters." }, { status: 400 });
  if (tagline.length > 100) return NextResponse.json({ error: "The tagline can be at most 100 letters." }, { status: 400 });

  const rows: { key: string; value: string }[] = [];
  const clear: string[] = [];
  (name ? rows.push({ key: "school_name", value: name }) : clear.push("school_name"));
  (shortName ? rows.push({ key: "school_short_name", value: shortName }) : clear.push("school_short_name"));
  // the tagline may be left empty on purpose: an empty saved value stays empty
  rows.push({ key: "school_tagline", value: tagline });

  if (rows.length) {
    const { error } = await supabaseAdmin.from("portal_settings").upsert(rows, { onConflict: "key" });
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (clear.length) await supabaseAdmin.from("portal_settings").delete().in("key", clear);

  revalidatePath("/", "layout");
  await logAudit(auth.userId, "settings", "Changed the school name settings", { name, shortName });
  return NextResponse.json({ success: true });
}
