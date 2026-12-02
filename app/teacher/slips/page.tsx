"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { useTeacher } from "@/components/TeacherShell";
import ClassSelect from "@/components/ClassSelect";
import ExamSlip, { Slip } from "@/components/ExamSlip";
import { teacherApi } from "@/lib/teacherApi";

// Teachers print exam slips for their own classes.
export default function TeacherSlipsPage() {
  const { classes, myClassIds } = useTeacher();
  const [exams, setExams] = useState<any[]>([]);
  const [examId, setExamId] = useState("");
  const [classId, setClassId] = useState(myClassIds[0] || "");
  const [data, setData] = useState<{ exam: any; year_label: string; slips: Slip[] } | null>(null);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [includeBlocked, setIncludeBlocked] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    teacherApi("/api/exam-hall/papers").then(({ ok, data: d }) => {
      if (ok) setExams(d.exams || []);
      else setError(d.error || "Could not load the exams.");
    });
  }, []);

  const load = useCallback(async () => {
    setData(null);
    setError("");
    if (!examId || !classId) return;
    setLoading(true);
    const { ok, data: d } = await teacherApi(`/api/exam-slips?exam_id=${examId}&class_id=${classId}`);
    setLoading(false);
    if (!ok) {
      setError(d.error || "Could not load the slips.");
      return;
    }
    setData(d);
    const p: Record<string, boolean> = {};
    (d.slips as Slip[]).forEach((s) => (p[s.student.id] = !s.blocked));
    setPicked(p);
  }, [examId, classId]);

  useEffect(() => {
    load();
  }, [load]);

  const slips = data?.slips || [];
  const blockedCount = slips.filter((s) => s.blocked).length;
  const toPrint = useMemo(() => slips.filter((s) => picked[s.student.id] && (includeBlocked || !s.blocked)), [slips, picked, includeBlocked]);

  return (
    <div className="portal-main">
      <div className="no-print">
        <h1 className="t-page-title">Exam Slips</h1>
        <div className="portal-panel">
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="ts_exam">Exam</label>
              <select id="ts_exam" value={examId} onChange={(e) => setExamId(e.target.value)}>
                <option value="">Select&hellip;</option>
                {exams.map((e) => <option key={e.id} value={e.id}>{e.name}{e.term ? ` (${e.term})` : ""}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="ts_class">Class</label>
              <ClassSelect id="ts_class" value={classId} onChange={setClassId} classes={classes} myClassIds={myClassIds} />
            </div>
          </div>
          <p className="t-hint" style={{ marginBottom: 0 }}>You can print slips only for your own classes. Untick the students you do not need.</p>
        </div>

        {error && <div className="t-error" role="alert"><span>{error}</span></div>}
        {loading && <div className="skeleton" style={{ height: 140 }} />}

        {slips.length > 0 && (
          <div className="portal-panel">
            <div className="t-row-between" style={{ flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
              <h2 style={{ margin: 0 }}>{toPrint.length} of {slips.length} selected</h2>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn btn-outline" onClick={() => setPicked(Object.fromEntries(slips.map((s) => [s.student.id, includeBlocked || !s.blocked])))}>All</button>
                <button className="btn btn-outline" onClick={() => setPicked({})}>None</button>
                <button className="btn btn-primary" onClick={() => window.print()} disabled={toPrint.length === 0}><Printer size={15} /> Print {toPrint.length}</button>
              </div>
            </div>
            {blockedCount > 0 && (
              <div className="slip-blocked">
                {blockedCount} student{blockedCount === 1 ? " has" : "s have"} an unpaid exam fee, so the slip is held back.
                <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6 }}>
                  <input type="checkbox" checked={includeBlocked} onChange={(e) => setIncludeBlocked(e.target.checked)} /> Print them anyway
                </label>
              </div>
            )}
            {slips.map((s) => (
              <label className="rc-row" key={s.student.id} style={{ cursor: "pointer" }}>
                <span className="rc-pick">
                  <input type="checkbox" checked={!!picked[s.student.id]} onChange={(e) => setPicked((p) => ({ ...p, [s.student.id]: e.target.checked }))} />
                  <span className="att-roll">{s.student.roll_no}</span>
                  <span className="att-name">{s.student.full_name}</span>
                </span>
                {s.blocked && <span className="pill pill-red">Fee due</span>}
                {s.papers.length === 0 && <span className="pill pill-amber">No papers</span>}
              </label>
            ))}
          </div>
        )}
      </div>

      <div className="print-only">
        {toPrint.map((s) => (
          <ExamSlip key={s.student.id} slip={s} examName={data!.exam.name} term={data!.exam.term} yearLabel={data!.year_label} />
        ))}
      </div>
    </div>
  );
}
