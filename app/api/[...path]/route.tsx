import { NextResponse } from "next/server";

// ONE server function for the whole portal.
// The free Vercel plan allows only 12 server functions per deployment, so every server route is served from here.
// The route files in the folders next to this one (app/api/**/route.ts) are not routes by themselves
// (see pageExtensions in next.config.mjs): this file loads them by address and calls their GET/POST/... function.
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const ROUTES: Record<string, () => Promise<any>> = {
  "academic-years/list": () => import("../academic-years/list/route"),
  "admin/activity": () => import("../admin/activity/route"),
  "admin/add-exam-subject": () => import("../admin/add-exam-subject/route"),
  "admin/add-house-points": () => import("../admin/add-house-points/route"),
  "admin/attendance-alerts": () => import("../admin/attendance-alerts/route"),
  "admin/attendance-overview": () => import("../admin/attendance-overview/route"),
  "admin/attendance-settings": () => import("../admin/attendance-settings/route"),
  "admin/books": () => import("../admin/books/route"),
  "admin/bulk-logins": () => import("../admin/bulk-logins/route"),
  "admin/cleanup": () => import("../admin/cleanup/route"),
  "admin/convert-application": () => import("../admin/convert-application/route"),
  "admin/cover": () => import("../admin/cover/route"),
  "admin/create-academic-year": () => import("../admin/create-academic-year/route"),
  "admin/create-admission-application": () => import("../admin/create-admission-application/route"),
  "admin/create-class": () => import("../admin/create-class/route"),
  "admin/create-custom-field": () => import("../admin/create-custom-field/route"),
  "admin/create-exam": () => import("../admin/create-exam/route"),
  "admin/create-fee": () => import("../admin/create-fee/route"),
  "admin/create-grade-band": () => import("../admin/create-grade-band/route"),
  "admin/create-notice": () => import("../admin/create-notice/route"),
  "admin/create-student": () => import("../admin/create-student/route"),
  "admin/create-subject": () => import("../admin/create-subject/route"),
  "admin/create-teacher": () => import("../admin/create-teacher/route"),
  "admin/create-timetable-entry": () => import("../admin/create-timetable-entry/route"),
  "admin/delete-class": () => import("../admin/delete-class/route"),
  "admin/delete-custom-field": () => import("../admin/delete-custom-field/route"),
  "admin/delete-exam-subject": () => import("../admin/delete-exam-subject/route"),
  "admin/delete-grade-band": () => import("../admin/delete-grade-band/route"),
  "admin/delete-timetable-entry": () => import("../admin/delete-timetable-entry/route"),
  "admin/exam-analysis": () => import("../admin/exam-analysis/route"),
  "admin/exam-duties": () => import("../admin/exam-duties/route"),
  "admin/exam-fee/apply": () => import("../admin/exam-fee/apply/route"),
  "admin/exam-fee/discount": () => import("../admin/exam-fee/discount/route"),
  "admin/exam-fee/list": () => import("../admin/exam-fee/list/route"),
  "admin/exam-fee/payment": () => import("../admin/exam-fee/payment/route"),
  "admin/exam-fee/settings": () => import("../admin/exam-fee/settings/route"),
  "admin/exam-results-overview": () => import("../admin/exam-results-overview/route"),
  "admin/export": () => import("../admin/export/route"),
  "admin/generate-qr": () => import("../admin/generate-qr/route"),
  "admin/generate-seating": () => import("../admin/generate-seating/route"),
  "admin/get-signed-url": () => import("../admin/get-signed-url/route"),
  "admin/import-students": () => import("../admin/import-students/route"),
  "admin/import-teachers": () => import("../admin/import-teachers/route"),
  "admin/inventory-action": () => import("../admin/inventory-action/route"),
  "admin/inventory-data": () => import("../admin/inventory-data/route"),
  "admin/inventory-item": () => import("../admin/inventory-item/route"),
  "admin/list-logins": () => import("../admin/list-logins/route"),
  "admin/login-passwords": () => import("../admin/login-passwords/route"),
  "admin/mark-staff-attendance": () => import("../admin/mark-staff-attendance/route"),
  "admin/pass-mark": () => import("../admin/pass-mark/route"),
  "admin/promote-students": () => import("../admin/promote-students/route"),
  "admin/qr-students": () => import("../admin/qr-students/route"),
  "admin/rechecks": () => import("../admin/rechecks/route"),
  "admin/reset-passwords": () => import("../admin/reset-passwords/route"),
  "admin/resolve-recheck": () => import("../admin/resolve-recheck/route"),
  "admin/review-leave-request": () => import("../admin/review-leave-request/route"),
  "admin/school-logo": () => import("../admin/school-logo/route"),
  "admin/school-settings": () => import("../admin/school-settings/route"),
  "admin/seating": () => import("../admin/seating/route"),
  "admin/set-class-teacher": () => import("../admin/set-class-teacher/route"),
  "admin/set-current-academic-year": () => import("../admin/set-current-academic-year/route"),
  "admin/set-parent-phone": () => import("../admin/set-parent-phone/route"),
  "admin/set-results-status": () => import("../admin/set-results-status/route"),
  "admin/setup-classes": () => import("../admin/setup-classes/route"),
  "admin/site-editors": () => import("../admin/site-editors/route"),
  "admin/site-seed": () => import("../admin/site-seed/route"),
  "admin/toggle-student-active": () => import("../admin/toggle-student-active/route"),
  "admin/toggle-teacher-active": () => import("../admin/toggle-teacher-active/route"),
  "admin/update-admission-application": () => import("../admin/update-admission-application/route"),
  "admin/update-admission-status": () => import("../admin/update-admission-status/route"),
  "admin/update-custom-field": () => import("../admin/update-custom-field/route"),
  "admin/update-card-details": () => import("../admin/update-card-details/route"),
  "admin/update-exam-subject": () => import("../admin/update-exam-subject/route"),
  "admin/update-fee-status": () => import("../admin/update-fee-status/route"),
  "admin/update-student": () => import("../admin/update-student/route"),
  "admin/update-teacher": () => import("../admin/update-teacher/route"),
  "admissions/submit": () => import("../admissions/submit/route"),
  "admissions/submit-application": () => import("../admissions/submit-application/route"),
  "attendance/holidays": () => import("../attendance/holidays/route"),
  "attendance/range": () => import("../attendance/range/route"),
  "attendance/scan": () => import("../attendance/scan/route"),
  "attendance/scan-settings": () => import("../attendance/scan-settings/route"),
  "books": () => import("../books/route"),
  "create-user": () => import("../create-user/route"),
  "exam-hall/mark": () => import("../exam-hall/mark/route"),
  "exam-hall/papers": () => import("../exam-hall/papers/route"),
  "exam-hall/roster": () => import("../exam-hall/roster/route"),
  "exam-slips": () => import("../exam-slips/route"),
  "fee-receipt": () => import("../fee-receipt/route"),
  "password/change": () => import("../password/change/route"),
  "password/request": () => import("../password/request/route"),
  "password/status": () => import("../password/status/route"),
  "qr/lookup": () => import("../qr/lookup/route"),
  "recheck/request": () => import("../recheck/request/route"),
  "report-card": () => import("../report-card/route"),
  "school": () => import("../school/route"),
  "site/discard": () => import("../site/discard/route"),
  "site/me": () => import("../site/me/route"),
  "site/media": () => import("../site/media/route"),
  "site/page": () => import("../site/page/route"),
  "site/pages": () => import("../site/pages/route"),
  "site/pages/order": () => import("../site/pages/order/route"),
  "site/publish": () => import("../site/publish/route"),
  "site/restore": () => import("../site/restore/route"),
  "site/settings": () => import("../site/settings/route"),
  "site/upload": () => import("../site/upload/route"),
  "site/versions": () => import("../site/versions/route"),
  "staff/password-requests": () => import("../staff/password-requests/route"),
  "student/exam-overview": () => import("../student/exam-overview/route"),
  "teacher/attendance-data": () => import("../teacher/attendance-data/route"),
  "teacher/class-students": () => import("../teacher/class-students/route"),
  "teacher/create-assignment": () => import("../teacher/create-assignment/route"),
  "teacher/create-test": () => import("../teacher/create-test/route"),
  "teacher/delete-assignment": () => import("../teacher/delete-assignment/route"),
  "teacher/delete-test": () => import("../teacher/delete-test/route"),
  "teacher/enter-results": () => import("../teacher/enter-results/route"),
  "teacher/exam-analysis": () => import("../teacher/exam-analysis/route"),
  "teacher/leave-requests": () => import("../teacher/leave-requests/route"),
  "teacher/mark-attendance": () => import("../teacher/mark-attendance/route"),
  "teacher/mcq-papers": () => import("../teacher/mcq-papers/route"),
  "teacher/mcq-questions": () => import("../teacher/mcq-questions/route"),
  "teacher/my-attendance": () => import("../teacher/my-attendance/route"),
  "teacher/my-classes": () => import("../teacher/my-classes/route"),
  "teacher/my-duties": () => import("../teacher/my-duties/route"),
  "teacher/parent-phones": () => import("../teacher/parent-phones/route"),
  "teacher/submit-leave-request": () => import("../teacher/submit-leave-request/route"),
  "teacher/test-detail": () => import("../teacher/test-detail/route"),
  "teacher/tests": () => import("../teacher/tests/route"),
  "teacher/update-assignment": () => import("../teacher/update-assignment/route"),
  "teacher/update-my-profile": () => import("../teacher/update-my-profile/route"),
  "verify-report": () => import("../verify-report/route"),
};

async function dispatch(request: Request, method: string, ctx: any) {
  const path: string[] = (ctx && ctx.params && ctx.params.path) || [];
  const load = ROUTES[path.join("/")];
  if (!load) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const mod = await load();
  const handler = mod[method];
  if (typeof handler !== "function") return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
  return handler(request, ctx);
}

export async function GET(request: Request, ctx: any) {
  return dispatch(request, "GET", ctx);
}
export async function POST(request: Request, ctx: any) {
  return dispatch(request, "POST", ctx);
}
export async function PUT(request: Request, ctx: any) {
  return dispatch(request, "PUT", ctx);
}
export async function PATCH(request: Request, ctx: any) {
  return dispatch(request, "PATCH", ctx);
}
export async function DELETE(request: Request, ctx: any) {
  return dispatch(request, "DELETE", ctx);
}
