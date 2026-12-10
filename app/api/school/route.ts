import { NextResponse } from "next/server";
import { getSchool } from "@/lib/school";

export const dynamic = "force-dynamic";

// PUBLIC: the school's name, short name, tagline and logo address (the login page needs them before anyone logs in).
export async function GET() {
  const school = await getSchool();
  return NextResponse.json(school, { headers: { "Cache-Control": "public, s-maxage=30, stale-while-revalidate=120" } });
}
