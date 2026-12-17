"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useParams } from "@/lib/routeParams";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { fetchClasses } from "@/lib/classes";
import AdminLayout from "@/components/AdminLayout";
import { teacherApi } from "@/lib/teacherApi";
import { dayName, fmtDate, fmtTimeRange } from "@/lib/examHelpers";

const classText = (c: any) => c?.name || [c?.grade, c?.section].filter(Boolean).join("-");

export default function ExamDetailPage() {
  const router = useRouter();
  const params = useParams();
  const examId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState("");
  const [exam, setExam] = useState<any>(null);
  const [classes, setClasses] = useState<any[]>([]);
  const [subjects, setSubjects] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);

  const [classIds, setClassIds] = useState<string[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [maxMarks, setMaxMarks] = useState("100");
  const [examDate, setExamDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("12:00");
  const [room, setRoom] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // inline editing of an existing paper
  const [editId, setEditId] = useState("");
  const [eDate, setEDate] = useState("");
  const [eStart, setEStart] = useState("");
  const [eEnd, setEEnd] = useState("");
  const [eRoom, setERoom] = useState("");
  const [eMarks, setEMarks] = useState("");

  async function loadAssignments() {
    const { data } = await supabase.from("exam_subjects").select("*, classes(name, grade, section), subjects(name)").eq("exam_id", examId);
    const list = (data || []).slice().sort((a: any, b: any) =>
      String(a.exam_date || "9999").localeCompare(String(b.exam_date || "9999")) ||
      String(a.start_time || "").localeCompare(String(b.start_time || "")) ||
      classText(a.classes).localeCompare(classText(b.classes), undefined, { numeric: true })
    );
    setAssignments(list);
  }

  useEffect(() => {
    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData.session;
      if (!session) { router.replace("/login"); return; }
      const { data: profile } = await supabase.from("profiles").select("role, full_name").eq("id", session.user.id).single();
      if (!profile || profile.role !== "admin") { router.replace(profile?.role ? `/${profile.role}` : "/login"); return; }
      setFullName(profile.full_name);

      const [{ data: examRow }, { data: classData }, { data: subjectData }] = await Promise.all([
        supabase.from("exams").select("*").eq("id", examId).single(),
        fetchClasses(),
        supabase.from("subjects").select("*").order("name"),
      ]);
      setExam(examRow);
      setClasses(classData || []);
      setSubjects(subjectData || []);
      if (examRow?.start_date) setExamDate(examRow.start_date);
      await loadAssignments();
      setLoading(false);
    })();
  }, [router, examId]);

  // Sends a change; if the server only has warnings (room in use, date outside the exam period) the admin can accept them.
  async function sendWithWarning(path: string, body: any) {
    let { ok, data } = await teacherApi(path, { body });
    if (!ok && data?.warning) {
      if (window.confirm(`${(data.warnings || []).join("\n")}\n\nDo it anyway?`)) {
        ({ ok, data } = await teacherApi(path, { body: { ...body, force: true } }));
      } else {
        return { ok: false, data: { error: "Not saved." } };
      }
    }
    return { ok, data };
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (classIds.length === 0) { setMessage({ type: "error", text: "Choose at least one class." }); return; }
    setSubmitting(true);
    setMessage(null);
    const { ok, data } = await sendWithWarning("/api/admin/add-exam-subject", {
      exam_id: examId, class_ids: classIds, subject_id: subjectId, max_marks: maxMarks,
      exam_date: examDate, start_time: startTime, end_time: endTime, room,
    });
    if (!ok) {
      setMessage({ type: "error", text: data.error || "Something went wrong." });
    } else {
      setMessage({ type: "success", text: `Paper added for ${data.added} class${data.added === 1 ? "" : "es"}${data.skipped ? ` (${data.skipped} already had it)` : ""}.` });
      setSubjectId("");
      await loadAssignments();
    }
    setSubmitting(false);
  }

  async function handleRemove(examSubjectId: string) {
    if (!window.confirm("Remove this paper from the exam?")) return;
    await teacherApi("/api/admin/delete-exam-subject", { body: { exam_subject_id: examSubjectId } });
    await loadAssignments();
  }

  function startEdit(a: any) {
    setEditId(a.id);
    setEDate(a.exam_date || "");
    setEStart((a.start_time || "").slice(0, 5));
    setEEnd((a.end_time || "").slice(0, 5));
    setERoom(a.room || "");
    setEMarks(String(a.max_marks ?? ""));
  }

  async function saveEdit() {
    setMessage(null);
    const { ok, data } = await sendWithWarning("/api/admin/update-exam-subject", { id: editId, exam_date: eDate, start_time: eStart, end_time: eEnd, room: eRoom, max_marks: eMarks });
    if (!ok) {
      setMessage({ type: "error", text: data.error || "Could not save." });
      return;
    }
    setEditId("");
    setMessage({ type: "success", text: "Paper updated." });
    await loadAssignments();
  }

  const toggleClass = (id: string) => setClassIds((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  if (loading) return <div className="loading-shell">Loading&hellip;</div>;
  if (!exam) return <AdminLayout active="exams" fullName={fullName}><p>Exam not found.</p></AdminLayout>;

  const small = { padding: "4px 10px", fontSize: "0.78rem" } as const;

  return (
    <AdminLayout active="exams" fullName={fullName}>
      <Link href="/admin/exams-schedule" style={{ fontSize: "0.85rem", color: "var(--accent-2)" }}>&larr; Back to Exam Scheduling</Link>
      <h1 style={{ fontSize: "1.4rem", marginTop: "10px", marginBottom: "6px" }}>{exam.name}</h1>
      <p className="form-note" style={{ marginTop: 0 }}>
        {exam.start_date ? `${fmtDate(exam.start_date)} – ${fmtDate(exam.end_date)}` : "No exam dates set"}
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 18 }}>
        <Link href={`/admin/exams-schedule/${examId}/datesheet`} className="btn btn-outline" style={small}>Date sheet</Link>
        <Link href={`/admin/exams-schedule/${examId}/slips`} className="btn btn-outline" style={small}>Exam slips</Link>
        <Link href={`/admin/exams-schedule/${examId}/seating`} className="btn btn-outline" style={small}>Seating plan</Link>
        <Link href={`/admin/exams-schedule/${examId}/duties`} className="btn btn-outline" style={small}>Duty roster</Link>
      </div>

      <div className="portal-panel" style={{ maxWidth: "680px" }}>
        <h2>Add a Paper</h2>
        <form onSubmit={handleAdd}>
          <div className="form-field">
            <label>Class (choose one or more &mdash; the same paper date and time is used for all)</label>
            <div className="chip-row">
              {classes.map((c) => (
                <label key={c.id} className={`rc-chip ${classIds.includes(c.id) ? "on" : ""}`}>
                  <input type="checkbox" checked={classIds.includes(c.id)} onChange={() => toggleClass(c.id)} /> {classText(c)}
                </label>
              ))}
            </div>
          </div>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="subject_id">Subject</label>
              <select id="subject_id" required value={subjectId} onChange={(e) => setSubjectId(e.target.value)}>
                <option value="">Select&hellip;</option>
                {subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="max_marks">Max marks</label>
              <input id="max_marks" type="number" required value={maxMarks} onChange={(e) => setMaxMarks(e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="exam_date">Paper date {examDate ? `(${dayName(examDate)})` : ""}</label>
              <input id="exam_date" type="date" required value={examDate} onChange={(e) => setExamDate(e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="room">Room / hall (optional)</label>
              <input id="room" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="e.g. Main Hall" />
            </div>
            <div className="form-field">
              <label htmlFor="start_time">Start time</label>
              <input id="start_time" type="time" required value={startTime} onChange={(e) => setStartTime(e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="end_time">End time</label>
              <input id="end_time" type="time" required value={endTime} onChange={(e) => setEndTime(e.target.value)} />
            </div>
          </div>
          <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? "Adding…" : "Add Paper"}</button>
          {message && <p className={message.type === "success" ? "success-text" : "error-text"} role="status">{message.text}</p>}
        </form>
        {subjects.length === 0 && (
          <p className="form-note mt-32" style={{ marginBottom: 0 }}>
            No subjects exist yet. <Link href="/admin/subjects" style={{ color: "var(--accent-2)" }}>Add subjects first</Link>.
          </p>
        )}
      </div>

      <div className="portal-panel">
        <h2>Papers in This Exam</h2>
        {assignments.length === 0 ? <p>No papers added yet.</p> : (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead><tr><th>Date</th><th>Day</th><th>Time</th><th>Class</th><th>Subject</th><th>Room</th><th>Marks</th><th></th></tr></thead>
              <tbody>
                {assignments.map((a) =>
                  editId === a.id ? (
                    <tr key={a.id}>
                      <td><input type="date" value={eDate} onChange={(e) => setEDate(e.target.value)} /></td>
                      <td>{dayName(eDate)}</td>
                      <td>
                        <input type="time" value={eStart} onChange={(e) => setEStart(e.target.value)} />
                        <input type="time" value={eEnd} onChange={(e) => setEEnd(e.target.value)} />
                      </td>
                      <td>{classText(a.classes)}</td>
                      <td>{a.subjects?.name}</td>
                      <td><input value={eRoom} onChange={(e) => setERoom(e.target.value)} style={{ width: 100 }} /></td>
                      <td><input type="number" value={eMarks} onChange={(e) => setEMarks(e.target.value)} style={{ width: 70 }} /></td>
                      <td>
                        <button className="btn btn-primary" style={small} onClick={saveEdit}>Save</button>{" "}
                        <button className="btn btn-outline" style={small} onClick={() => setEditId("")}>Cancel</button>
                      </td>
                    </tr>
                  ) : (
                    <tr key={a.id}>
                      <td>{a.exam_date ? fmtDate(a.exam_date) : <span className="pill pill-red">No date</span>}</td>
                      <td>{dayName(a.exam_date) || "\u2014"}</td>
                      <td>{a.start_time ? fmtTimeRange(a.start_time, a.end_time) : "\u2014"}</td>
                      <td>{classText(a.classes)}</td>
                      <td>{a.subjects?.name}</td>
                      <td>{a.room || "\u2014"}</td>
                      <td>{a.max_marks}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <button className="btn btn-outline" style={small} onClick={() => startEdit(a)}>Edit</button>{" "}
                        <button className="btn btn-outline" style={{ ...small, color: "#a13636" }} onClick={() => handleRemove(a.id)}>Remove</button>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
