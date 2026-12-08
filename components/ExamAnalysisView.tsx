"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { teacherApi } from "@/lib/teacherApi";
import PrintHeader from "@/components/PrintHeader";

const Bar = ({ value }: { value: number | null }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
    <div className="bar-track" style={{ flex: 1 }}><div className="bar-fill" style={{ width: `${Math.max(0, Math.min(100, value || 0))}%` }} /></div>
    <span style={{ minWidth: 40, fontSize: "0.82rem" }}>{value === null ? "\u2014" : `${value}%`}</span>
  </div>
);

// Result analysis screen. "exams" is the list to choose from, "apiPath" returns the analysis of one exam.
export default function ExamAnalysisView({ exams, apiPath }: { exams: any[]; apiPath: string }) {
  const [examId, setExamId] = useState("");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    if (!examId) return;
    setLoading(true);
    teacherApi(`${apiPath}?exam_id=${examId}`).then(({ ok, data: d }) => {
      setLoading(false);
      if (ok) setData(d); else setError(d.error || "Could not load.");
    });
  }, [examId, apiPath]);

  return (
    <>
      <div className="no-print">
        <div className="portal-panel" style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div className="form-field" style={{ margin: 0, minWidth: 240 }}>
            <label htmlFor="ea_exam">Exam</label>
            <select id="ea_exam" value={examId} onChange={(e) => setExamId(e.target.value)}>
              <option value="">Select an exam&hellip;</option>
              {exams.map((e) => <option key={e.id} value={e.id}>{e.name}{e.term ? ` (${e.term})` : ""}</option>)}
            </select>
          </div>
          {data && <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print analysis</button>}
        </div>
        {error && <p className="error-text">{error}</p>}
        {loading && <div className="skeleton" style={{ height: 160 }} />}
      </div>

      {data && (
        <>
          <PrintHeader title={`Result analysis: ${data.exam.name}`} />
          <p className="form-note">{data.exam.name} · pass mark {data.pass_percentage}% · weak list: failed any subject or below {data.weak_line}%</p>
          {data.classes.length === 0 && <div className="portal-panel"><p>No papers or results for this exam yet.</p></div>}
          {data.classes.map((c: any) => (
            <div className="portal-panel" key={c.class_id} style={{ breakInside: "avoid" }}>
              <h2>Class {c.class_label}</h2>
              {c.with_results === 0 ? <p>No marks entered yet.</p> : (
                <>
                  <div className="t-stats">
                    <div className="t-stat"><div><div className="t-stat-num">{c.pass_percent}%</div><div className="t-stat-label">Pass ({c.pass} of {c.with_results})</div></div></div>
                    <div className="t-stat"><div><div className="t-stat-num">{c.average}%</div><div className="t-stat-label">Class average</div></div></div>
                    <div className="t-stat"><div><div className="t-stat-num">{c.highest}%</div><div className="t-stat-label">Highest</div></div></div>
                    <div className="t-stat"><div><div className="t-stat-num">{c.lowest}%</div><div className="t-stat-label">Lowest</div></div></div>
                  </div>

                  <h3 style={{ fontSize: "0.95rem", margin: "6px 0" }}>Top three</h3>
                  <table className="data-table" style={{ marginBottom: 14 }}>
                    <thead><tr><th>Position</th><th>Student</th><th>Roll</th><th>Marks</th><th>%</th></tr></thead>
                    <tbody>
                      {c.top.map((t: any, i: number) => <tr key={i}><td><strong>{t.rank}</strong></td><td>{t.name}</td><td>{t.roll_no}</td><td>{t.total}/{t.max}</td><td>{t.pct}%</td></tr>)}
                    </tbody>
                  </table>

                  <h3 style={{ fontSize: "0.95rem", margin: "6px 0" }}>Subject-wise</h3>
                  <table className="data-table" style={{ marginBottom: 14 }}>
                    <thead><tr><th>Subject</th><th style={{ minWidth: 150 }}>Average</th><th>Pass %</th><th>Absent</th></tr></thead>
                    <tbody>
                      {c.subjects.map((s: any) => <tr key={s.name}><td>{s.name}</td><td><Bar value={s.average} /></td><td>{s.pass_percent === null ? "\u2014" : `${s.pass_percent}%`}</td><td>{s.absent || 0}</td></tr>)}
                    </tbody>
                  </table>

                  <h3 style={{ fontSize: "0.95rem", margin: "6px 0" }}>Weak students ({c.weak.length})</h3>
                  {c.weak.length === 0 ? <p>None. Everyone is above the line.</p> : (
                    <table className="data-table">
                      <thead><tr><th>Student</th><th>Roll</th><th>%</th><th>Failed in</th></tr></thead>
                      <tbody>
                        {c.weak.map((w: any, i: number) => <tr key={i}><td>{w.name}</td><td>{w.roll_no}</td><td>{w.pct}%</td><td>{w.failed.length ? w.failed.join(", ") : "\u2014"}</td></tr>)}
                      </tbody>
                    </table>
                  )}
                </>
              )}
            </div>
          ))}
        </>
      )}
    </>
  );
}
