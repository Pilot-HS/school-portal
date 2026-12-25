import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin, uploadIfPresent } from "@/lib/admissionShared";
import { BLOOD_GROUPS, BLOOD_UNKNOWN, PHONE_PATTERN } from "@/lib/idCard";

function text(formData: FormData, key: string): string | null {
  const value = formData.get(key);
  if (typeof value !== "string") return null;
  const t = value.trim();
  return t === "" ? null : t;
}

// Saves the details the student ID card needs (only the ones that are sent and not empty).
export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const formData = await request.formData();
  const student_id = text(formData, "student_id");
  if (!student_id) {
    return NextResponse.json({ error: "Student ID is required" }, { status: 400 });
  }

  const { data: current } = await supabaseAdmin.from("students").select("id, class_id").eq("id", student_id).single();
  if (!current) {
    return NextResponse.json({ error: "Student not found" }, { status: 404 });
  }

  const updates: Record<string, any> = {};

  const father_name = text(formData, "father_name");
  if (father_name) updates.father_name = father_name;

  const blood_group = text(formData, "blood_group");
  if (blood_group) {
    if (!BLOOD_GROUPS.includes(blood_group) && blood_group !== BLOOD_UNKNOWN) {
      return NextResponse.json({ error: "Choose a valid blood group" }, { status: 400 });
    }
    updates.blood_group = blood_group;
  }

  const parent_phone = text(formData, "parent_phone");
  if (parent_phone) {
    if (!PHONE_PATTERN.test(parent_phone)) {
      return NextResponse.json({ error: "Enter a valid phone number, for example 0300-1234567" }, { status: 400 });
    }
    updates.parent_phone = parent_phone;
  }

  const date_of_birth = text(formData, "date_of_birth");
  if (date_of_birth) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date_of_birth)) {
      return NextResponse.json({ error: "Date of birth must be a valid date" }, { status: 400 });
    }
    updates.date_of_birth = date_of_birth;
  }

  const gr_number = text(formData, "gr_number");
  if (gr_number) {
    const { data: existingGr } = await supabaseAdmin
      .from("students")
      .select("id, full_name")
      .eq("gr_number", gr_number)
      .neq("id", student_id)
      .maybeSingle();
    if (existingGr) {
      return NextResponse.json({ error: `GR number ${gr_number} is already assigned to ${existingGr.full_name}.` }, { status: 400 });
    }
    updates.gr_number = gr_number;
  }

  const roll_no = text(formData, "roll_no");
  if (roll_no) {
    const { data: existingRoll } = await supabaseAdmin
      .from("students")
      .select("id, full_name")
      .eq("class_id", current.class_id)
      .eq("roll_no", roll_no)
      .neq("id", student_id)
      .maybeSingle();
    if (existingRoll) {
      return NextResponse.json({ error: `Roll number ${roll_no} is already used by ${existingRoll.full_name} in this class.` }, { status: 400 });
    }
    updates.roll_no = roll_no;
  }

  const photo = formData.get("photo");
  if (photo && typeof photo !== "string" && photo.size > 0) {
    if (!photo.type.startsWith("image/")) {
      return NextResponse.json({ error: "The photograph must be a JPG or PNG picture" }, { status: 400 });
    }
    if (photo.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "The photograph is too large (maximum 5 MB)" }, { status: 400 });
    }
    const photoPath = await uploadIfPresent(formData, "photo");
    if (!photoPath) {
      return NextResponse.json({ error: "The photograph could not be uploaded. Please try again." }, { status: 400 });
    }
    updates.photo_path = photoPath;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Nothing to save" }, { status: 400 });
  }

  const { data, error } = await supabaseAdmin.from("students").update(updates).eq("id", student_id).select().single();
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ success: true, student: data });
}
