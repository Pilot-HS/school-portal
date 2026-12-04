"use client";

import AdminLayout from "@/components/AdminLayout";
import MarksSheetTool from "@/components/MarksSheetTool";
import { useAdmin } from "@/lib/useAdmin";

export default function AdminMarksSheetPage() {
  const { loading, fullName } = useAdmin();
  if (loading) return <div className="loading-shell">Loading&hellip;</div>;
  return (
    <AdminLayout active="marks-sheet" fullName={fullName}>
      <h1 className="no-print" style={{ fontSize: "1.4rem", marginBottom: 16 }}>Marks Sheets</h1>
      <MarksSheetTool />
    </AdminLayout>
  );
}
