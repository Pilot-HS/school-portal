import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/adminAuth";
import { supabaseAdmin, uploadIfPresent } from "@/lib/admissionShared";
import { saveCustomFieldValues } from "@/lib/customFields";
import { randomInt } from "crypto";
import { grLoginEmail, loginSlug, shortLoginId } from "@/lib/loginId";

const ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789"; // no look-alike letters
const makePassword = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");

// Creates a login (account + profile) for a student or parent and links it to the student.
async function createLogin(kind: "student" | "parent", student: any, className: string) {
  const stem = `${loginSlug(className) || "class"}-${loginSlug(String(student.roll_no)) || String(student.id).slice(0, 4)}`;
  const email = loginSlug(student.gr_number || "") ? grLoginEmail(student.gr_number, kind) : `${stem}@${kind}.gbhspilotdadu.local`;
  const password = makePassword();
  const { data: userData, error: userError } = await supabaseAdmin.auth.admin.createUser({ email, password, email_confirm: true });
  if (userError || !userData.user) {
    const exists = /already|registered|exists/i.test(userError?.message || "");
    return { error: exists ? `A login with the ID ${email} already exists. You can link it from the Students page.` : userError?.message || "Could not create the login." };
  }
  const { error: profileError } = await supabaseAdmin.from("profiles").insert({
    id: userData.user.id,
    full_name: kind === "parent" ? `Parent of ${student.full_name}` : student.full_name,
    role: kind,
  });
  if (profileError) {
    await supabaseAdmin.auth.admin.deleteUser(userData.user.id);
    return { error: profileError.message };
  }
  const { error: linkError } = await supabaseAdmin
    .from("students")
    .update(kind === "student" ? { profile_id: userData.user.id } : { parent_profile_id: userData.user.id })
    .eq("id", student.id);
  if (linkError) return { error: linkError.message };
  return { role: kind, email, login_id: shortLoginId(student.gr_number, kind) || email, password };
}

export async function POST(request: Request) {
  const auth = await requireAdmin(request);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const formData = await request.formData();
  const full_name = formData.get("full_name") as string;
  const roll_no = formData.get("roll_no") as string;
  const class_id = formData.get("class_id") as string;
  const profile_id = (formData.get("profile_id") as string) || null;
  const parent_profile_id = (formData.get("parent_profile_id") as string) || null;
  const academic_year_id = (formData.get("academic_year_id") as string) || null;
  const gr_number = (formData.get("gr_number") as string) || null;
  const date_of_birth = (formData.get("date_of_birth") as string) || null;
  const house = (formData.get("house") as string) || null;

  if (!full_name || !roll_no || !class_id) {
    return NextResponse.json({ error: "Name, roll number, and class are required" }, { status: 400 });
  }

  const { data: existingRoll } = await supabaseAdmin
    .from("students")
    .select("id, full_name")
    .eq("class_id", class_id)
    .eq("roll_no", roll_no)
    .maybeSingle();

  if (existingRoll) {
    return NextResponse.json(
      { error: `Roll number ${roll_no} is already used by ${existingRoll.full_name} in this class. Choose a different roll number.` },
      { status: 400 }
    );
  }

  if (gr_number) {
    const { data: existingGr } = await supabaseAdmin
      .from("students")
      .select("id, full_name")
      .eq("gr_number", gr_number)
      .maybeSingle();
    if (existingGr) {
      return NextResponse.json({ error: `GR number ${gr_number} is already assigned to ${existingGr.full_name}.` }, { status: 400 });
    }
  }

  const photoPath = await uploadIfPresent(formData, "photo");

  const { data, error } = await supabaseAdmin
    .from("students")
    .insert({
      full_name,
      roll_no,
      class_id,
      profile_id,
      parent_profile_id,
      academic_year_id,
      gr_number,
      date_of_birth,
      photo_path: photoPath,
      house,
    })
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  await supabaseAdmin.from("student_history").insert({
    student_id: data.id,
    event_type: "created",
    details: `Added directly by admin`,
  });

  await saveCustomFieldValues(formData, "student", data.id);

  // Optional: make the student's and/or parent's login right now (only when no existing login was chosen)
  const logins: any[] = [];
  const loginErrors: string[] = [];
  const wantStudent = formData.get("create_student_login") === "1" && !profile_id;
  const wantParent = formData.get("create_parent_login") === "1" && !parent_profile_id;
  if (wantStudent || wantParent) {
    const { data: cls } = await supabaseAdmin.from("classes").select("name").eq("id", class_id).maybeSingle();
    const className = cls?.name || "";
    for (const kind of ["student", "parent"] as const) {
      if ((kind === "student" && !wantStudent) || (kind === "parent" && !wantParent)) continue;
      const r: any = await createLogin(kind, data, className);
      if (r.error) loginErrors.push(`${kind === "student" ? "Student" : "Parent"} login: ${r.error}`);
      else logins.push(r);
    }
  }

  return NextResponse.json({ success: true, student: data, logins, login_errors: loginErrors });
}
