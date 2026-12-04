"use client";

import MarksSheetTool from "@/components/MarksSheetTool";

export default function TeacherMarksSheetPage() {
  return (
    <div className="portal-main">
      <h1 className="t-page-title no-print">Marks Sheets</h1>
      <p className="t-hint no-print">Print a blank class list for each paper. Fill in the marks on paper, then type them into the portal.</p>
      <MarksSheetTool />
    </div>
  );
}
