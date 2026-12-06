"use client";

import PasswordRequests from "@/components/PasswordRequests";

export default function TeacherPasswordRequestsPage() {
  return (
    <div className="portal-main">
      <h1 className="t-page-title no-print">Password Requests</h1>
      <p className="t-hint no-print">Students of your classes who asked to change their password once. Check who they are, then approve.</p>
      <PasswordRequests />
    </div>
  );
}
