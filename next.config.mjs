/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // Only .tsx/.jsx files define pages and routes. The server route files (route.ts) are therefore NOT separate
  // functions; they are all served by the single file app/api/[...path]/route.tsx (free Vercel plan: 12 functions max).
  pageExtensions: ["tsx", "jsx"],

  // The free Vercel plan allows only 12 server functions. Pages whose address contains an id or code
  // are served by plain static pages instead; the web address stays exactly the same.
  async rewrites() {
    return [
      { source: "/admin/exams-schedule/:id/datesheet", destination: "/admin/exams-schedule/exam-datesheet" },
      { source: "/admin/exams-schedule/:id/duties", destination: "/admin/exams-schedule/exam-duties" },
      { source: "/admin/exams-schedule/:id/seating", destination: "/admin/exams-schedule/exam-seating" },
      { source: "/admin/exams-schedule/:id/slips", destination: "/admin/exams-schedule/exam-slips" },
      { source: "/admin/exams-schedule/:id", destination: "/admin/exams-schedule/exam-papers" },
      { source: "/admin/students/:id/edit", destination: "/admin/students/edit-student" },
      { source: "/admin/students/:id/id-card", destination: "/admin/students/view-id-card" },
      { source: "/admin/teachers/:id/edit", destination: "/admin/teachers/edit-teacher" },
      { source: "/admin/admissions/:id/convert", destination: "/admin/admissions/convert-application" },
      { source: "/admin/admissions/:id", destination: "/admin/admissions/application-detail" },
      { source: "/receipt/:id", destination: "/receipt-view" },
      { source: "/s/:token", destination: "/scan-student" },
      { source: "/v/:token", destination: "/verify-card" },
      { source: "/teacher/mcq/papers/:id", destination: "/teacher/mcq/paper-view" },
      { source: "/teacher/tests/:id", destination: "/teacher/tests/test-view" },
    ];
  },
};

export default nextConfig;
