import { NextResponse } from "next/server";
import { requireRole, supabaseAdmin } from "@/lib/roleAuth";
import { todayInSchool } from "@/lib/teacherAccess";
import { holidaysBetween } from "@/lib/holidays";

// The logged-in teacher's own attendance (marked by the admin) for the last 90 days, and upcoming school holidays.
export async function GET(request: Request) {
  const auth = await requireRole(request, ["teacher"]);
  if ("error" in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const { data: teacher } = await supabaseAdmin.from("teachers").select("id").eq("profile_id", auth.userId).maybeSingle();

  const today = todayInSchool();
  const since = new Date(Date.now() + 5 * 3600 * 1000 - 90 * 86400000).toISOString().slice(0, 10);
  const ahead = new Date(Date.now() + 5 * 3600 * 1000 + 90 * 86400000).toISOString().slice(0, 10);

  let records: any[] = [];
  if (teacher) {
    const { data } = await supabaseAdmin.from("staff_attendance").select("date, status").eq("teacher_id", teacher.id).gte("date", since).order("date", { ascending: false });
    records = data || [];
  }
  const holidays = (await holidaysBetween(today, ahead, null)).filter((h) => h.class_id === null).sort((a, b) => a.holiday_date.localeCompare(b.holiday_date));

  const month = today.slice(0, 7);
  const monthRows = records.filter((r) => String(r.date).startsWith(month));
  const count = (rows: any[], s: string) => rows.filter((r) => r.status === s).length;
  return NextResponse.json({
    records,
    this_month: { present: count(monthRows, "present"), late: count(monthRows, "late"), absent: count(monthRows, "absent"), leave: count(monthRows, "leave"), total: monthRows.length },
    holidays,
  });
}
