"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "@/lib/routeParams";
import Link from "next/link";
import { Printer } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import ClassSelect from "@/components/ClassSelect";
import ExamSlip, { Slip } from "@/components/ExamSlip";
import { fetchClasses } from "@/lib/classes";
import { teacherApi } from "@/lib/teacherApi";
import { useAdmin } from "@/lib/useAdmin";

export default function ExamSlipsPage() {
  const params = useParams();
  const examId = params.id as string;
  const { loading: authLoading, fullName } = useAdmin();
  const [classes, setClasses] = useState<any[]>([]);
  const [classId, setClassId] = useState("");
  const [data, setData] = useState<{ exam: any; year_label: string; slips: Slip[] } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [includeBlocked, setIncludeBlocked] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    fetchClasses().then((r: any) => setClasses(r.data || []));
  }, [authLoading]);

  const load = useCallback(async () => {
    setData(null);
    setError("");
    if (!classId) return;
    setLoading(true);
    const { ok, data: d } = await teacherApi(`/api/exam-slips?exam_id=${examId}&class_id=${classId}`);
    if (!ok) {
      setError(d.error || "Could not load the slips.");
      setLoading(false);
      return;
    }
    setData(d);
    const p: Record<string, boolean> = {};
    (d.slips as Slip[]).forEach((s) => (p[s.student.id] = !s.blocked));
    setPicked(p);
    setLoading(false);
  }, [classId, examId]);

  useEffect(() => {
    load();
  }, [load]);

  const slips = data?.slips || [];
  const blockedCount = slips.filter((s) => s.blocked).length;
  const toPrint = useMemo(() => slips.filter((s) => picked[s.student.id] && (includeBlocked || !s.blocked)), [slips, picked, includeBlocked]);

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="exams" fullName={fullName}>
      <div className="no-print">
        <Link href={`/admin/exams-schedule/${examId}`} style={{ fontSize: "0.85rem", color: "var(--accent-2)" }}>&larr; Back to papers</Link>
        <h1 style={{ fontSize: "1.4rem", margin: "10px 0 16px" }}>Exam Slips{data ? ` — ${data.exam.name}` : ""}</h1>

        <div className="portal-panel">
          <div className="form-field" style={{ maxWidth: 360 }}>
            <label htmlFor="slip_class">Class</label>
            <ClassSelect id="slip_class" value={classId} onChange={setClassId} classes={classes} myClassIds={[]} />
          </div>
          <p className="t-hint" style={{ marginTop: 0 }}>Tick the students whose slips you want. To print one student&apos;s slip, untick everyone else (or press &ldquo;None&rdquo; and tick that student).</p>
        </div>

        {error && <div className="t-error" role="alert"><span>{error}</span></div>}
        {loading && <div className="skeleton" style={{ height: 160 }} />}

        {slips.length > 0 && (
          <div className="portal-panel">
            <div className="t-row-between" style={{ flexWrap: "wrap", gap: 10, marginBottom: 10 }}>
              <h2 style={{ margin: 0 }}>{toPrint.length} of {slips.length} slips selected</h2>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn btn-outline" onClick={() => setPicked(Object.fromEntries(slips.map((s) => [s.student.id, includeBlocked || !s.blocked])))}>All</button>
                <button className="btn btn-outline" onClick={() => setPicked({})}>None</button>
                <button className="btn btn-primary" onClick={() => window.print()} disabled={toPrint.length === 0}><Printer size={15} /> Print {toPrint.length} slips</button>
              </div>
            </div>

            {blockedCount > 0 && (
              <div className="slip-blocked">
                {blockedCount} student{blockedCount === 1 ? " has" : "s have"} an unpaid exam fee, so the slip is held back.
                <label style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 6 }}>
                  <input type="checkbox" checked={includeBlocked} onChange={(e) => setIncludeBlocked(e.target.checked)} /> Print their slips anyway
                </label>
              </div>
            )}

            {slips.map((s) => (
              <label className="rc-row" key={s.student.id} style={{ cursor: "pointer" }}>
                <span className="rc-pick">
                  <input type="checkbox" checked={!!picked[s.student.id]} onChange={(e) => setPicked((p) => ({ ...p, [s.student.id]: e.target.checked }))} />
                  <span className="att-roll">{s.student.roll_no}</span>
                  <span className="att-name">{s.student.full_name}</span>
                </span>
                {s.blocked && <span className="pill pill-red">Fee due PKR {Number(s.balance).toLocaleString()}</span>}
                {!s.student.qr_token && <span className="pill pill-amber">No QR yet</span>}
                {s.papers.length === 0 && <span className="pill pill-amber">No papers</span>}
              </label>
            ))}
          </div>
        )}

        {slips[0] && (
          <div style={{ marginBottom: 20 }}>
            <h2 className="t-section-title">Preview</h2>
            <div className="rc-preview"><ExamSlip slip={slips[0]} examName={data!.exam.name} term={data!.exam.term} yearLabel={data!.year_label} /></div>
          </div>
        )}
      </div>

      <div className="print-only">
        {toPrint.map((s) => (
          <ExamSlip key={s.student.id} slip={s} examName={data!.exam.name} term={data!.exam.term} yearLabel={data!.year_label} />
        ))}
      </div>
    </AdminLayout>
  );
}
