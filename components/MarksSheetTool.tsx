"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import SchoolLogo from "@/components/SchoolLogo";
import { teacherApi } from "@/lib/teacherApi";
import { dayName, fmtDate, fmtTimeRange } from "@/lib/examHelpers";
import { useSchool } from "@/components/SchoolProvider";

type Sheet = { paper: any; students: any[] };

// Printable blank marks sheets: class list with an empty box for the marks, for one paper or all papers of a class.
export default function MarksSheetTool() {
  const school = useSchool();
  const [exams, setExams] = useState<any[]>([]);
  const [examId, setExamId] = useState("");
  const [papers, setPapers] = useState<any[]>([]);
  const [classFilter, setClassFilter] = useState("");
  const [paperId, setPaperId] = useState("");
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    teacherApi("/api/exam-hall/papers").then(({ ok, data }) => {
      if (ok) setExams(data.exams || []);
      else setError(data.error || "Could not load the exams.");
    });
  }, []);

  useEffect(() => {
    setPapers([]); setClassFilter(""); setPaperId(""); setSheets([]);
    if (!examId) return;
    teacherApi(`/api/exam-hall/papers?exam_id=${examId}`).then(({ ok, data }) => ok && setPapers(data.papers || []));
  }, [examId]);

  useEffect(() => { setPaperId(""); setSheets([]); }, [classFilter]);

  const classOptions = Array.from(new Map(papers.map((p) => [p.class_id, p.class_label])).entries());
  const classPapers = papers.filter((p) => !classFilter || String(p.class_id) === classFilter);

  async function build() {
    const wanted = paperId === "all" ? classPapers : classPapers.filter((p) => p.id === paperId);
    if (wanted.length === 0) return;
    setLoading(true); setError(""); setSheets([]);
    const out: Sheet[] = [];
    for (const p of wanted) {
      const { ok, data } = await teacherApi(`/api/exam-hall/roster?exam_subject_id=${p.id}`);
      if (!ok) { setError(data.error || "Could not load a class list."); break; }
      out.push({ paper: data.paper, students: data.students });
    }
    setSheets(out);
    setLoading(false);
  }

  return (
    <div>
      <div className="no-print">
        <div className="portal-panel">
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="ms_exam">Exam</label>
              <select id="ms_exam" value={examId} onChange={(e) => setExamId(e.target.value)}>
                <option value="">Select&hellip;</option>
                {exams.map((e) => <option key={e.id} value={e.id}>{e.name}{e.term ? ` (${e.term})` : ""}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="ms_class">Class</label>
              <select id="ms_class" value={classFilter} onChange={(e) => setClassFilter(e.target.value)} disabled={!examId}>
                <option value="">All classes</option>
                {classOptions.map(([id, label]) => <option key={String(id)} value={String(id)}>{label}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="ms_paper">Paper</label>
              <select id="ms_paper" value={paperId} onChange={(e) => setPaperId(e.target.value)} disabled={!examId}>
                <option value="">Select&hellip;</option>
                {classPapers.length > 1 && <option value="all">All {classPapers.length} papers shown</option>}
                {classPapers.map((p) => <option key={p.id} value={p.id}>Class {p.class_label} · {p.subject} · {fmtDate(p.exam_date)}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn btn-outline" onClick={build} disabled={!paperId || loading}>{loading ? "Loading…" : "Show sheets"}</button>
            {sheets.length > 0 && <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print {sheets.length} sheet{sheets.length === 1 ? "" : "s"}</button>}
          </div>
          {error && <p className="error-text" role="alert">{error}</p>}
        </div>
      </div>

      {sheets.map((sh) => (
        <div className="marks-sheet" key={sh.paper.id}>
          <div className="ms-head">
            <SchoolLogo size={60} hd className="ms-logo" />
            <div className="ms-school">{school.name}</div>
            <div className="ms-title">MARKS SHEET</div>
            <div>{sh.paper.exam_name}</div>
          </div>
          <div className="ms-meta">
            <div><span>Class</span><strong>{sh.paper.class_label}</strong></div>
            <div><span>Subject</span><strong>{sh.paper.subject}</strong></div>
            <div><span>Max marks</span><strong>{sh.paper.max_marks ?? "\u2014"}</strong></div>
            <div><span>Paper</span><strong>{dayName(sh.paper.exam_date).slice(0, 3)} {fmtDate(sh.paper.exam_date)}, {fmtTimeRange(sh.paper.start_time, sh.paper.end_time)}</strong></div>
          </div>
          <table className="ms-table">
            <thead>
              <tr><th style={{ width: 34 }}>#</th><th style={{ width: 50 }}>Roll</th><th style={{ textAlign: "left" }}>Student</th><th style={{ width: 90 }}>Marks</th><th style={{ width: 50 }}>Abs.</th><th style={{ width: 120 }}>Remarks</th></tr>
            </thead>
            <tbody>
              {sh.students.map((s, i) => (
                <tr key={s.id}>
                  <td>{i + 1}</td><td>{s.roll_no}</td><td style={{ textAlign: "left" }}>{s.full_name}</td><td></td><td></td><td></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="ms-sign">
            <div><span />Subject teacher</div>
            <div><span />Checked by</div>
            <div><span />Head Master</div>
          </div>
        </div>
      ))}
    </div>
  );
}
