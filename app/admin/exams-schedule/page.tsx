"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import AdminLayout from "@/components/AdminLayout";

const statusPill = (s?: string) =>
  s === "published" ? <span className="pill pill-green">Published</span> : s === "locked" ? <span className="pill pill-amber">Locked</span> : <span className="pill pill-gray">Marks open</span>;

export default function ExamsSchedulePage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState("");
  const [exams, setExams] = useState<any[]>([]);
  const [academicYears, setAcademicYears] = useState<any[]>([]);

  const [name, setName] = useState("");
  const [term, setTerm] = useState("");
  const [academicYearId, setAcademicYearId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [feeAmount, setFeeAmount] = useState("");
  const [feeDue, setFeeDue] = useState("");
  const [blockSlip, setBlockSlip] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function loadExams() {
    const { data } = await supabase.from("exams").select("*, academic_years(label)").order("created_at", { ascending: false });
    setExams(data || []);
  }

  useEffect(() => {
    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData.session;
      if (!session) { router.replace("/login"); return; }
      const { data: profile } = await supabase.from("profiles").select("role, full_name").eq("id", session.user.id).single();
      if (!profile || profile.role !== "admin") { router.replace(profile?.role ? `/${profile.role}` : "/login"); return; }
      setFullName(profile.full_name);

      const { data: years } = await supabase.from("academic_years").select("*").order("label", { ascending: false });
      setAcademicYears(years || []);
      const current = (years || []).find((y: any) => y.is_current);
      if (current) setAcademicYearId(current.id);

      await loadExams();
      setLoading(false);
    })();
  }, [router]);

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;
    const res = await fetch("/api/admin/create-exam", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        name, term, academic_year_id: academicYearId, start_date: startDate, end_date: endDate,
        fee_amount: feeAmount, fee_due_date: feeDue, block_slip_unpaid: blockSlip,
      }),
    });
    const result = await res.json();
    if (!res.ok) {
      setMessage({ type: "error", text: result.error || "Something went wrong." });
    } else {
      setMessage({ type: "success", text: `${name} scheduled. Now open "Papers" to add each subject with its date and time.` });
      setName(""); setTerm(""); setStartDate(""); setEndDate(""); setFeeAmount(""); setFeeDue(""); setBlockSlip(false);
      await loadExams();
    }
    setSubmitting(false);
  }

  if (loading) return <div className="loading-shell">Loading&hellip;</div>;

  const small = { padding: "4px 10px", fontSize: "0.78rem" } as const;

  return (
    <AdminLayout active="exams" fullName={fullName}>
      <Link href="/admin/exams" style={{ fontSize: "0.85rem", color: "var(--accent-2)" }}>&larr; Back to Exams &amp; Results</Link>
      <h1 style={{ fontSize: "1.4rem", marginTop: "10px", marginBottom: "20px" }}>Exam Scheduling</h1>

      <div className="portal-panel" style={{ maxWidth: "560px" }}>
        <h2>Schedule a New Exam</h2>
        <form onSubmit={handleAdd}>
          <div className="form-field">
            <label htmlFor="name">Exam name</label>
            <input id="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Term 1 Test, Mid Term, Final Exam" />
          </div>
          <div className="form-grid">
            <div className="form-field">
              <label htmlFor="term">Term</label>
              <input id="term" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="e.g. Term 1" />
            </div>
            <div className="form-field">
              <label htmlFor="academic_year_id">Academic year</label>
              <select id="academic_year_id" value={academicYearId} onChange={(e) => setAcademicYearId(e.target.value)}>
                <option value="">Select&hellip;</option>
                {academicYears.map((y) => <option key={y.id} value={y.id}>{y.label}{y.is_current ? " (Current)" : ""}</option>)}
              </select>
              {academicYears.length === 0 && <p className="form-note" style={{ marginBottom: 0 }}>None yet. <Link href="/admin/academic-years" style={{ color: "var(--accent-2)" }}>Add an academic year</Link>.</p>}
            </div>
            <div className="form-field">
              <label htmlFor="start_date">Exam starts</label>
              <input id="start_date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="end_date">Exam ends</label>
              <input id="end_date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="fee_amount">Exam fee (PKR, optional)</label>
              <input id="fee_amount" type="number" min="0" inputMode="numeric" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} placeholder="e.g. 200" />
            </div>
            <div className="form-field">
              <label htmlFor="fee_due">Fee due date</label>
              <input id="fee_due" type="date" value={feeDue} onChange={(e) => setFeeDue(e.target.value)} />
            </div>
          </div>
          <label className="rc-chip" style={{ marginBottom: 14 }}>
            <input type="checkbox" checked={blockSlip} onChange={(e) => setBlockSlip(e.target.checked)} /> Do not give the exam slip until the fee is paid
          </label>
          <p className="form-note" style={{ marginTop: 0 }}>Marks of exams made here stay hidden from students and parents until you publish them (Publish Results).</p>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Scheduling…" : "Schedule Exam"}
          </button>
          {message && <p className={message.type === "success" ? "success-text" : "error-text"}>{message.text}</p>}
        </form>
      </div>

      <div className="portal-panel">
        <h2>Scheduled Exams</h2>
        {exams.length === 0 ? <p>No exams scheduled yet.</p> : (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead><tr><th>Name</th><th>Term</th><th>Year</th><th>Dates</th><th>Fee</th><th>Results</th><th>Manage</th></tr></thead>
              <tbody>
                {exams.map((e) => (
                  <tr key={e.id}>
                    <td>{e.name}</td>
                    <td>{e.term || "\u2014"}</td>
                    <td>{e.academic_years?.label || "\u2014"}</td>
                    <td>{e.start_date || "\u2014"} {e.end_date ? `\u2013 ${e.end_date}` : ""}</td>
                    <td>{e.fee_amount ? `PKR ${Number(e.fee_amount).toLocaleString()}` : "\u2014"}</td>
                    <td>{e.is_formal ? statusPill(e.results_status) : <span className="pill pill-gray">Class test</span>}</td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        <Link href={`/admin/exams-schedule/${e.id}`} className="btn btn-outline" style={small}>Papers</Link>
                        <Link href={`/admin/exams-schedule/${e.id}/datesheet`} className="btn btn-outline" style={small}>Date sheet</Link>
                        <Link href={`/admin/exams-schedule/${e.id}/slips`} className="btn btn-outline" style={small}>Slips</Link>
                        <Link href={`/admin/exams-schedule/${e.id}/seating`} className="btn btn-outline" style={small}>Seating</Link>
                        <Link href={`/admin/exams-schedule/${e.id}/duties`} className="btn btn-outline" style={small}>Duty roster</Link>
                      </div>
                    </td>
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
