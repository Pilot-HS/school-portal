"use client";

import { portalOrigin } from "@/lib/qr";
import { useCallback, useEffect, useState } from "react";
import { Download, Printer, KeyRound } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { fetchClasses } from "@/lib/classes";
import { teacherApi } from "@/lib/teacherApi";
import { useAdmin } from "@/lib/useAdmin";
import { classLabel } from "@/lib/teacherUi";
import SchoolLogo from "@/components/SchoolLogo";
import { useSchool } from "@/components/SchoolProvider";

type Row = { name: string; student: string; label: string; roll: string; role: string; email: string; login_id: string; password: string };

// Print a class's login slips. Passwords cannot be read back, so this gives the chosen students NEW passwords.
export default function LoginSheetsPage() {
  const school = useSchool();
  const { loading, fullName } = useAdmin();
  const [classes, setClasses] = useState<any[]>([]);
  const [kind, setKind] = useState<"student" | "parent">("student");
  const [classId, setClassId] = useState("");
  const [list, setList] = useState<{ id: string; name: string; roll: string; gr: string }[]>([]);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [failed, setFailed] = useState<{ name: string; error: string }[]>([]);
  const [error, setError] = useState("");
  const [origin, setOrigin] = useState("");

  useEffect(() => {
    setOrigin(portalOrigin());
  }, []);
  useEffect(() => {
    if (!loading) fetchClasses().then((r: any) => setClasses(r.data || []));
  }, [loading]);

  const loadList = useCallback(async () => {
    setList([]); setPicked({}); setRows([]); setFailed([]); setError("");
    if (!classId) return;
    const { ok, data } = await teacherApi("/api/admin/reset-passwords", { body: { kind, class_id: classId, dry_run: true } });
    if (!ok) { setError(data.error || "Could not load."); return; }
    setList(data.students || []);
    setPicked(Object.fromEntries((data.students || []).map((s: any) => [s.id, true])));
  }, [kind, classId]);

  useEffect(() => { loadList(); }, [loadList]);

  const chosen = list.filter((s) => picked[s.id]);

  async function run() {
    if (chosen.length === 0) return;
    if (!window.confirm(`Give ${chosen.length} ${kind}${chosen.length === 1 ? "" : "s"} a NEW password?\n\nTheir old passwords will stop working straight away.`)) return;
    setBusy(true); setError(""); setRows([]); setFailed([]);
    const out: Row[] = [];
    const bad: { name: string; error: string }[] = [];
    for (let i = 0; i < chosen.length; i += 40) {
      const chunk = chosen.slice(i, i + 40).map((s) => s.id);
      const { ok, data } = await teacherApi("/api/admin/reset-passwords", { body: { kind, student_ids: chunk } });
      if (!ok) { setError(data.error || "Something went wrong. The passwords changed so far are listed below."); break; }
      out.push(...data.done);
      bad.push(...data.failed);
      setRows([...out]); setFailed([...bad]);
    }
    setBusy(false);
  }

  function downloadCsv() {
    const table = [["Role", "Name", "Class", "Roll", "Login ID", "Password"], ...rows.map((c) => [c.role, c.name, c.label, c.roll, c.login_id, c.password])];
    const csv = table.map((r) => r.map((x) => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = `logins-${kind}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  if (loading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="accounts" fullName={fullName}>
      <div className="no-print">
        <h1 className="t-page-title">Reset &amp; Print Logins</h1>
        <p style={{ color: "var(--muted)", maxWidth: 680, marginTop: -6 }}>
          Passwords are stored in a scrambled form and can never be read back. To hand out a printed sheet for students who already have a login,
          this page gives them a <strong>new password</strong> and prints it. To make logins for students who have none, use Bulk Logins.
        </p>

        <div className="portal-panel" style={{ maxWidth: 640 }}>
          <div className="t-form-grid">
            <div className="form-field">
              <label htmlFor="ls_kind">Login type</label>
              <select id="ls_kind" value={kind} onChange={(e) => setKind(e.target.value as any)} disabled={busy}>
                <option value="student">Student logins</option>
                <option value="parent">Parent logins</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="ls_class">Class</label>
              <select id="ls_class" value={classId} onChange={(e) => setClassId(e.target.value)} disabled={busy}>
                <option value="">Select a class&hellip;</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{classLabel(c)}</option>)}
              </select>
            </div>
          </div>
          {classId && list.length === 0 && !error && <p>Nobody in this class has a {kind} login yet. Use Bulk Logins first.</p>}
          {error && <p className="error-text" role="alert">{error}</p>}

          {list.length > 0 && (
            <>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0" }}>
                <button className="btn btn-outline" onClick={() => setPicked(Object.fromEntries(list.map((s) => [s.id, true])))} disabled={busy}>All</button>
                <button className="btn btn-outline" onClick={() => setPicked({})} disabled={busy}>None</button>
              </div>
              <div style={{ maxHeight: 280, overflowY: "auto", marginBottom: 12 }}>
                {list.map((s) => (
                  <label className="rc-row" key={s.id} style={{ cursor: "pointer" }}>
                    <span className="rc-pick">
                      <input type="checkbox" checked={!!picked[s.id]} onChange={(e) => setPicked((p) => ({ ...p, [s.id]: e.target.checked }))} />
                      <span className="att-roll">{s.roll}</span>
                      <span className="att-name">{s.name}</span>
                    </span>
                    {s.gr && <span className="pill pill-gray">GR {s.gr}</span>}
                  </label>
                ))}
              </div>
              <button className="btn btn-primary" onClick={run} disabled={busy || chosen.length === 0}>
                <KeyRound size={15} /> {busy ? `Working… ${rows.length}/${chosen.length}` : `New password for ${chosen.length} and print`}
              </button>
            </>
          )}
        </div>

        {rows.length > 0 && (
          <div className="portal-panel">
            <div className="t-error" style={{ background: "#fff7e0", color: "#7a5a00", borderColor: "#ecd48b" }}>
              <span><strong>Print or save now.</strong> These passwords can&apos;t be shown again after you leave this page.</span>
            </div>
            <h2>{rows.length} new {rows.length === 1 ? "password" : "passwords"}</h2>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
              <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print slips</button>
              <button className="btn btn-outline" onClick={downloadCsv}><Download size={15} /> Download list (CSV)</button>
            </div>
            <div style={{ overflowX: "auto", maxHeight: 360, overflowY: "auto" }}>
              <table className="data-table">
                <thead><tr><th>Roll</th><th>Name</th><th>Login ID</th><th>Password</th></tr></thead>
                <tbody>
                  {rows.map((c) => (
                    <tr key={c.email + c.roll}>
                      <td>{c.roll}</td><td>{c.name}</td>
                      <td style={{ fontFamily: "monospace", fontSize: "0.8rem" }}>{c.login_id}</td>
                      <td style={{ fontFamily: "monospace", fontWeight: 700 }}>{c.password}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {failed.length > 0 && (
          <div className="portal-panel">
            <h2>{failed.length} could not be changed</h2>
            {failed.map((f, i) => <p key={i} className="error-text" style={{ margin: "6px 0" }}><strong>{f.name}</strong>: {f.error}</p>)}
          </div>
        )}
      </div>

      <div className="print-only">
        <div className="slip-grid">
          {rows.map((c) => (
            <div className="slip" key={c.email + c.roll}>
              <SchoolLogo size={32} hd className="slip-logo" />
              <div className="slip-school">{school.name}</div>
              <div className="slip-role">{c.role === "parent" ? "Parent" : "Student"} Portal Login</div>
              <div className="slip-name">{c.name}</div>
              <div className="slip-line">{c.label}{c.roll ? ` · Roll ${c.roll}` : ""}</div>
              <div className="slip-line">Website: <strong>{origin}/login</strong></div>
              <div className="slip-line">Login ID: <strong>{c.login_id}</strong></div>
              <div className="slip-line">Password: <strong className="slip-pw">{c.password}</strong></div>
              <div className="slip-note">Please change your password after your first login.</div>
            </div>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}
