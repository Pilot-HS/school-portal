"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "@/lib/routeParams";
import Link from "next/link";
import { Printer, Plus, Trash2 } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { fetchClasses } from "@/lib/classes";
import { teacherApi } from "@/lib/teacherApi";
import { useAdmin } from "@/lib/useAdmin";
import PrintHeader from "@/components/PrintHeader";

const classText = (c: any) => c?.name || [c?.grade, c?.section].filter(Boolean).join("-");

export default function SeatingPage() {
  const params = useParams();
  const examId = params.id as string;
  const { loading: authLoading, fullName } = useAdmin();
  const [classes, setClasses] = useState<any[]>([]);
  const [classIds, setClassIds] = useState<string[]>([]);
  const [rooms, setRooms] = useState<{ name: string; capacity: string }[]>([{ name: "Hall 1", capacity: "40" }]);
  const [mode, setMode] = useState<"interleave" | "sequential">("interleave");
  const [plan, setPlan] = useState<{ name: string; seats: any[] }[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadPlan = useCallback(async () => {
    const { ok, data } = await teacherApi(`/api/admin/seating?exam_id=${examId}`);
    if (ok) setPlan(data.rooms || []);
  }, [examId]);

  useEffect(() => {
    if (authLoading) return;
    fetchClasses().then((r: any) => setClasses(r.data || []));
    loadPlan();
  }, [authLoading, loadPlan]);

  async function generate() {
    setMsg(null);
    if (plan.length > 0 && !window.confirm("This replaces the seating plan of the chosen classes. Continue?")) return;
    setBusy(true);
    const { ok, data } = await teacherApi("/api/admin/generate-seating", { body: { exam_id: examId, class_ids: classIds, rooms, mode } });
    setBusy(false);
    if (!ok) { setMsg({ type: "error", text: data.error || "Could not make the plan." }); return; }
    setMsg({ type: "success", text: `${data.seated} students seated.` });
    await loadPlan();
  }

  const toggle = (id: string) => setClassIds((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="exams" fullName={fullName}>
      <div className="no-print">
        <Link href={`/admin/exams-schedule/${examId}`} style={{ fontSize: "0.85rem", color: "var(--accent-2)" }}>&larr; Back to papers</Link>
        <h1 style={{ fontSize: "1.4rem", margin: "10px 0 16px" }}>Seating Plan</h1>

        <div className="portal-panel" style={{ maxWidth: 680 }}>
          <h2>Make the Plan</h2>
          <div className="form-field">
            <label>Classes sitting this exam</label>
            <div className="chip-row">
              {classes.map((c) => (
                <label key={c.id} className={`rc-chip ${classIds.includes(c.id) ? "on" : ""}`}>
                  <input type="checkbox" checked={classIds.includes(c.id)} onChange={() => toggle(c.id)} /> {classText(c)}
                </label>
              ))}
            </div>
          </div>

          <div className="form-field">
            <label>Rooms and number of seats</label>
            {rooms.map((r, i) => (
              <div key={i} style={{ display: "flex", gap: 8, marginBottom: 6 }}>
                <input value={r.name} onChange={(e) => setRooms((rs) => rs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} placeholder="Room name" />
                <input type="number" min="1" value={r.capacity} onChange={(e) => setRooms((rs) => rs.map((x, j) => (j === i ? { ...x, capacity: e.target.value } : x)))} placeholder="Seats" style={{ maxWidth: 110 }} />
                {rooms.length > 1 && <button type="button" className="btn btn-outline" onClick={() => setRooms((rs) => rs.filter((_, j) => j !== i))} aria-label="Remove room"><Trash2 size={14} /></button>}
              </div>
            ))}
            <button type="button" className="btn btn-outline" onClick={() => setRooms((rs) => [...rs, { name: `Hall ${rs.length + 1}`, capacity: "40" }])}><Plus size={14} /> Add room</button>
          </div>

          <div className="form-field">
            <label htmlFor="mode">Seating order</label>
            <select id="mode" value={mode} onChange={(e) => setMode(e.target.value as any)}>
              <option value="interleave">Mix classes side by side (less copying)</option>
              <option value="sequential">One class after the other</option>
            </select>
          </div>
          <button className="btn btn-primary" onClick={generate} disabled={busy || classIds.length === 0}>{busy ? "Working…" : "Make seating plan"}</button>
          {msg && <p className={msg.type === "success" ? "success-text" : "error-text"} role="status">{msg.text}</p>}
        </div>

        {plan.length > 0 && (
          <div style={{ marginBottom: 14 }}>
            <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print room sheets</button>
            <span className="form-note" style={{ marginLeft: 10 }}>One page per room, for the invigilator.</span>
          </div>
        )}
      </div>

      {plan.map((room) => (
        <div key={room.name} className="seat-room">
          <PrintHeader title={`Seating plan: ${room.name}`} />
          <h2 style={{ fontSize: "1.1rem", marginBottom: 8 }}>{room.name} <span style={{ fontWeight: 400, fontSize: "0.85rem" }}>({room.seats.length} students)</span></h2>
          <div className="seat-grid">
            {room.seats.map((s) => (
              <div key={s.seat_no} className="seat-box">
                <div className="seat-no">{s.seat_no}</div>
                <div>{s.name}</div>
                <div style={{ color: "#444" }}>Class {s.class_label} · Roll {s.roll_no}</div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </AdminLayout>
  );
}
