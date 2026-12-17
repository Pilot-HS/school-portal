"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "@/lib/routeParams";
import Link from "next/link";
import { Printer } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { teacherApi } from "@/lib/teacherApi";
import { useAdmin } from "@/lib/useAdmin";
import { dayName, fmtDate, fmtTimeRange } from "@/lib/examHelpers";
import PrintHeader from "@/components/PrintHeader";

export default function DutiesPage() {
  const params = useParams();
  const examId = params.id as string;
  const { loading: authLoading, fullName } = useAdmin();
  const [duties, setDuties] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [slots, setSlots] = useState<any[]>([]);
  const [teacherId, setTeacherId] = useState("");
  const [slot, setSlot] = useState("");
  const [room, setRoom] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const { ok, data } = await teacherApi(`/api/admin/exam-duties?exam_id=${examId}`);
    if (!ok) { setError(data.error || "Could not load."); return; }
    setDuties(data.duties || []);
    setTeachers(data.teachers || []);
    setSlots(data.slots || []);
  }, [examId]);

  useEffect(() => {
    if (!authLoading) load();
  }, [authLoading, load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const s = slots[Number(slot)];
    if (!s) { setMsg({ type: "error", text: "Choose the date and time." }); return; }
    const { ok, data } = await teacherApi("/api/admin/exam-duties", {
      body: { exam_id: examId, teacher_id: teacherId, duty_date: s.exam_date, start_time: s.start_time, end_time: s.end_time, room, note },
    });
    if (!ok) { setMsg({ type: "error", text: data.error || "Could not save." }); return; }
    setMsg({ type: "success", text: "Duty added." });
    setRoom(""); setNote("");
    await load();
  }

  async function remove(id: string) {
    if (!window.confirm("Remove this duty?")) return;
    await teacherApi("/api/admin/exam-duties", { body: { action: "delete", id } });
    await load();
  }

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="exams" fullName={fullName}>
      <div className="no-print">
        <Link href={`/admin/exams-schedule/${examId}`} style={{ fontSize: "0.85rem", color: "var(--accent-2)" }}>&larr; Back to papers</Link>
        <h1 style={{ fontSize: "1.4rem", margin: "10px 0 16px" }}>Invigilation Duty Roster</h1>
        {error && <p className="error-text">{error}</p>}

        <div className="portal-panel" style={{ maxWidth: 640 }}>
          <h2>Assign a Duty</h2>
          {slots.length === 0 ? (
            <p>Add papers with dates first. Duty times are picked from the paper schedule.</p>
          ) : (
            <form onSubmit={add}>
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="d_teacher">Teacher</label>
                  <select id="d_teacher" required value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
                    <option value="">Select&hellip;</option>
                    {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="d_slot">Date and time</label>
                  <select id="d_slot" required value={slot} onChange={(e) => setSlot(e.target.value)}>
                    <option value="">Select&hellip;</option>
                    {slots.map((s, i) => <option key={i} value={i}>{dayName(s.exam_date).slice(0, 3)} {fmtDate(s.exam_date)}, {fmtTimeRange(s.start_time, s.end_time)}</option>)}
                  </select>
                </div>
                <div className="form-field">
                  <label htmlFor="d_room">Room / hall</label>
                  <input id="d_room" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="e.g. Hall 1" />
                </div>
                <div className="form-field">
                  <label htmlFor="d_note">Note (optional)</label>
                  <input id="d_note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Head invigilator" />
                </div>
              </div>
              <button className="btn btn-primary" type="submit">Add duty</button>
              {msg && <p className={msg.type === "success" ? "success-text" : "error-text"} role="status">{msg.text}</p>}
            </form>
          )}
        </div>
        {duties.length > 0 && <button className="btn btn-primary" style={{ marginBottom: 14 }} onClick={() => window.print()}><Printer size={15} /> Print roster</button>}
      </div>

      <div className="portal-panel">
        <PrintHeader title="Invigilation duty roster" />
        <h2>Roster</h2>
        {duties.length === 0 ? <p>No duties assigned yet.</p> : (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead><tr><th>Date</th><th>Day</th><th>Time</th><th>Room</th><th>Teacher</th><th>Note</th><th className="no-print"></th></tr></thead>
              <tbody>
                {duties.map((d) => (
                  <tr key={d.id}>
                    <td>{fmtDate(d.duty_date)}</td>
                    <td>{dayName(d.duty_date)}</td>
                    <td>{fmtTimeRange(d.start_time, d.end_time)}</td>
                    <td>{d.room || "\u2014"}</td>
                    <td>{d.teacher_name}</td>
                    <td>{d.note || ""}</td>
                    <td className="no-print"><button className="btn btn-outline" style={{ padding: "4px 10px", fontSize: "0.78rem", color: "#a13636" }} onClick={() => remove(d.id)}>Remove</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
