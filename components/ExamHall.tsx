"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import QrScanner, { ScanResult } from "@/components/QrScanner";
import { teacherApi } from "@/lib/teacherApi";
import { extractToken } from "@/lib/qr";
import { dayName, fmtDate, fmtTimeRange } from "@/lib/examHelpers";

type Flash = { kind: "ok" | "bad" | "warn"; text: string; token?: string } | null;

// Exam hall: scan each student's QR at the door to mark them present, see who is missing,
// or scan any student's QR to open their record.
export default function ExamHall() {
  const router = useRouter();
  const [exams, setExams] = useState<any[]>([]);
  const [papers, setPapers] = useState<any[]>([]);
  const [examId, setExamId] = useState("");
  const [paperId, setPaperId] = useState("");
  const [roster, setRoster] = useState<any>(null);
  const [mode, setMode] = useState<"hall" | "lookup">("hall");
  const [flash, setFlash] = useState<Flash>(null);
  const [manual, setManual] = useState("");
  const [duties, setDuties] = useState<any[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const [a, d] = await Promise.all([teacherApi("/api/exam-hall/papers"), teacherApi("/api/teacher/my-duties")]);
      if (a.ok) setExams(a.data.exams || []);
      else setError(a.data.error || "Could not load the exams.");
      if (d.ok) setDuties(d.data.duties || []);
    })();
  }, []);

  useEffect(() => {
    setPaperId(""); setRoster(null); setPapers([]);
    if (!examId) return;
    teacherApi(`/api/exam-hall/papers?exam_id=${examId}`).then(({ ok, data }) => ok && setPapers(data.papers || []));
  }, [examId]);

  const loadRoster = useCallback(async () => {
    if (!paperId) { setRoster(null); return; }
    const { ok, data } = await teacherApi(`/api/exam-hall/roster?exam_subject_id=${paperId}`);
    if (ok) setRoster(data); else setError(data.error || "Could not load the class list.");
  }, [paperId]);

  useEffect(() => { loadRoster(); }, [loadRoster]);

  // interactive = false while scanning continuously: no pop-up, the camera keeps going
  async function mark(body: any, interactive = true): Promise<ScanResult> {
    const { ok, data } = await teacherApi("/api/exam-hall/mark", { body: { exam_subject_id: paperId, ...body } });
    if (ok) {
      const label = data.status === "present" ? "marked present" : data.status === "absent" ? "marked absent" : "mark cleared";
      const r = { kind: "ok" as const, text: `${data.student.full_name} (Roll ${data.student.roll_no}) ${label}.` };
      setFlash(r);
      await loadRoster();
      return r;
    }
    if (data.needs_override) {
      if (!interactive) {
        const r = { kind: "warn" as const, text: `${data.student.full_name}: exam fee unpaid. Not marked. Tap Present in the list to allow.` };
        setFlash(r);
        return r;
      }
      setFlash({ kind: "warn", text: data.error, token: body.token || "" });
      if (window.confirm(`${data.error}\n\nLet this student sit anyway?`)) return mark({ ...body, override: true });
      return;
    }
    const r = { kind: "bad" as const, text: data.error || "Could not mark." };
    setFlash(r);
    return r;
  }

  const onScan = useCallback(
    async (text: string): Promise<ScanResult> => {
      const token = extractToken(text);
      if (!token) { const r = { kind: "bad" as const, text: "This is not a student QR code." }; setFlash(r); return r; }
      if (mode === "lookup") { router.push(`/s/${token}`); return { kind: "ok", text: "Opening the student record…" }; }
      if (!paperId) { const r = { kind: "warn" as const, text: "Choose the exam and paper first." }; setFlash(r); return r; }
      return mark({ token, status: "present" }, false);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mode, paperId, router]
  );

  async function submitManual(e: React.FormEvent) {
    e.preventDefault();
    const token = extractToken(manual);
    if (!token) { setFlash({ kind: "bad", text: "That is not a valid student code." }); return; }
    setManual("");
    await onScan(token);
  }

  const missing = roster ? roster.students.filter((s: any) => s.status !== "present") : [];

  return (
    <div>
      {error && <p className="error-text" role="alert">{error}</p>}

      {duties.length > 0 && (
        <div className="portal-panel">
          <h2>My Invigilation Duties</h2>
          {duties.map((d) => (
            <div key={d.id} className="hall-row">
              <div><strong>{dayName(d.duty_date).slice(0, 3)} {fmtDate(d.duty_date)}</strong> · {fmtTimeRange(d.start_time, d.end_time)}</div>
              <div style={{ marginLeft: "auto", textAlign: "right" }}>{d.room || "Room not set"}<div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>{d.exam_name}</div></div>
            </div>
          ))}
        </div>
      )}

      <div className="portal-panel">
        <div className="chip-row">
          <button className={`rc-chip ${mode === "hall" ? "on" : ""}`} onClick={() => setMode("hall")}>Mark exam attendance</button>
          <button className={`rc-chip ${mode === "lookup" ? "on" : ""}`} onClick={() => setMode("lookup")}>Look up a student</button>
        </div>

        {mode === "hall" && (
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="eh_exam">Exam</label>
              <select id="eh_exam" value={examId} onChange={(e) => setExamId(e.target.value)}>
                <option value="">Select&hellip;</option>
                {exams.map((e) => <option key={e.id} value={e.id}>{e.name}{e.term ? ` (${e.term})` : ""}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="eh_paper">Paper</label>
              <select id="eh_paper" value={paperId} onChange={(e) => setPaperId(e.target.value)} disabled={!examId}>
                <option value="">Select&hellip;</option>
                {papers.map((p) => <option key={p.id} value={p.id}>{dayName(p.exam_date).slice(0, 3)} {fmtDate(p.exam_date)} · Class {p.class_label} · {p.subject}</option>)}
              </select>
            </div>
          </div>
        )}

        {(mode === "lookup" || paperId) && (
          <>
            <QrScanner onScan={onScan} />
            <form onSubmit={submitManual} style={{ display: "flex", gap: 8, marginTop: 12, maxWidth: 420 }}>
              <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Or paste the QR code / link here" aria-label="QR code or link" />
              <button className="btn btn-outline" type="submit">Go</button>
            </form>
          </>
        )}
        {flash && <div className={`hall-flash ${flash.kind}`} role="status">{flash.text}</div>}
      </div>

      {mode === "hall" && roster && (
        <div className="portal-panel">
          <h2>{roster.paper.subject} · Class {roster.paper.class_label}</h2>
          <p className="form-note" style={{ marginTop: 0 }}>
            {fmtDate(roster.paper.exam_date)} · {fmtTimeRange(roster.paper.start_time, roster.paper.end_time)}{roster.paper.room ? ` · ${roster.paper.room}` : ""}
          </p>
          <div className="chip-row">
            <span className="pill pill-green">{roster.counts.present} present</span>
            <span className="pill pill-red">{roster.counts.absent} absent</span>
            <span className="pill pill-gray">{missing.length - roster.counts.absent} not yet marked</span>
          </div>
          {roster.students.map((s: any) => (
            <div className="hall-row" key={s.id}>
              <span className="att-roll">{s.roll_no}</span>
              <span className="att-name" style={{ flex: 1 }}>{s.full_name}{s.fee_due > 0 && <span className="pill pill-red" style={{ marginLeft: 6 }}>Fee due</span>}</span>
              {s.status === "present" ? <span className="pill pill-green">Present</span> : s.status === "absent" ? <span className="pill pill-red">Absent</span> : <span className="pill pill-gray">&mdash;</span>}
              <button className="btn btn-outline" style={{ padding: "3px 9px", fontSize: "0.75rem" }} onClick={() => mark({ student_id: s.id, status: s.status === "present" ? "clear" : "present" })}>{s.status === "present" ? "Undo" : "Present"}</button>
              {s.status !== "absent" && <button className="btn btn-outline" style={{ padding: "3px 9px", fontSize: "0.75rem" }} onClick={() => mark({ student_id: s.id, status: "absent" })}>Absent</button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
