"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "@/lib/routeParams";
import Link from "next/link";
import { Printer, MessageCircle } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import AdminLayout from "@/components/AdminLayout";
import { useAdmin } from "@/lib/useAdmin";
import { dayName, fmtDate, fmtTimeRange } from "@/lib/examHelpers";
import SchoolLogo from "@/components/SchoolLogo";
import { useSchool } from "@/components/SchoolProvider";

const classText = (c: any) => c?.name || [c?.grade, c?.section].filter(Boolean).join("-");

export default function DateSheetPage() {
  const { name: SCHOOL } = useSchool();
  const params = useParams();
  const examId = params.id as string;
  const { loading: authLoading, fullName } = useAdmin();
  const [exam, setExam] = useState<any>(null);
  const [papers, setPapers] = useState<any[]>([]);
  const [classFilter, setClassFilter] = useState("all");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (authLoading) return;
    (async () => {
      const [{ data: e }, { data: p }] = await Promise.all([
        supabase.from("exams").select("*").eq("id", examId).single(),
        supabase.from("exam_subjects").select("*, classes(name, grade, section), subjects(name)").eq("exam_id", examId).not("exam_date", "is", null),
      ]);
      setExam(e);
      setPapers(p || []);
      setLoaded(true);
    })();
  }, [authLoading, examId]);

  const groups = useMemo(() => {
    const by = new Map<string, { label: string; rows: any[] }>();
    papers.forEach((r) => {
      const k = String(r.class_id);
      if (!by.has(k)) by.set(k, { label: classText(r.classes), rows: [] });
      by.get(k)!.rows.push(r);
    });
    const list = Array.from(by.entries()).map(([id, g]) => ({
      id,
      label: g.label,
      rows: g.rows.sort((a, b) => String(a.exam_date).localeCompare(String(b.exam_date)) || String(a.start_time || "").localeCompare(String(b.start_time || ""))),
    }));
    return list.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  }, [papers]);

  const shown = classFilter === "all" ? groups : groups.filter((g) => g.id === classFilter);

  function whatsappLink(g: { label: string; rows: any[] }) {
    const lines = g.rows.map((r) => `${dayName(r.exam_date).slice(0, 3)} ${fmtDate(r.exam_date)}, ${fmtTimeRange(r.start_time, r.end_time)}: ${r.subjects?.name}${r.room ? ` (${r.room})` : ""}`);
    const text = `*${SCHOOL}*\n*Date sheet: ${exam?.name}${exam?.term ? ` (${exam.term})` : ""}*\nClass ${g.label}\n\n${lines.join("\n")}\n\nPlease make sure your child brings the exam slip to every paper.`;
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }

  if (authLoading || !loaded) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="exams" fullName={fullName}>
      <div className="no-print">
        <Link href={`/admin/exams-schedule/${examId}`} style={{ fontSize: "0.85rem", color: "var(--accent-2)" }}>&larr; Back to papers</Link>
        <h1 style={{ fontSize: "1.4rem", margin: "10px 0 16px" }}>Date Sheet &mdash; {exam?.name}</h1>
        <div className="portal-panel" style={{ display: "flex", gap: 12, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div className="form-field" style={{ margin: 0, minWidth: 200 }}>
            <label htmlFor="cf">Class</label>
            <select id="cf" value={classFilter} onChange={(e) => setClassFilter(e.target.value)}>
              <option value="all">All classes</option>
              {groups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
            </select>
          </div>
          <button className="btn btn-primary" onClick={() => window.print()} disabled={shown.length === 0}><Printer size={15} /> Print date sheet</button>
        </div>
        {groups.length === 0 && <div className="portal-panel"><p>No papers with a date have been added yet.</p></div>}
      </div>

      {shown.map((g) => (
        <div key={g.id}>
          <div className="datesheet">
            <div style={{ textAlign: "center", borderBottom: "2px solid #000", paddingBottom: 6, marginBottom: 8, position: "relative" }}>
              <SchoolLogo size={64} hd style={{ position: "absolute", left: 0, top: 0 }} />
              <div style={{ fontSize: "14pt", fontWeight: 700 }}>{SCHOOL}</div>
              <div style={{ fontWeight: 700, letterSpacing: 1 }}>DATE SHEET</div>
              <div>{exam?.name}{exam?.term ? ` · ${exam.term}` : ""} &mdash; Class {g.label}</div>
            </div>
            <table>
              <thead><tr><th>Date</th><th>Day</th><th>Time</th><th style={{ textAlign: "left" }}>Subject</th><th>Room</th></tr></thead>
              <tbody>
                {g.rows.map((r) => (
                  <tr key={r.id}>
                    <td>{fmtDate(r.exam_date)}</td>
                    <td>{dayName(r.exam_date)}</td>
                    <td>{fmtTimeRange(r.start_time, r.end_time)}</td>
                    <td style={{ textAlign: "left" }}>{r.subjects?.name}</td>
                    <td>{r.room || "\u2014"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "16mm", fontSize: "9pt" }}>
              <div style={{ textAlign: "center", width: 180 }}><div style={{ borderTop: "1px solid #000", marginBottom: 3 }} />Head Master</div>
            </div>
          </div>
          <div className="no-print" style={{ textAlign: "center", marginBottom: 18 }}>
            <a className="btn btn-outline" href={whatsappLink(g)} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /> Send Class {g.label} date sheet on WhatsApp</a>
          </div>
        </div>
      ))}
    </AdminLayout>
  );
}
