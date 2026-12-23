"use client";

import { useEffect, useState } from "react";
import {
  CalendarCheck,
  BookOpen,
  Award,
  Wallet,
  Clock,
  Bell,
  Coffee,
  LayoutGrid,
  CalendarDays,
  Receipt,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import TimetableGrid from "@/components/TimetableGrid";
import ReportCard from "@/components/ReportCard";
import AttendanceRegister from "@/components/AttendanceRegister";
import { teacherApi } from "@/lib/teacherApi";
import { Printer } from "lucide-react";
import Link from "next/link";
import QrCode from "@/components/QrCode";
import ExamSlip from "@/components/ExamSlip";
import PasswordChangeCard from "@/components/PasswordChangeCard";
import BooksList from "@/components/BooksList";
import { studentQrUrl, portalOrigin } from "@/lib/qr";
import { dayName, fmtDate, fmtTimeRange, RESULT_STATUS_SHORT } from "@/lib/examHelpers";
import { localISODate, formatDate } from "@/lib/teacherUi";

type TabKey = "overview" | "attendance" | "homework" | "books" | "exams" | "results" | "report" | "fees" | "timetable";

const TABS: { key: TabKey; label: string }[] = [
  { key: "overview", label: "Overview" },
  { key: "attendance", label: "Attendance" },
  { key: "homework", label: "Homework" },
  { key: "books", label: "Books" },
  { key: "exams", label: "Exams" },
  { key: "results", label: "Results" },
  { key: "report", label: "Report Card" },
  { key: "fees", label: "Fees" },
  { key: "timetable", label: "Timetable" },
];

const pillFor = (status: string) =>
  status === "present" ? "pill-green" : status === "late" ? "pill-amber" : status === "leave" ? "pill-gray" : "pill-red";

// Shows everything about one student. Used by both the student and the parent portal.
export default function StudentView({
  student,
  audience,
}: {
  student: any;
  audience: "students" | "parents";
}) {
  const [tab, setTab] = useState<TabKey>("overview");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [attendance, setAttendance] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [results, setResults] = useState<any[]>([]);
  const [fees, setFees] = useState<any[]>([]);
  const [timetable, setTimetable] = useState<any[]>([]);
  const [notices, setNotices] = useState<any[]>([]);
  const [card, setCard] = useState<any>(null);
  const [cardState, setCardState] = useState<"idle" | "loading" | "error">("idle");
  // exam system: results with position, fees with receipts, exam schedule, slip and re-check requests
  const [overview, setOverview] = useState<any>(null);
  const [slipExamId, setSlipExamId] = useState("");
  const [slipData, setSlipData] = useState<any>(null);
  const [slipError, setSlipError] = useState("");
  const [recheckFor, setRecheckFor] = useState("");
  const [recheckReason, setRecheckReason] = useState("");
  const [recheckMsg, setRecheckMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    setOrigin(portalOrigin());
  }, []);

  async function loadOverview() {
    const { ok, data } = await teacherApi(`/api/student/exam-overview?student_id=${student.id}`);
    setOverview(ok ? data : null);
  }

  async function openSlip(examId: string) {
    setSlipExamId(examId);
    setSlipData(null);
    setSlipError("");
    const { ok, data } = await teacherApi(`/api/exam-slips?exam_id=${examId}&student_id=${student.id}`);
    if (ok) setSlipData(data);
    else setSlipError(data.error || "Could not open the slip.");
  }

  async function sendRecheck(resultId: string) {
    setRecheckMsg(null);
    const { ok, data } = await teacherApi("/api/recheck/request", { body: { exam_result_id: resultId, reason: recheckReason } });
    if (!ok) {
      setRecheckMsg({ type: "error", text: data.error || "Could not send the request." });
      return;
    }
    setRecheckMsg({ type: "success", text: "Request sent. The school will look at it." });
    setRecheckFor("");
    setRecheckReason("");
    await loadOverview();
  }

  // Notices are the same for every child, so they load once
  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("notices")
        .select("id, title, created_at")
        .in("audience", ["all", audience])
        .order("created_at", { ascending: false })
        .limit(5);
      setNotices(data || []);
    })();
  }, [audience]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setLoadError("");
      setTab("overview");
      const since = new Date();
      since.setDate(since.getDate() - 30);
      const hasClass = !!student.class_id;

      const [att, asg, res, fee, tt] = await Promise.all([
        supabase
          .from("attendance")
          .select("id, date, status")
          .eq("student_id", student.id)
          .gte("date", localISODate(since))
          .order("date", { ascending: false }),
        hasClass
          ? supabase.from("assignments").select("id, title, subject, due_date").eq("class_id", student.class_id).order("due_date", { ascending: true })
          : Promise.resolve({ data: [] as any[], error: null }),
        supabase.from("exam_results").select("*").eq("student_id", student.id),
        supabase.from("fees").select("*").eq("student_id", student.id),
        hasClass
          ? supabase.from("timetable_entries").select("*, teachers(full_name)").eq("class_id", student.class_id)
          : Promise.resolve({ data: [] as any[], error: null }),
      ]);
      if (cancelled) return;
      if (att.error || asg.error || res.error || fee.error || tt.error) {
        setLoadError("Some information couldn't be loaded. Please check your internet and try again.");
      }
      void loadOverview(); // results with position and fee receipts fill in a moment later; the page is shown at once
      if (cancelled) return;
      setSlipExamId("");
      setSlipData(null);
      setAttendance(att.data || []);
      setAssignments(asg.data || []);
      setResults(res.data || []);
      setFees(fee.data || []);
      setTimetable(tt.data || []);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [student.id, student.class_id]);

  // The report card is fetched the first time its tab is opened
  useEffect(() => {
    if (tab !== "report" || card || cardState === "loading") return;
    (async () => {
      setCardState("loading");
      const { ok, data } = await teacherApi(`/api/report-card?student_id=${student.id}`);
      if (ok && data.students?.[0]) {
        setCard(data);
        setCardState("idle");
      } else setCardState("error");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  if (loading) {
    return (
      <div style={{ display: "grid", gap: 16 }} aria-busy="true">
        <div className="skeleton" style={{ height: 70 }} />
        <div className="skeleton" style={{ height: 120 }} />
        <div className="skeleton" style={{ height: 200 }} />
      </div>
    );
  }

  const now = new Date();
  const todayISO = localISODate(now);
  const todayName = now.toLocaleDateString("en-US", { weekday: "long" });

  // Attendance
  const present = attendance.filter((a) => a.status === "present").length;
  const lateCount = attendance.filter((a) => a.status === "late").length;
  const absent = attendance.filter((a) => a.status === "absent").length;
  const onLeave = attendance.filter((a) => a.status === "leave").length;
  const attPct = attendance.length ? Math.round(((present + lateCount) / attendance.length) * 100) : null;

  // Homework
  const upcoming = assignments.filter((a) => !a.due_date || a.due_date >= todayISO);
  const past = assignments.filter((a) => a.due_date && a.due_date < todayISO).reverse();

  // Results, grouped by exam
  const groups = new Map<string, any[]>();
  results.forEach((r) => {
    const key = `${r.exam_name || "Exam"}${r.term ? ` · ${r.term}` : ""}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(r);
  });
  const scored = results.filter((r) => Number(r.total_marks) > 0);
  const avgScore = scored.length
    ? Math.round(scored.reduce((a, r) => a + (Number(r.marks_obtained) / Number(r.total_marks)) * 100, 0) / scored.length)
    : null;

  // Fees
  const feeRows: any[] = overview
    ? overview.fees
    : fees.map((f) => ({ id: f.id, charge_name: f.charge_name, amount: Number(f.amount) || 0, discount: 0, status: f.status, paid: f.status === "paid" ? Number(f.amount) || 0 : 0, balance: f.status === "paid" ? 0 : Number(f.amount) || 0, payments: [] }));
  const unpaid = feeRows.filter((f) => f.balance > 0);
  const unpaidTotal = unpaid.reduce((a, f) => a + f.balance, 0);

  // Today's classes
  const todaysPeriods = timetable
    .filter((e) => e.day_of_week === todayName)
    .sort((a, b) => a.period_number - b.period_number);

  return (
    <div>
      {loadError && <div className="t-error" role="alert"><span>{loadError}</span></div>}

      <div className="sv-tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.key} role="tab" aria-selected={tab === t.key} className={tab === t.key ? "active" : ""} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === "overview" && (
        <>
          {student.qr_token && origin && (
            <div className="portal-panel" style={{ display: "flex", gap: 14, alignItems: "center" }}>
              <QrCode value={studentQrUrl(origin, student.qr_token)} size={92} />
              <div>
                <h2 style={{ margin: "0 0 4px" }}>My QR code</h2>
                <p className="form-note" style={{ margin: 0 }}>Your ID code. It is printed on your exam slip. Teachers scan it to open your record; nobody can see anything without logging in.</p>
              </div>
            </div>
          )}
          <div className="t-stats">
            <div className="t-stat">
              <div className="icon-badge icon-badge-green"><CalendarCheck size={18} /></div>
              <div>
                <div className="t-stat-num">{attPct === null ? "—" : `${attPct}%`}</div>
                <div className="t-stat-label">Attendance (30 days)</div>
              </div>
            </div>
            <div className="t-stat">
              <div className="icon-badge icon-badge-amber"><BookOpen size={18} /></div>
              <div>
                <div className="t-stat-num">{upcoming.length}</div>
                <div className="t-stat-label">Homework due</div>
              </div>
            </div>
            <div className="t-stat">
              <div className="icon-badge icon-badge-blue"><Award size={18} /></div>
              <div>
                <div className="t-stat-num">{avgScore === null ? "—" : `${avgScore}%`}</div>
                <div className="t-stat-label">Average score</div>
              </div>
            </div>
            <div className="t-stat">
              <div className="icon-badge icon-badge-red"><Wallet size={18} /></div>
              <div>
                <div className="t-stat-num">{unpaid.length === 0 ? "Clear" : `PKR ${unpaidTotal.toLocaleString()}`}</div>
                <div className="t-stat-label">{unpaid.length === 0 ? "No fees due" : "Fees due"}</div>
              </div>
            </div>
          </div>

          <div className="t-grid">
            <div className="portal-panel">
              <h2>Today&apos;s Classes &mdash; {todayName}</h2>
              {todaysPeriods.length === 0 ? (
                <div className="t-empty">
                  <Coffee size={28} />
                  {timetable.length === 0 ? "The timetable hasn't been set up yet." : todayName === "Sunday" ? "No classes today." : "No classes scheduled today."}
                </div>
              ) : (
                todaysPeriods.map((p) => (
                  <div className="t-period" key={p.id}>
                    <div className="t-period-no">{p.period_number}</div>
                    <div>
                      <div className="t-period-subject">{p.subject}</div>
                      <div className="t-period-class">{p.teachers?.full_name || "—"}</div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="portal-panel">
              <h2><Bell size={16} style={{ verticalAlign: "-2px", marginRight: 6 }} />Notices</h2>
              {notices.length === 0 ? (
                <div className="t-empty">No notices posted yet.</div>
              ) : (
                notices.map((n) => (
                  <div className="t-notice" key={n.id}>
                    <div className="t-notice-title">{n.title}</div>
                    <div className="t-notice-date">{formatDate(n.created_at)}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="portal-panel">
            <div className="t-row-between">
              <h2 style={{ margin: 0 }}>Next homework</h2>
              {upcoming.length > 3 && <button className="auth-link sv-link" onClick={() => setTab("homework")}>See all</button>}
            </div>
            {upcoming.length === 0 ? (
              <p>No homework due. Nice!</p>
            ) : (
              upcoming.slice(0, 3).map((a) => (
                <div className="t-period" key={a.id}>
                  <div className="t-period-no"><BookOpen size={16} /></div>
                  <div>
                    <div className="t-period-subject">{a.title}</div>
                    <div className="t-period-class">{a.subject}{a.due_date ? ` · Due ${formatDate(a.due_date)}` : ""}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </>
      )}

      {tab === "attendance" && (
        <>
          <div className="t-stats no-print" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
            <div className="t-stat"><div><div className="t-stat-num">{present}</div><div className="t-stat-label">Present</div></div></div>
            <div className="t-stat"><div><div className="t-stat-num">{lateCount}</div><div className="t-stat-label">Late</div></div></div>
            <div className="t-stat"><div><div className="t-stat-num">{absent}</div><div className="t-stat-label">Absent</div></div></div>
            <div className="t-stat"><div><div className="t-stat-num">{onLeave}</div><div className="t-stat-label">On leave</div></div></div>
          </div>
          <div className="portal-panel no-print">
            <h2>Last 30 days</h2>
            {attendance.length === 0 ? (
              <div className="t-empty"><CalendarDays size={28} />No attendance records yet.</div>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead><tr><th>Date</th><th>Status</th></tr></thead>
                  <tbody>
                    {attendance.map((a) => (
                      <tr key={a.id}>
                        <td>{formatDate(a.date)}</td>
                        <td><span className={`pill ${pillFor(a.status)}`}>{a.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <h2 className="t-section-title no-print">Check any dates and print</h2>
          <AttendanceRegister mode="student" studentId={student.id} />
        </>
      )}

      {tab === "homework" && (
        <>
          <div className="portal-panel">
            <h2>Upcoming</h2>
            {upcoming.length === 0 ? (
              <p>No homework due right now.</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead><tr><th>Subject</th><th>Title</th><th>Due</th></tr></thead>
                  <tbody>
                    {upcoming.map((a) => (
                      <tr key={a.id}><td>{a.subject}</td><td>{a.title}</td><td>{a.due_date ? formatDate(a.due_date) : "—"}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          {past.length > 0 && (
            <div className="portal-panel">
              <h2>Past</h2>
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead><tr><th>Subject</th><th>Title</th><th>Was due</th></tr></thead>
                  <tbody>
                    {past.map((a) => (
                      <tr key={a.id}><td>{a.subject}</td><td>{a.title}</td><td>{formatDate(a.due_date)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {tab === "results" && (
        overview ? (
          overview.exams.length === 0 ? (
            <div className="portal-panel"><div className="t-empty"><Award size={28} />No results are published yet.</div></div>
          ) : (
            <>
              {recheckMsg && <p className={recheckMsg.type === "success" ? "success-text" : "error-text"} role="status">{recheckMsg.text}</p>}
              {overview.exams.map((ex: any, i: number) => (
                <div className="portal-panel" key={ex.exam_id || i}>
                  <div className="t-row-between" style={{ flexWrap: "wrap", gap: 8 }}>
                    <h2 style={{ margin: 0 }}>{ex.name}{ex.term ? ` · ${ex.term}` : ""}</h2>
                    {ex.standing && (
                      <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <span className="pill pill-gray">{ex.standing.total}/{ex.standing.max} · {Math.round(ex.standing.pct)}%</span>
                        <span className="pill pill-green">Position {ex.standing.rank} of {ex.standing.of}</span>
                        <span className={`pill ${ex.standing.result === "PASS" ? "pill-green" : "pill-red"}`}>{ex.standing.result}</span>
                      </span>
                    )}
                  </div>
                  <div style={{ overflowX: "auto", marginTop: 8 }}>
                    <table className="data-table">
                      <thead><tr><th>Subject</th><th>Marks</th><th>%</th><th></th></tr></thead>
                      <tbody>
                        {ex.rows.map((r: any) => (
                          <tr key={r.id}>
                            <td>{r.subject}</td>
                            <td>{r.result_status !== "present" ? <span className={`flag-pill ${r.result_status}`}>{RESULT_STATUS_SHORT[r.result_status] || r.result_status}</span> : `${r.marks_obtained} / ${r.total_marks}`}</td>
                            <td>{r.result_status === "present" && r.total_marks > 0 ? `${Math.round((r.marks_obtained / r.total_marks) * 100)}%` : "—"}</td>
                            <td>
                              {r.result_status === "present" && ex.exam_id && (
                                r.recheck ? (
                                  <span className={`pill ${r.recheck.status === "pending" ? "pill-amber" : r.recheck.status === "approved" ? "pill-green" : "pill-gray"}`} title={r.recheck.admin_note || ""}>
                                    Re-check {r.recheck.status === "pending" ? "requested" : r.recheck.status}
                                    {r.recheck.status === "approved" && r.recheck.new_marks !== null && r.recheck.new_marks !== undefined ? ` (${r.recheck.old_marks} → ${r.recheck.new_marks})` : ""}
                                  </span>
                                ) : (
                                  <button className="btn btn-outline" style={{ padding: "3px 9px", fontSize: "0.75rem" }} onClick={() => { setRecheckFor(recheckFor === r.id ? "" : r.id); setRecheckReason(""); setRecheckMsg(null); }}>Ask for re-check</button>
                                )
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {ex.rows.some((r: any) => r.id === recheckFor) && (
                    <div style={{ marginTop: 10, maxWidth: 420 }}>
                      <div className="form-field">
                        <label htmlFor="rc_reason">Why do you want this mark checked?</label>
                        <input id="rc_reason" value={recheckReason} onChange={(e) => setRecheckReason(e.target.value)} placeholder="For example: one answer was not counted" />
                      </div>
                      <button className="btn btn-primary" onClick={() => sendRecheck(recheckFor)}>Send request</button>{" "}
                      <button className="btn btn-outline" onClick={() => setRecheckFor("")}>Cancel</button>
                    </div>
                  )}
                </div>
              ))}
            </>
          )
        ) : (
          results.length === 0 ? (
            <div className="portal-panel"><div className="t-empty"><Award size={28} />No results recorded yet.</div></div>
          ) : (
            Array.from(groups.entries()).map(([examName, rows]) => {
              const got = rows.reduce((a, r) => a + (Number(r.marks_obtained) || 0), 0);
              const max = rows.reduce((a, r) => a + (Number(r.total_marks) || 0), 0);
              return (
                <div className="portal-panel" key={examName}>
                  <div className="t-row-between">
                    <h2 style={{ margin: 0 }}>{examName}</h2>
                    {max > 0 && <span className="pill pill-green">{got}/{max} · {Math.round((got / max) * 100)}%</span>}
                  </div>
                  <div style={{ overflowX: "auto", marginTop: 8 }}>
                    <table className="data-table">
                      <thead><tr><th>Subject</th><th>Marks</th><th>%</th></tr></thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id}>
                            <td>{r.subject}</td>
                            <td>{r.marks_obtained} / {r.total_marks}</td>
                            <td>{Number(r.total_marks) > 0 ? `${Math.round((Number(r.marks_obtained) / Number(r.total_marks)) * 100)}%` : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })
          )
        )
      )}

      {tab === "books" && <BooksList studentId={student.id} />}

      {tab === "overview" && <PasswordChangeCard />}

      {tab === "exams" && (
        <>
          <div className="portal-panel no-print">
            <h2>Upcoming Exam Papers</h2>
            {!overview || overview.schedule.length === 0 ? (
              <div className="t-empty"><CalendarDays size={28} />No exam papers are scheduled right now.</div>
            ) : (
              overview.schedule.map((ex: any) => (
                <div key={ex.exam_id} style={{ marginBottom: 16 }}>
                  <div className="t-row-between" style={{ flexWrap: "wrap", gap: 8 }}>
                    <strong>{ex.exam_name}{ex.term ? ` · ${ex.term}` : ""}</strong>
                    <button className="btn btn-outline" style={{ padding: "4px 10px", fontSize: "0.78rem" }} onClick={() => openSlip(ex.exam_id)}>View / print my exam slip</button>
                  </div>
                  <div style={{ overflowX: "auto" }}>
                    <table className="data-table">
                      <thead><tr><th>Date</th><th>Day</th><th>Time</th><th>Subject</th><th>Room</th></tr></thead>
                      <tbody>
                        {ex.papers.map((p: any) => (
                          <tr key={p.id}><td>{fmtDate(p.exam_date)}</td><td>{dayName(p.exam_date)}</td><td>{fmtTimeRange(p.start_time, p.end_time)}</td><td>{p.subject}</td><td>{p.room || "—"}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))
            )}
          </div>

          {slipError && <div className="t-error no-print" role="alert"><span>{slipError}</span></div>}
          {slipExamId && !slipData && !slipError && <div className="skeleton no-print" style={{ height: 200 }} />}
          {slipData && slipData.slips[0] && (
            slipData.slips[0].blocked ? (
              <div className="slip-blocked no-print">
                Your exam slip is on hold because the exam fee is not fully paid (PKR {Number(slipData.slips[0].balance).toLocaleString()} left). Please pay at the school office and the slip will open here.
              </div>
            ) : (
              <>
                <div className="no-print" style={{ marginBottom: 12 }}>
                  <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print / Save as PDF</button>
                </div>
                <div className="rc-preview">
                  <ExamSlip slip={slipData.slips[0]} examName={slipData.exam.name} term={slipData.exam.term} yearLabel={slipData.year_label} />
                </div>
              </>
            )
          )}
        </>
      )}

      {tab === "report" && (
        cardState === "error" ? (
          <div className="t-error" role="alert"><span>The report card couldn&apos;t be loaded. Please try again later.</span></div>
        ) : !card ? (
          <div className="skeleton" style={{ height: 300 }} />
        ) : (
          <>
            <div className="no-print" style={{ marginBottom: 12 }}>
              <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print / Save as PDF</button>
            </div>
            <div className="rc-preview">
              <ReportCard student={card.students[0]} bands={card.bands} yearLabel={card.year_label} />
            </div>
          </>
        )
      )}

      {tab === "fees" && (
        <div className="portal-panel">
          <div className="t-row-between">
            <h2 style={{ margin: 0 }}>Fees</h2>
            {feeRows.length > 0 && (
              <span className={`pill ${unpaid.length === 0 ? "pill-green" : "pill-red"}`}>
                {unpaid.length === 0 ? "All clear" : `PKR ${unpaidTotal.toLocaleString()} due`}
              </span>
            )}
          </div>
          {feeRows.length === 0 ? (
            <div className="t-empty"><Receipt size={28} />No fee records yet.</div>
          ) : (
            <div style={{ overflowX: "auto", marginTop: 8 }}>
              <table className="data-table">
                <thead><tr><th>Charge</th><th>Amount</th><th>Paid</th><th>Balance</th><th>Status</th><th>Receipts</th></tr></thead>
                <tbody>
                  {feeRows.map((f) => (
                    <tr key={f.id}>
                      <td>{f.charge_name}{f.discount > 0 && <div style={{ fontSize: "0.72rem", color: "var(--muted)" }}>Discount PKR {Number(f.discount).toLocaleString()}</div>}</td>
                      <td>PKR {Number(f.amount).toLocaleString()}</td>
                      <td>PKR {Number(f.paid).toLocaleString()}</td>
                      <td>PKR {Number(f.balance).toLocaleString()}</td>
                      <td><span className={`pill ${f.balance <= 0 ? "pill-green" : f.paid > 0 ? "pill-amber" : "pill-red"}`}>{f.balance <= 0 ? "paid" : f.paid > 0 ? "part paid" : "unpaid"}</span></td>
                      <td>{(f.payments || []).map((p: any) => <div key={p.id}><Link href={`/receipt/${p.id}`} target="_blank" style={{ color: "var(--accent-2)", fontSize: "0.8rem" }}>{p.receipt_no}</Link></div>)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === "timetable" && (
        <div className="portal-panel">
          <h2><Clock size={16} style={{ verticalAlign: "-2px", marginRight: 6 }} />Weekly Timetable</h2>
          <TimetableGrid entries={timetable} showTeacher />
        </div>
      )}
    </div>
  );
}
