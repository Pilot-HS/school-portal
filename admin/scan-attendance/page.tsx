"use client";

import { useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import AttendanceScan from "@/components/AttendanceScan";
import { fetchClasses } from "@/lib/classes";
import { useAdmin } from "@/lib/useAdmin";

export default function AdminScanAttendancePage() {
  const { loading, fullName } = useAdmin();
  const [classes, setClasses] = useState<any[]>([]);
  useEffect(() => {
    if (!loading) fetchClasses().then((r: any) => setClasses(r.data || []));
  }, [loading]);
  if (loading) return <div className="loading-shell">Loading&hellip;</div>;
  return (
    <AdminLayout active="scan-attendance" fullName={fullName}>
      <h1 style={{ fontSize: "1.4rem", marginBottom: 6 }}>Scan Attendance</h1>
      <p className="form-note" style={{ marginTop: 0 }}>Scan each student&apos;s QR code as they arrive. Works at the school gate for all classes, or class by class.</p>
      <AttendanceScan classes={classes} myClassIds={[]} isAdmin />
    </AdminLayout>
  );
}
