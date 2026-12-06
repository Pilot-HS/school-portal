"use client";

import AttendanceScan from "@/components/AttendanceScan";
import { useTeacher } from "@/components/TeacherShell";

export default function TeacherScanAttendancePage() {
  const { classes, myClassIds } = useTeacher();
  return (
    <div className="portal-main">
      <h1 className="t-page-title">Scan Attendance</h1>
      <p className="t-hint">Choose your class, then scan each student&apos;s QR code as they come in. Students who are not scanned can be marked absent in one tap.</p>
      <AttendanceScan classes={classes} myClassIds={myClassIds} isAdmin={false} />
    </div>
  );
}
