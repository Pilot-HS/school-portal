"use client";

import { useEffect, useState } from "react";
import { useParams } from "@/lib/routeParams";
import Link from "next/link";
import { BadgeCheck, LogIn, ShieldAlert } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { dayName, fmtDate, fmtTimeRange, RESULT_STATUS_SHORT } from "@/lib/examHelpers";
import SchoolLogo from "@/components/SchoolLogo";

const money = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;

// Opened by scanning a student's QR code. What is shown depends on who is logged in (see /api/qr/lookup).
export default function ScanPage() {
  const params = useParams();
  const token = String(params?.token || "");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      const headers: Record<string, string> = {};
      if (s.session) headers.Authorization = `Bearer ${s.session.access_token}`;
      try {
        const res = await fetch(`/api/qr/lookup?token=${encodeURIComponent(token)}`, { headers, cache: "no-store" });
        const d = await res.json();
        if (!res.ok) setError(d.error || "This QR code is not valid.");
        else if (d.level === "public" && !s.session && d.login_id) {
          // nobody is logged in: open the login page with this student's ID already filled in
          window.location.replace(`/login?id=${encodeURIComponent(d.login_id)}`);
        } else setData(d);
      } catch {
        setError("Could not open this QR code. Check your internet and try again.");
      }
    })();
  }, [token]);

  if (error) return <div className="scan-wrap"><div className="hall-flash bad"><ShieldAlert size={18} style={{ verticalAlign: "-3px" }} /> {error}</div></div>;
  if (!data) return <div className="loading-shell">Opening&hellip;</div>;

  if (data.level === "public") {
    return (
      <div className="scan-wrap">
        <div style={{ textAlign: "center", marginBottom: 12 }}><SchoolLogo size={84} hd /></div>
        <div className="hall-flash ok" style={{ fontSize: "1.05rem" }}><BadgeCheck size={20} style={{ verticalAlign: "-4px" }} /> Valid student ID</div>
        <div className="portal-panel">
          <p style={{ margin: "0 0 6px" }}>This is a genuine student QR code of <strong>{data.school}</strong>.</p>
          <p className="form-note" style={{ margin: "0 0 12px" }}>Teachers, the admin, and the student or parent can log in to see more. Nobody else can see any details.</p>
          <Link href={`/login?next=${encodeURIComponent(`/s/${token}`)}`} className="btn btn-primary"><LogIn size={15} /> Log in</Link>
        </div>
      </div>
    );
  }

  const s = data.student;
  const full = data.level === "full";
  const staff = data.role === "admin" || data.role === "teacher";

  return (
    <div className="scan-wrap">
      <div className="scan-hero">
        <div className="scan-photo">{s.photo_url ? <img src={s.photo_url} alt={s.full_name} /> : "No photo"}</div>
        <div>
          <h1>{s.full_name}</h1>
          <div>
            <span className="t-chip">Class {s.class_label || "—"}</span>
            <span className="t-chip">Roll {s.roll_no}</span>
          </div>
          {s.gr_number && <div style={{ fontSize: "0.82rem", marginTop: 4 }}>GR No. {s.gr_number}</div>}
          {s.active === false && <div style={{ marginTop: 4 }}><span className="pill pill-red">Not an active student</span></div>}
        </div>
      </div>

      {!full && <div className="hall-flash warn">You can see only the basic details of students outside your classes.</div>}

      {full && (
        <>
          <div className="portal-panel">
            <h2>Attendance</h2>
            {data.attendance.total === 0 ? <p>No attendance marked yet.</p> : (
              <>
                <div className="chip-row">
                  <span className={`pill ${data.attendance.percent >= 75 ? "pill-green" : "pill-red"}`}>{data.attendance.percent}% present</span>
                  <span className="pill pill-gray">{data.attendance.present} present</span>
                  <span className="pill pill-gray">{data.attendance.late} late</span>
                  <span className="pill pill-gray">{data.attendance.absent} absent</span>
                  <span className="pill pill-gray">{data.attendance.leave} leave</span>
                </div>
                <p className="form-note" style={{ margin: 0 }}>{data.attendance.recent_absent} absent in the last 30 days.</p>
              </>
            )}
          </div>

          <div className="portal-panel">
            <h2>Results</h2>
            {data.exams.length === 0 ? <p>No results yet.</p> : data.exams.map((x: any, i: number) => (
              <div key={x.exam_id || i} style={{ marginBottom: 14 }}>
                <div className="t-row-between" style={{ flexWrap: "wrap", gap: 6 }}>
                  <strong>{x.name}{x.term ? ` · ${x.term}` : ""}</strong>
                  {staff && x.status !== "published" && <span className="pill pill-amber">Not published</span>}
                </div>
                {x.standing && (
                  <div className="chip-row" style={{ marginTop: 6 }}>
                    <span className="pill pill-gray">{x.standing.total}/{x.standing.max} ({Math.round(x.standing.pct)}%)</span>
                    <span className="pill pill-green">Position {x.standing.rank} of {x.standing.of}</span>
                    <span className={`pill ${x.standing.result === "PASS" ? "pill-green" : "pill-red"}`}>{x.standing.result}</span>
                  </div>
                )}
                <table className="data-table">
                  <tbody>
                    {x.rows.map((r: any) => (
                      <tr key={r.id}>
                        <td>{r.subject}</td>
                        <td style={{ textAlign: "right" }}>{r.result_status !== "present" ? <span className={`flag-pill ${r.result_status}`}>{RESULT_STATUS_SHORT[r.result_status] || r.result_status}</span> : `${r.marks_obtained}/${r.total_marks}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ))}
          </div>

          {data.schedule.length > 0 && (
            <div className="portal-panel">
              <h2>Upcoming Papers</h2>
              {data.schedule.map((ex: any) => (
                <div key={ex.exam_id}>
                  <strong>{ex.exam_name}</strong>
                  <table className="data-table"><tbody>
                    {ex.papers.map((p: any) => <tr key={p.id}><td>{dayName(p.exam_date).slice(0, 3)} {fmtDate(p.exam_date)}</td><td>{p.subject}</td><td>{fmtTimeRange(p.start_time, p.end_time)}</td></tr>)}
                  </tbody></table>
                </div>
              ))}
            </div>
          )}

          <div className="portal-panel">
            <h2>Assignments Due</h2>
            {data.assignments.length === 0 ? <p>Nothing due.</p> : data.assignments.map((a: any) => (
              <div className="hall-row" key={a.id}><span style={{ flex: 1 }}>{a.title}{a.subject ? ` · ${a.subject}` : ""}</span><span>{fmtDate(a.due_date)}</span></div>
            ))}
          </div>

          <div className="portal-panel">
            <h2>Fees</h2>
            {data.fees.length === 0 ? <p>No fee records.</p> : (
              <>
                <p style={{ marginTop: 0 }}>{data.total_due > 0 ? <strong>Outstanding: {money(data.total_due)}</strong> : <span className="pill pill-green">All clear</span>}</p>
                {data.fees.map((f: any) => (
                  <div className="hall-row" key={f.id}><span style={{ flex: 1 }}>{f.charge_name}</span><span>{f.balance > 0 ? `${money(f.balance)} due` : "Paid"}</span></div>
                ))}
              </>
            )}
          </div>
        </>
      )}

      <div style={{ textAlign: "center", marginTop: 8 }}>
        <Link href={data.role ? `/${data.role}` : "/login"} className="btn btn-outline">Back to portal</Link>
      </div>
    </div>
  );
}
