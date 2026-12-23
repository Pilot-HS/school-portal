"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Printer, RefreshCw } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import QrCode from "@/components/QrCode";
import { fetchClasses } from "@/lib/classes";
import { studentQrUrl, portalOrigin } from "@/lib/qr";
import { teacherApi } from "@/lib/teacherApi";
import { useAdmin } from "@/lib/useAdmin";
import SchoolLogo from "@/components/SchoolLogo";

const classText = (c: any) => c?.name || [c?.grade, c?.section].filter(Boolean).join("-");

export default function StudentQrPage() {
  const { loading: authLoading, fullName } = useAdmin();
  const [classes, setClasses] = useState<any[]>([]);
  const [classId, setClassId] = useState("");
  const [students, setStudents] = useState<any[]>([]);
  const [missing, setMissing] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [origin, setOrigin] = useState("");

  useEffect(() => { setOrigin(portalOrigin()); }, []);

  const load = useCallback(async () => {
    const { ok, data } = await teacherApi(`/api/admin/qr-students${classId ? `?class_id=${classId}` : ""}`);
    if (ok) { setStudents(data.students || []); setMissing(data.missing || 0); }
    else setMsg({ type: "error", text: data.error || "Could not load." });
    setLoaded(true);
  }, [classId]);

  useEffect(() => {
    if (authLoading) return;
    fetchClasses().then((r: any) => setClasses(r.data || []));
  }, [authLoading]);
  useEffect(() => { if (!authLoading) load(); }, [authLoading, load]);

  async function generateMissing() {
    setBusy(true); setMsg(null);
    const { ok, data } = await teacherApi("/api/admin/generate-qr", { body: { mode: "missing", class_id: classId || null } });
    setBusy(false);
    setMsg(ok ? { type: "success", text: `QR codes made for ${data.created} students.` } : { type: "error", text: data.error || "Could not make the codes." });
    if (ok) await load();
  }

  async function regenerate(s: any) {
    if (!window.confirm(`Replace the QR code of ${s.full_name}? The old printed QR will stop working.`)) return;
    const { ok, data } = await teacherApi("/api/admin/generate-qr", { body: { mode: "regenerate", student_id: s.id } });
    setMsg(ok ? { type: "success", text: `New QR made for ${s.full_name}. Print a new card.` } : { type: "error", text: data.error || "Could not replace." });
    if (ok) await load();
  }

  const withQr = useMemo(() => students.filter((s) => s.qr_token), [students]);

  if (authLoading || !loaded) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="qr-codes" fullName={fullName}>
      <div className="no-print">
        <Link href="/admin/students" style={{ fontSize: "0.85rem", color: "var(--accent-2)" }}>&larr; Back to Students</Link>
        <h1 style={{ fontSize: "1.4rem", margin: "10px 0 16px" }}>Student QR Codes</h1>
        <div className="portal-panel">
          <p style={{ marginTop: 0 }}>Every new student gets a QR code automatically when added. The QR holds only a secret code, never marks or personal data. A teacher or admin who scans it (after logging in) sees the student&apos;s full record; a student or parent sees only their own.</p>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
            <div className="form-field" style={{ margin: 0, minWidth: 180 }}>
              <label htmlFor="qc_class">Class</label>
              <select id="qc_class" value={classId} onChange={(e) => setClassId(e.target.value)}>
                <option value="">All classes</option>
                {classes.map((c) => <option key={c.id} value={c.id}>{classText(c)}</option>)}
              </select>
            </div>
            {missing > 0 && <button className="btn btn-primary" onClick={generateMissing} disabled={busy}>{busy ? "Working…" : `Make QR for ${missing} student${missing === 1 ? "" : "s"} without one`}</button>}
            <button className="btn btn-outline" onClick={() => window.print()} disabled={withQr.length === 0}><Printer size={15} /> Print QR cards ({withQr.length})</button>
          </div>
          {missing === 0 && students.length > 0 && <p className="form-note" style={{ marginBottom: 0 }}>All {students.length} students have a QR code.</p>}
          {msg && <p className={msg.type === "success" ? "success-text" : "error-text"} role="status">{msg.text}</p>}
        </div>

        <div className="portal-panel">
          <h2>Students</h2>
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead><tr><th>Class</th><th>Roll</th><th>Name</th><th>QR</th><th></th></tr></thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.id}>
                    <td>{s.class_label}</td><td>{s.roll_no}</td><td>{s.full_name}</td>
                    <td>{s.qr_token ? <span className="pill pill-green">Ready</span> : <span className="pill pill-amber">Missing</span>}</td>
                    <td>{s.qr_token && <button className="btn btn-outline" style={{ padding: "4px 10px", fontSize: "0.78rem" }} onClick={() => regenerate(s)}><RefreshCw size={12} /> Replace</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="print-only">
        <div className="qr-grid">
          {withQr.map((s) => (
            <div className="qr-card" key={s.id}>
              <SchoolLogo size={34} hd className="qr-card-logo" />
              <div className="qr-card-school">Govt. Boys High School, Pilot, Dadu</div>
              {origin && <QrCode value={studentQrUrl(origin, s.qr_token)} size={110} />}
              <div className="qr-card-name">{s.full_name}</div>
              <div>Class {s.class_label} · Roll {s.roll_no}</div>
              {s.gr_number && <div>GR {s.gr_number}</div>}
            </div>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}
