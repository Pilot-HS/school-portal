import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin } from "@/lib/roleAuth";
import { logAudit } from "@/lib/audit";

const BUCKET = "school-assets";
const MAX = 2 * 1024 * 1024;

function kind(buf: Uint8Array): "png" | "jpg" | "webp" | null {
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 && buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50) return "webp";
  return null;
}

async function removeOld() {
  const { data } = await supabaseAdmin.from("portal_settings").select("value").eq("key", "school_logo_url").maybeSingle();
  const url = String(data?.value || "");
  const i = url.indexOf(`/${BUCKET}/`);
  if (i >= 0) await supabaseAdmin.storage.from(BUCKET).remove([url.slice(i + BUCKET.length + 2).split("?")[0]]);
}

// Upload a new logo (multipart form, field "file"), or send { action: "reset" } to go back to the logo that came with the portal.
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  if ((request.headers.get("content-type") || "").includes("application/json")) {
    const body = await request.json();
    if (body.action !== "reset") return NextResponse.json({ error: "Nothing to do." }, { status: 400 });
    await removeOld();
    await supabaseAdmin.from("portal_settings").delete().eq("key", "school_logo_url");
    revalidatePath("/", "layout");
    await logAudit(auth.userId, "settings", "Logo reset to the default", {});
    return NextResponse.json({ success: true });
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!file || typeof file === "string") return NextResponse.json({ error: "Choose a picture file." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "The picture is too big. Use one under 2 MB." }, { status: 400 });
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = kind(bytes);
  if (!type) return NextResponse.json({ error: "Use a PNG, JPG or WEBP picture." }, { status: 400 });

  // make sure the public storage folder exists (it is created the first time)
  await supabaseAdmin.storage.createBucket(BUCKET, { public: true, fileSizeLimit: MAX }).catch(() => null);

  const path = `logo-${Date.now()}.${type}`;
  const { error: upErr } = await supabaseAdmin.storage.from(BUCKET).upload(path, bytes, { contentType: type === "jpg" ? "image/jpeg" : `image/${type}`, upsert: true });
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 400 });
  const { data: pub } = supabaseAdmin.storage.from(BUCKET).getPublicUrl(path);

  await removeOld();
  const { error } = await supabaseAdmin.from("portal_settings").upsert({ key: "school_logo_url", value: pub.publicUrl }, { onConflict: "key" });
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });

  revalidatePath("/", "layout");
  await logAudit(auth.userId, "settings", "Changed the school logo", {});
  return NextResponse.json({ success: true, url: pub.publicUrl });
}
