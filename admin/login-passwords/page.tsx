"use client";

import { useEffect, useState } from "react";
import { Printer } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { fetchClasses } from "@/lib/classes";
import { teacherApi } from "@/lib/teacherApi";
import { useAdmin } from "@/lib/useAdmin";
import { classLabel } from "@/lib/teacherUi";
import { fmtDate } from "@/lib/examHelpers";
import PrintHeader from "@/components/PrintHeader";

// Admin only: login IDs and the passwords the system generated. A password the student chose is never shown.
export default function LoginPasswordsPage() {
  const { loading, fullName } = useAdmin();
  const [classes, setClasses] = useState<any[]>([]);
  const [kind, setKind] = useState<"student" | "parent">("student");
  const [classId, setClassId] = useState("");
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [shown, setShown] = useState(false);

  useEffect(() => { if (!loading) fetchClasses().then((r: any) => setClasses(r.data || [])); }, [loading]);

  useEffect(() => {
    setRows(null); setError(""); setShown(false);
    if (!classId) return;
    setBusy(true);
    teacherApi(`/api/admin/login-passwords?class_id=${classId}&kind=${kind}`).then(({ ok, data }) => {
      setBusy(false);
      if (ok) setRows(data.students || []); else setError(data.error || "Could not load.");
    });
  }, [classId, kind]);

  if (loading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="login-passwords" fullName={fullName}>
      <div className="no-print">
        <h1 className="t-page-title">Login Passwords</h1>
        <p style={{ color: "var(--muted)", maxWidth: 680, marginTop: -6 }}>
          Shows the login ID and the password the system made for each student or parent. Once a student chooses their own password it is
          <strong> not stored and not shown</strong> (it stays private to the student); you can give them a new one under Reset &amp; Print Logins or Password Requests.
        </p>
        <div className="portal-panel" style={{ maxWidth: 640 }}>
          <div className="t-form-grid">
            <div className="form-field">
              <label htmlFor="lp_kind">Login type</label>
              <select id="lp_kind" value={kind} onChange={(e) => setKind(e.target.value as any)}>
                <option value="student">Student logins</option>
                <option value="parent">Parent logins</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="lp_class">Class</label>
              <select id="lp_class" value={classId} onChange={(e) => setClassId(e.target.value)}>
                <option value="">Select a class&hellip;</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{classLabel(c)}</option>)}
              </select>
            </div>
          </div>
          {error && <p className="error-text" role="alert">{error}</p>}
          {busy && <div className="skeleton" style={{ height: 80 }} />}
          {rows && rows.length === 0 && <p>Nobody in this class has a {kind} login yet.</p>}
        </div>
      </div>

      {rows && rows.length > 0 && (
        <div className="portal-panel">
          <PrintHeader title="Login list" />
          <div className="t-row-between no-print" style={{ flexWrap: "wrap", gap: 8, marginBottom: 10 }}>
            <h2 style={{ margin: 0 }}>{rows.length} logins</h2>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-outline" onClick={() => setShown((v) => !v)}>{shown ? "Hide passwords" : "Show passwords"}</button>
              {shown && <button className="btn btn-outline" onClick={() => window.print()}><Printer size={15} /> Print</button>}
            </div>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead><tr><th>Roll</th><th>Name</th><th>Login ID</th><th>Password</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.roll}</td>
                    <td>{r.name}</td>
                    <td style={{ fontFamily: "monospace", fontSize: "0.8rem" }}>{r.login_id}</td>
                    <td>
                      {r.state === "generated" ? (shown ? <code style={{ fontWeight: 700 }}>{r.password}</code> : <span className="pill pill-gray">hidden</span>)
                        : r.state === "changed" ? <span className="pill pill-green">Set by the student{r.changed_at ? ` on ${fmtDate(String(r.changed_at).slice(0, 10))}` : ""}</span>
                        : <span className="pill pill-amber">Not stored: give a new one</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
