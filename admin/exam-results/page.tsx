"use client";

import { useCallback, useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { teacherApi } from "@/lib/teacherApi";
import { useAdmin } from "@/lib/useAdmin";
import { fmtDate } from "@/lib/examHelpers";

const STEPS = [
  { key: "open", label: "Marks open", hint: "Teachers can enter and change marks. Students cannot see anything." },
  { key: "locked", label: "Locked", hint: "Marks are frozen so you can check them. Students still cannot see anything." },
  { key: "published", label: "Published", hint: "Students and parents can see the marks, position and report card." },
];

export default function ExamResultsPage() {
  const { loading: authLoading, fullName } = useAdmin();
  const [exams, setExams] = useState<any[]>([]);
  const [pass, setPass] = useState("33");
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const [a, b] = await Promise.all([teacherApi("/api/admin/exam-results-overview"), teacherApi("/api/admin/pass-mark")]);
    if (a.ok) setExams(a.data.exams || []);
    else setMsg({ type: "error", text: a.data.error || "Could not load." });
    if (b.ok) setPass(String(b.data.pass_percentage));
    setLoaded(true);
  }, []);

  useEffect(() => { if (!authLoading) load(); }, [authLoading, load]);

  async function setStatus(exam: any, status: string) {
    setMsg(null);
    const missing = exam.papers.filter((p: any) => p.entered < p.expected).length;
    if (status === "published") {
      const warn = missing > 0 ? `\n\n${missing} paper(s) still have marks missing for some students.` : "";
      if (!window.confirm(`Publish "${exam.name}"? Students and parents will be able to see the results.${warn}`)) return;
    }
    const { ok, data } = await teacherApi("/api/admin/set-results-status", { body: { exam_id: exam.id, status } });
    setMsg(ok ? { type: "success", text: `${exam.name} is now ${status}.` } : { type: "error", text: data.error || "Could not change." });
    if (ok) await load();
  }

  async function savePass() {
    const { ok, data } = await teacherApi("/api/admin/pass-mark", { body: { pass_percentage: pass } });
    setMsg(ok ? { type: "success", text: `Pass mark set to ${data.pass_percentage}%.` } : { type: "error", text: data.error || "Could not save." });
  }

  if (authLoading || !loaded) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="exam-results" fullName={fullName}>
      <h1 style={{ fontSize: "1.4rem", marginBottom: 16 }}>Publish Results</h1>
      {msg && <p className={msg.type === "success" ? "success-text" : "error-text"} role="status">{msg.text}</p>}

      <div className="portal-panel" style={{ maxWidth: 520 }}>
        <h2>Pass Mark</h2>
        <p className="form-note" style={{ marginTop: 0 }}>A student fails a subject below this percentage. Used for pass/fail, report cards and the weak-student list.</p>
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
          <div className="form-field" style={{ margin: 0 }}>
            <label htmlFor="pm">Pass mark (%)</label>
            <input id="pm" type="number" min="1" max="100" value={pass} onChange={(e) => setPass(e.target.value)} style={{ maxWidth: 110 }} />
          </div>
          <button className="btn btn-outline" onClick={savePass}>Save</button>
        </div>
      </div>

      {exams.length === 0 && <div className="portal-panel"><p>No exams made in Exam Scheduling yet.</p></div>}

      {exams.map((e) => {
        const total = e.papers.length;
        const done = e.papers.filter((p: any) => p.expected > 0 && p.entered >= p.expected).length;
        return (
          <div className="portal-panel" key={e.id}>
            <div className="t-row-between" style={{ flexWrap: "wrap", gap: 10 }}>
              <h2 style={{ margin: 0 }}>{e.name}{e.term ? ` (${e.term})` : ""}</h2>
              <span className={`pill ${e.status === "published" ? "pill-green" : e.status === "locked" ? "pill-amber" : "pill-gray"}`}>{STEPS.find((s) => s.key === e.status)?.label}</span>
            </div>
            <p className="form-note">{STEPS.find((s) => s.key === e.status)?.hint} Marks entered for {done} of {total} papers.</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
              {e.status !== "open" && <button className="btn btn-outline" onClick={() => setStatus(e, "open")}>Re-open for teachers</button>}
              {e.status === "open" && <button className="btn btn-outline" onClick={() => setStatus(e, "locked")}>Lock marks</button>}
              {e.status !== "published" && <button className="btn btn-primary" onClick={() => setStatus(e, "published")}>Publish results</button>}
              {e.status === "published" && <button className="btn btn-outline" onClick={() => setStatus(e, "locked")}>Hide from students (lock)</button>}
            </div>
            {total > 0 && (
              <div style={{ overflowX: "auto" }}>
                <table className="data-table">
                  <thead><tr><th>Class</th><th>Subject</th><th>Paper date</th><th>Marks entered</th></tr></thead>
                  <tbody>
                    {e.papers.map((p: any) => (
                      <tr key={p.id}>
                        <td>{p.class_label}</td>
                        <td>{p.subject}</td>
                        <td>{p.exam_date ? fmtDate(p.exam_date) : "\u2014"}</td>
                        <td>
                          {p.entered}/{p.expected}{" "}
                          {p.expected > 0 && p.entered >= p.expected ? <span className="pill pill-green">Complete</span> : <span className="pill pill-amber">Missing</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </AdminLayout>
  );
}
