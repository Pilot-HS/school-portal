"use client";

import { useEffect, useState } from "react";
import { teacherApi } from "@/lib/teacherApi";
import { dayName, fmtDate } from "@/lib/examHelpers";

const pill = (s: string) => (s === "present" ? "pill-green" : s === "late" ? "pill-amber" : s === "absent" ? "pill-red" : "pill-gray");

// The teacher's own attendance as marked by the admin, and the school holidays coming up.
export default function MyAttendancePage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    teacherApi("/api/teacher/my-attendance").then(({ ok, data: d }) => (ok ? setData(d) : setError(d.error || "Could not load.")));
  }, []);

  return (
    <div className="portal-main">
      <h1 className="t-page-title">My Attendance &amp; Holidays</h1>
      {error && <div className="t-error" role="alert"><span>{error}</span></div>}
      {!data && !error && <div className="skeleton" style={{ height: 160 }} />}
      {data && (
        <>
          <div className="t-stats">
            <div className="t-stat"><div><div className="t-stat-num">{data.this_month.present}</div><div className="t-stat-label">Present this month</div></div></div>
            <div className="t-stat"><div><div className="t-stat-num">{data.this_month.late}</div><div className="t-stat-label">Late</div></div></div>
            <div className="t-stat"><div><div className="t-stat-num">{data.this_month.absent}</div><div className="t-stat-label">Absent</div></div></div>
            <div className="t-stat"><div><div className="t-stat-num">{data.this_month.leave}</div><div className="t-stat-label">On leave</div></div></div>
          </div>

          <div className="portal-panel">
            <h2>Upcoming Holidays</h2>
            {data.holidays.length === 0 ? <p>No holidays are set for the next 3 months.</p> : data.holidays.map((h: any) => (
              <div className="hall-row" key={h.holiday_date}><span style={{ flex: 1 }}>{h.reason}</span><span>{dayName(h.holiday_date).slice(0, 3)} {fmtDate(h.holiday_date)}</span></div>
            ))}
          </div>

          <div className="portal-panel">
            <h2>My Attendance (last 90 days)</h2>
            {data.records.length === 0 ? <p>The admin has not marked your attendance yet.</p> : (
              <div style={{ maxHeight: 420, overflowY: "auto" }}>
                {data.records.map((r: any) => (
                  <div className="hall-row" key={r.date}>
                    <span style={{ flex: 1 }}>{dayName(r.date).slice(0, 3)} {fmtDate(r.date)}</span>
                    <span className={`pill ${pill(r.status)}`}>{r.status}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
