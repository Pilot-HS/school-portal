"use client";

import { useCallback, useEffect, useState } from "react";
import { Printer } from "lucide-react";
import { teacherApi } from "@/lib/teacherApi";
import { fmtDate } from "@/lib/examHelpers";

// Password requests: approve a student's one-time change, reject it, or give a new password right away.
export default function PasswordRequests() {
  const [filter, setFilter] = useState("open");
  const [list, setList] = useState<any[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [given, setGiven] = useState<{ name: string; login_id: string; password: string } | null>(null);

  const load = useCallback(async () => {
    const { ok, data } = await teacherApi(`/api/staff/password-requests?status=${filter}`);
    if (ok) setList(data.requests || []);
    else setMsg({ type: "error", text: data.error || "Could not load." });
    setLoaded(true);
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  async function act(r: any, action: "approve" | "reject" | "reset") {
    setMsg(null); setGiven(null);
    if (action === "reset" && !window.confirm(`Give ${r.student_name} a NEW password now? The old one stops working.`)) return;
    const { ok, data } = await teacherApi("/api/staff/password-requests", { body: { id: r.id, action } });
    if (!ok) { setMsg({ type: "error", text: data.error || "Could not save." }); return; }
    if (action === "reset") setGiven({ name: data.name, login_id: data.login_id, password: data.password });
    else setMsg({ type: "success", text: action === "approve" ? `Approved. ${r.student_name} can now choose a new password.` : "Rejected." });
    await load();
  }

  if (!loaded) return <div className="skeleton" style={{ height: 120 }} />;

  return (
    <div>
      <div className="chip-row no-print">
        {[["open", "Waiting"], ["used", "Changed"], ["reset", "Reset by staff"], ["rejected", "Rejected"], ["all", "All"]].map(([k, l]) => (
          <button key={k} className={`rc-chip ${filter === k ? "on" : ""}`} onClick={() => setFilter(k)}>{l}</button>
        ))}
      </div>
      {msg && <p className={msg.type === "success" ? "success-text" : "error-text"} role="status">{msg.text}</p>}

      {given && (
        <div className="portal-panel" style={{ borderColor: "#1f5a41" }}>
          <h2>New password for {given.name}</h2>
          <p style={{ margin: "4px 0" }}>Login ID: <code>{given.login_id}</code></p>
          <p style={{ margin: "4px 0" }}>Password: <code style={{ fontWeight: 700 }}>{given.password}</code></p>
          <p className="form-note no-print">Give it to the student in person. It is shown only now.</p>
          <button className="btn btn-outline no-print" onClick={() => window.print()}><Printer size={15} /> Print</button>
        </div>
      )}

      {list.length === 0 ? <div className="portal-panel no-print"><p>No requests here.</p></div> : list.map((r) => (
        <div className="portal-panel no-print" key={r.id}>
          <div className="t-row-between" style={{ flexWrap: "wrap", gap: 8 }}>
            <strong>{r.student_name}{r.kind === "parent" ? " (parent login)" : ""} <span style={{ fontWeight: 400 }}>· Class {r.class_label} · Roll {r.roll_no}{r.gr_number ? ` · GR ${r.gr_number}` : ""}</span></strong>
            <span className={`pill ${r.status === "pending" ? "pill-amber" : r.status === "approved" ? "pill-green" : r.status === "rejected" ? "pill-red" : "pill-gray"}`}>{r.status === "pending" ? "waiting" : r.status === "used" ? "changed" : r.status}</span>
          </div>
          <p className="form-note" style={{ margin: "4px 0 8px" }}>Asked on {fmtDate(String(r.created_at).slice(0, 10))}</p>
          {(r.status === "pending" || r.status === "approved") && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {r.status === "pending" && <button className="btn btn-primary" onClick={() => act(r, "approve")}>Approve</button>}
              {r.status === "approved" && <span className="pill pill-green" style={{ alignSelf: "center" }}>Approved: waiting for the student to choose</span>}
              <button className="btn btn-outline" onClick={() => act(r, "reset")}>Give a new password now</button>
              <button className="btn btn-outline" onClick={() => act(r, "reject")}>Reject</button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
