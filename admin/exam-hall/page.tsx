"use client";

import AdminLayout from "@/components/AdminLayout";
import ExamHall from "@/components/ExamHall";
import { useAdmin } from "@/lib/useAdmin";

export default function AdminExamHallPage() {
  const { loading, fullName } = useAdmin();
  if (loading) return <div className="loading-shell">Loading&hellip;</div>;
  return (
    <AdminLayout active="exam-hall" fullName={fullName}>
      <h1 style={{ fontSize: "1.4rem", marginBottom: 16 }}>Exam Hall (QR)</h1>
      <ExamHall />
    </AdminLayout>
  );
}
