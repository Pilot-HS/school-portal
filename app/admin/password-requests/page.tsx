"use client";

import AdminLayout from "@/components/AdminLayout";
import PasswordRequests from "@/components/PasswordRequests";
import { useAdmin } from "@/lib/useAdmin";

export default function AdminPasswordRequestsPage() {
  const { loading, fullName } = useAdmin();
  if (loading) return <div className="loading-shell">Loading&hellip;</div>;
  return (
    <AdminLayout active="password-requests" fullName={fullName}>
      <h1 className="no-print" style={{ fontSize: "1.4rem", marginBottom: 6 }}>Password Requests</h1>
      <p className="form-note no-print" style={{ marginTop: 0 }}>Each student or parent can change their password once, after you or a teacher approves it.</p>
      <PasswordRequests />
    </AdminLayout>
  );
}
