"use client";

import { useEffect, useState } from "react";
import ExamAnalysisView from "@/components/ExamAnalysisView";
import { teacherApi } from "@/lib/teacherApi";

export default function TeacherAnalysisPage() {
  const [exams, setExams] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    teacherApi("/api/teacher/exam-analysis").then(({ ok, data }) => {
      if (ok) setExams(data.exams || []);
      setLoaded(true);
    });
  }, []);

  return (
    <div className="portal-main">
      <h1 className="t-page-title no-print">Result Analysis</h1>
      <p className="t-hint no-print">Pass percentage, averages, top three and weak students for your classes.</p>
      {loaded && exams.length === 0 ? <div className="portal-panel"><div className="t-empty">No exams with papers in your classes yet.</div></div> : <ExamAnalysisView exams={exams} apiPath="/api/teacher/exam-analysis" />}
    </div>
  );
}
