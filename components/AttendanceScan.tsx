"use client";

import { useCallback, useEffect, useState } from "react";
import QrScanner, { ScanResult } from "@/components/QrScanner";
import ClassSelect from "@/components/ClassSelect";
import { teacherApi } from "@/lib/teacherApi";
import { extractToken } from "@/lib/qr";
import { waNumber } from "@/lib/examHelpers";
import { useSchool } from "@/components/SchoolProvider";

type Flash = { kind: "ok" | "bad" | "warn"; text: string } | null;
const STATUS_LABEL: Record<string, string> = { present: "Present", late: "Late", absent: "Absent", leave: "Leave" };

// Daily attendance by QR scan: scan each student's code as they arrive and they are marked Present (or Late after the cut-off time).
// Uses the same attendance records as the normal Attendance page, so reports and alerts keep working.
export default function AttendanceScan({ classes, myClassIds, isAdmin }: { classes: any[]; myClassIds: string[]; isAdmin: boolean }) {
  const school = useSchool();
  const [classId, setClassId] = useState(myClassIds[0] || "");
  const [roster, setRoster] = useState<{ students: any[]; records: Record<string, string> } | null>(null);
  const [flash, setFlash] = useState<Flash>(null);
  const [recent, setRecent] = useState<{ text: string; kind: string }[]>([]);
  const [manual, setManual] = useState("");
  const [lateAfter, setLateAfter] = useState("");
  const [savedLate, setSavedLate] = useState("");
  const [lateMsg, setLateMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [phones, setPhones] = useState<Record<string, string>>({});
  const today = new Date(Date.now() + 5 * 3600 * 1000).toISOString().slice(0, 10);

  useEffect(() => {
    teacherApi("/api/attendance/scan-settings").then(({ ok, data }) => {
      if (ok) { setLateAfter(data.late_after || ""); setSavedLate(data.late_after || ""); }
    });
  }, []);

  const loadRoster = useCallback(async () => {
    if (!classId) { setRoster(null); return; }
    const { ok, data } = await teacherApi(`/api/teacher/attendance-data?class_id=${classId}&date=${today}`);
    if (ok) setRoster({ students: data.students || [], records: data.records || {} });
  }, [classId, today]);

  useEffect(() => { loadRoster(); }, [loadRoster]);

  useEffect(() => {
    setPhones({});
    if (!classId) return;
    teacherApi(`/api/teacher/parent-phones?class_id=${classId}`).then(({ ok, data }) => ok && setPhones(data.phones || {}));
  }, [classId]);

  const absentLink = (s: any) =>
    `https://wa.me/${waNumber(phones[s.id])}?text=${encodeURIComponent(`Assalam o Alaikum. ${s.full_name} (Roll ${s.roll_no}) was absent from school today. Please let us know the reason. ${school.name}.`)}`;

  const onScan = useCallback(
    async (text: string): Promise<ScanResult> => {
      const token = extractToken(text);
      if (!token) { const r = { kind: "bad" as const, text: "This is not a student QR code." }; setFlash(r); return r; }
      if (!isAdmin && !classId) { const r = { kind: "warn" as const, text: "Choose the class first." }; setFlash(r); return r; }
      const { ok, data } = await teacherApi("/api/attendance/scan", { body: { token, class_id: classId || null } });
      if (ok) {
        const s = data.student;
        const label = STATUS_LABEL[data.status] || data.status;
        const line = data.already ? `${s.full_name} (Roll ${s.roll_no}) was already marked ${label.toLowerCase()}.` : `${s.full_name} (Roll ${s.roll_no}, ${s.class_label}) marked ${label.toLowerCase()}.`;
        const result = { kind: (data.already || data.status === "late" ? "warn" : "ok") as "ok" | "warn", text: data.already ? line : `${s.full_name} · ${label}` };
        setFlash({ kind: result.kind, text: line });
        setRecent((r) => [{ text: `${s.full_name} · ${label}`, kind: data.status }, ...r].slice(0, 12));
        if (classId) loadRoster();
        return result;
      }
      const bad = { kind: "bad" as const, text: data.error || "Could not mark attendance." };
      setFlash(bad);
      return bad;
    },
    [classId, isAdmin, loadRoster]
  );

  async function submitManual(e: React.FormEvent) {
    e.preventDefault();
    const t = manual;
    setManual("");
    await onScan(t);
  }

  async function markRestAbsent() {
    if (!roster) return;
    const rest = roster.students.filter((s) => !roster.records[s.id]);
    if (rest.length === 0) return;
    if (!window.confirm(`Mark the ${rest.length} students who have not been scanned as ABSENT for today?`)) return;
    setBusy(true);
    const { ok, data } = await teacherApi("/api/teacher/mark-attendance", { body: { class_id: classId, date: today, records: rest.map((s) => ({ student_id: s.id, status: "absent" })) } });
    setBusy(false);
    setFlash(ok ? { kind: "ok", text: `${rest.length} students marked absent.` } : { kind: "bad", text: data.error || "Could not save." });
    if (ok) loadRoster();
  }

  async function saveLate() {
    setLateMsg("");
    const { ok, data } = await teacherApi("/api/attendance/scan-settings", { body: { late_after: lateAfter } });
    if (ok) { setSavedLate(data.late_after); setLateMsg("Saved."); } else setLateMsg(data.error || "Could not save.");
  }

  const counts = roster
    ? {
        total: roster.students.length,
        present: roster.students.filter((s) => roster.records[s.id] === "present").length,
        late: roster.students.filter((s) => roster.records[s.id] === "late").length,
        absent: roster.students.filter((s) => roster.records[s.id] === "absent").length,
        waiting: roster.students.filter((s) => !roster.records[s.id]).length,
      }
    : null;

  return (
    <div>
      <div className="portal-panel">
        <div className="form-field" style={{ maxWidth: 360 }}>
          <label htmlFor="sa_class">{isAdmin ? "Class (or all classes at the gate)" : "Class"}</label>
          {isAdmin ? (
            <select id="sa_class" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">All classes (school gate)</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{c.name || [c.grade, c.section].filter(Boolean).join("-")}</option>)}
            </select>
          ) : (
            <ClassSelect id="sa_class" value={classId} onChange={setClassId} classes={classes} myClassIds={myClassIds} />
          )}
        </div>
        {(isAdmin || classId) && (
          <>
            <QrScanner onScan={onScan} />
            <form onSubmit={submitManual} style={{ display: "flex", gap: 8, marginTop: 12, maxWidth: 420 }}>
              <input value={manual} onChange={(e) => setManual(e.target.value)} placeholder="Or paste the QR code / link here" aria-label="QR code or link" />
              <button className="btn btn-outline" type="submit">Go</button>
            </form>
          </>
        )}
        {flash && <div className={`hall-flash ${flash.kind}`} role="status">{flash.text}</div>}
        <p className="form-note" style={{ marginBottom: 0 }}>
          Scans count for today only. {savedLate ? `A scan after ${savedLate} is marked Late.` : "Every scan is marked Present (no late time is set)."}
        </p>
      </div>

      {isAdmin && (
        <div className="portal-panel" style={{ maxWidth: 420 }}>
          <h2>Late time</h2>
          <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
            <div className="form-field" style={{ margin: 0 }}>
              <label htmlFor="sa_late">Mark late after</label>
              <input id="sa_late" type="time" value={lateAfter} onChange={(e) => setLateAfter(e.target.value)} />
            </div>
            <button className="btn btn-outline" onClick={saveLate}>Save</button>
            {lateAfter && <button className="btn btn-outline" onClick={() => setLateAfter("")}>Clear</button>}
          </div>
          {lateMsg && <p className="form-note" style={{ marginBottom: 0 }}>{lateMsg}</p>}
          <p className="form-note" style={{ marginBottom: 0 }}>Leave empty so a scan is never counted as late. After changing it, press Save.</p>
        </div>
      )}

      {recent.length > 0 && (
        <div className="portal-panel">
          <h2>Just scanned</h2>
          {recent.map((r, i) => <div className="hall-row" key={i}><span style={{ flex: 1 }}>{r.text}</span><span className={`pill ${r.kind === "late" ? "pill-amber" : "pill-green"}`}>{STATUS_LABEL[r.kind] || r.kind}</span></div>)}
        </div>
      )}

      {roster && counts && (
        <div className="portal-panel">
          <h2>Today&apos;s attendance</h2>
          <div className="chip-row">
            <span className="pill pill-green">{counts.present} present</span>
            <span className="pill pill-amber">{counts.late} late</span>
            <span className="pill pill-red">{counts.absent} absent</span>
            <span className="pill pill-gray">{counts.waiting} not scanned yet</span>
          </div>
          {counts.waiting > 0 && <button className="btn btn-outline" onClick={markRestAbsent} disabled={busy} style={{ marginBottom: 10 }}>Mark the {counts.waiting} not scanned as absent</button>}
          {roster.students.map((s) => {
            const st = roster.records[s.id];
            return (
              <div className="hall-row" key={s.id}>
                <span className="att-roll">{s.roll_no}</span>
                <span className="att-name" style={{ flex: 1 }}>{s.full_name}</span>
                {st === "absent" && (
                  <a className="btn btn-outline" style={{ padding: "2px 8px", fontSize: "0.72rem" }} href={absentLink(s)} target="_blank" rel="noopener noreferrer" title={phones[s.id] ? "Tell the parent on WhatsApp" : "No number saved: WhatsApp will ask you to choose a contact"}>WhatsApp parent</a>
                )}
                {st ? <span className={`pill ${st === "present" ? "pill-green" : st === "late" ? "pill-amber" : st === "absent" ? "pill-red" : "pill-gray"}`}>{STATUS_LABEL[st] || st}</span> : <span className="pill pill-gray">&mdash;</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
