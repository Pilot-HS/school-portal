"use client";

import ExamHall from "@/components/ExamHall";

export default function TeacherExamHallPage() {
  return (
    <div className="portal-main">
      <h1 className="t-page-title">Exam Hall</h1>
      <p className="t-hint">Scan each student&apos;s QR code at the door to mark them present, or look up any student by scanning their code.</p>
      <ExamHall />
    </div>
  );
}
