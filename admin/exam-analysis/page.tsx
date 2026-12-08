"use client";

import { useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import ExamAnalysisView from "@/components/ExamAnalysisView";
import { supabase } from "@/lib/supabaseClient";
import { useAdmin } from "@/lib/useAdmin";

export default function ExamAnalysisPage() {
  const { loading: authLoading, fullName } = useAdmin();
  const [exams, setExams] = useState<any[]>([]);

  useEffect(() => {
    if (authLoading) return;
    supabase.from("exams").select("id, name, term").order("created_at", { ascending: false }).then(({ data: d }) => setExams(d || []));
  }, [authLoading]);

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="exam-analysis" fullName={fullName}>
      <h1 className="no-print" style={{ fontSize: "1.4rem", marginBottom: 16 }}>Result Analysis</h1>
      <ExamAnalysisView exams={exams} apiPath="/api/admin/exam-analysis" />
    </AdminLayout>
  );
}
