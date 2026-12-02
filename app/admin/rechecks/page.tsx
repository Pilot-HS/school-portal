"use client";

import { useCallback, useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { teacherApi } from "@/lib/teacherApi";
import { useAdmin } from "@/lib/useAdmin";
import { fmtDate } from "@/lib/examHelpers";

export default function RechecksPage() {
  const { loading: authLoading, fullName } = useAdmin();
  const [filter, setFilter] = useState("pending");
  const [list, setList] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [openId, setOpenId] = useState("");
  const [newMarks, setNewMarks] = useState("");
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    const { ok, data } = await teacherApi(`/api/admin/rechecks?status=${filter}`);
    if (ok) setList(data.requests || []);
    else setMsg({ type: "error", text: data.error || "Could not load." });
    setLoaded(true);
  }, [filter]);

  useEffect(() => { if (!authLoading) load(); }, [authLoading, load]);

  async function resolve(id: string, action: "approve" | "reject") {
    setMsg(null);
    const { ok, data } = await teacherApi("/api/admin/resolve-recheck", { body: { id, action, new_marks: action === "approve" ? newMarks : "", note } });
    if (!ok) { setMsg({ type: "error", text: data.error || "Could not save." }); return; }
    setMsg({ type: "success", text: action === "approve" ? "Approved." : "Rejected." });
    setOpenId(""); setNewMarks(""); setNote("");
    await load();
  }

  if (authLoading || !loaded) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="rechecks" fullName={fullName}>
      <h1 style={{ fontSize: "1.4rem", marginBottom: 16 }}>Re-check Requests</h1>
      <div className="chip-row">
        {[["pending", "Waiting"], ["approved", "Approved"], ["rejected", "Rejected"], ["all", "All"]].map(([k, l]) => (
          <button key={k} className={`rc-chip ${filter === k ? "on" : ""}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      {msg && <p className={msg.type === "success" ? "success-text" : "error-text"} role="status">{msg.text}</p>}

      {list.length === 0 ? <div className="portal-panel"><p>No requests here.</p></div> : list.map((r) => (
        <div className="portal-panel" key={r.id}>
          <div className="t-row-between" style={{ flexWrap: "wrap", gap: 8 }}>
            <strong>{r.student_name} <span style={{ fontWeight: 400 }}>· Class {r.class_label} · Roll {r.roll_no}</span></strong>
            <span className={`pill ${r.status === "pending" ? "pill-amber" : r.status === "approved" ? "pill-green" : "pill-red"}`}>{r.status}</span>
          </div>
          <p style={{ margin: "6px 0" }}>{r.exam_name ? `${r.exam_name} · ` : ""}<strong>{r.subject}</strong>: {r.old_marks}/{r.total_marks} · asked on {fmtDate(String(r.created_at).slice(0, 10))}</p>
          <p style={{ margin: "6px 0", fontStyle: "italic" }}>&ldquo;{r.reason}&rdquo;</p>
          {r.status !== "pending" && (
            <p className="form-note" style={{ margin: 0 }}>
              {r.status === "approved" ? (r.new_marks !== null && r.new_marks !== undefined ? `Marks changed from ${r.old_marks} to ${r.new_marks}.` : "Checked: marks stay the same.") : "Marks stay the same."}
              {r.admin_note ? ` Note: ${r.admin_note}` : ""}
            </p>
          )}
          {r.status === "pending" && (openId === r.id ? (
            <div style={{ marginTop: 10, maxWidth: 420 }}>
              <div className="form-field"><label>Corrected marks (leave empty if the marks are right)</label><input type="number" min="0" max={r.total_marks} value={newMarks} onChange={(e) => setNewMarks(e.target.value)} /></div>
              <div className="form-field"><label>Note for the student (optional)</label><input value={note} onChange={(e) => setNote(e.target.value)} /></div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn btn-primary" onClick={() => resolve(r.id, "approve")}>Approve</button>
                <button className="btn btn-outline" onClick={() => resolve(r.id, "reject")}>Reject</button>
                <button className="btn btn-outline" onClick={() => setOpenId("")}>Cancel</button>
              </div>
            </div>
          ) : (
            <button className="btn btn-outline" style={{ marginTop: 8 }} onClick={() => { setOpenId(r.id); setNewMarks(""); setNote(""); }}>Answer</button>
          ))}
        </div>
      ))}
    </AdminLayout>
  );
}
