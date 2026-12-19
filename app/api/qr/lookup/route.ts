import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/roleAuth";
import { getSchool } from "@/lib/school";
import { fetchAllRows } from "@/lib/fetchAll";
import { canAccessClass, todayInSchool } from "@/lib/teacherAccess";
import { classLabelOf, optionalAuth, ownsStudent } from "@/lib/examServer";
import { buildExamOverview, buildFeeOverview, buildSchedule } from "@/lib/studentRecord";


// The ID the student types on the login page (the GR number when the login was made from it, otherwise the full login email).
async function studentLoginId(profileId: string | null): Promise<string | null> {
  if (!profileId) return null;
  const { data } = await supabaseAdmin.auth.admin.getUserById(profileId);
  const email = data?.user?.email || "";
  if (!email) return null;
  const m = /^gr(\d+)@student\.gbhspilotdadu\.local$/i.exec(email);
  return m ? m[1] : email;
}

// What a scanned student QR shows depends on who scans it:
//  - nobody logged in .......... only "valid student of the school"
//  - admin ..................... the full record
//  - teacher of that class ..... the full record; any other teacher: name, class and photo only
//  - the student / their parent  the full record (published results only)
//  - anyone else ............... only "valid student of the school"
export async function GET(request: Request) {
  const token = (new URL(request.url).searchParams.get("token") || "").trim();
  if (!/^[A-Za-z0-9]{16,64}$/.test(token)) return NextResponse.json({ valid: false, error: "This QR code is not valid." }, { status: 400 });

  const { data: student } = await supabaseAdmin
    .from("students")
    .select("id, full_name, roll_no, gr_number, house, date_of_birth, class_id, photo_path, profile_id, parent_profile_id, is_active, classes(name, grade, section)")
    .eq("qr_token", token)
    .maybeSingle();
  if (!student) return NextResponse.json({ valid: false, error: "No student matches this QR code." }, { status: 404 });

  const SCHOOL = (await getSchool()).name;
  const auth = await optionalAuth(request);
  let level: "public" | "basic" | "full" = "public";
  if (auth) {
    if (auth.role === "admin") level = "full";
    else if (auth.role === "teacher") level = (await canAccessClass(auth, student.class_id)) ? "full" : "basic";
    else if (ownsStudent(auth, student)) level = "full";
  }
  if (level === "public") {
    return NextResponse.json({ valid: true, level, school: SCHOOL, logged_in: !!auth, login_id: auth ? null : await studentLoginId(student.profile_id) });
  }

  let photoUrl = "";
  if (student.photo_path) {
    const { data } = await supabaseAdmin.storage.from("admission-documents").createSignedUrl(student.photo_path, 3600);
    photoUrl = data?.signedUrl || "";
  }
  const base = {
    valid: true,
    level,
    school: SCHOOL,
    role: auth?.role,
    student: {
      id: student.id,
      full_name: student.full_name,
      roll_no: student.roll_no,
      gr_number: student.gr_number,
      class_label: classLabelOf(student.classes),
      photo_url: photoUrl,
      active: student.is_active !== false,
    },
  };
  if (level === "basic") return NextResponse.json(base);

  const since = new Date(Date.now() + 5 * 3600 * 1000 - 30 * 86400000).toISOString().slice(0, 10);
  const staff = auth!.role === "admin" || auth!.role === "teacher";
  const [attendance, assignments, exams, fees, schedule] = await Promise.all([
    fetchAllRows((from, to) => supabaseAdmin.from("attendance").select("date, status").eq("student_id", student.id).order("date", { ascending: false }).range(from, to)),
    student.class_id
      ? supabaseAdmin.from("assignments").select("id, title, subject, due_date").eq("class_id", student.class_id).gte("due_date", todayInSchool()).order("due_date").limit(8)
      : Promise.resolve({ data: [] as any[] }),
    buildExamOverview(student.id, student.class_id, staff),
    buildFeeOverview(student.id),
    buildSchedule(student.class_id),
  ]);

  const count = (s: string) => attendance.filter((a) => a.status === s).length;
  const present = count("present") + count("late");
  const total = attendance.length;
  const recent = attendance.filter((a) => a.date >= since);

  return NextResponse.json({
    ...base,
    student: { ...base.student, house: student.house, date_of_birth: student.date_of_birth },
    attendance: {
      total,
      present: count("present"),
      late: count("late"),
      absent: count("absent"),
      leave: count("leave"),
      percent: total ? Math.round((present / total) * 100) : null,
      recent_absent: recent.filter((a) => a.status === "absent").length,
    },
    assignments: (assignments as any).data || [],
    exams: exams.exams,
    pass_percentage: exams.pass_percentage,
    fees: fees.fees,
    total_due: fees.total_due,
    schedule,
  });
}
