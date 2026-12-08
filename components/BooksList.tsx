"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, ExternalLink, Search } from "lucide-react";
import { teacherApi } from "@/lib/teacherApi";

const MEDIUMS = ["All", "English", "Urdu", "Sindhi"];
const ROMAN = ["", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI", "XII"];

// The books of one class. Students/parents pass studentId; staff choose the class number.
// STBB books open on the Sindh Textbook Board's own eBooks site, so they are always the board's current files.
export default function BooksList({ studentId, canPickGrade = false, onDelete }: { studentId?: string; canPickGrade?: boolean; onDelete?: (id: string) => void }) {
  const [grade, setGrade] = useState<number>(6);
  const [data, setData] = useState<any>(null);
  const [medium, setMedium] = useState("All");
  const [q, setQ] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
    const path = studentId ? `/api/books?student_id=${studentId}` : `/api/books?grade=${grade}`;
    teacherApi(path).then(({ ok, data: d }) => (ok ? setData(d) : setError(d.error || "Could not load the books.")));
  }, [studentId, grade]);

  const list = useMemo(() => {
    const match = (b: any) => (medium === "All" || !b.medium || b.medium === medium) && (!q || `${b.title} ${b.subject || ""}`.toLowerCase().includes(q.toLowerCase()));
    return { stbb: (data?.stbb || []).filter(match), custom: (data?.custom || []).filter(match) };
  }, [data, medium, q]);

  const hasCatalog = data && data.stbb.length > 0;

  return (
    <div>
      {canPickGrade && (
        <div className="portal-panel no-print" style={{ maxWidth: 320 }}>
          <div className="form-field" style={{ margin: 0 }}>
            <label htmlFor="bk_grade">Class</label>
            <select id="bk_grade" value={grade} onChange={(e) => setGrade(parseInt(e.target.value, 10))}>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((g) => <option key={g} value={g}>Class {ROMAN[g]} ({g})</option>)}
            </select>
          </div>
        </div>
      )}

      {error && <p className="error-text" role="alert">{error}</p>}
      {!data && !error && <div className="skeleton" style={{ height: 140 }} />}

      {data && !data.grade && <div className="portal-panel"><div className="t-empty"><BookOpen size={28} />The class of this student could not be worked out, so no books are shown.</div></div>}

      {data && data.grade && (
        <>
          <div className="portal-panel">
            <div className="chip-row">
              {MEDIUMS.map((m) => <button key={m} className={`rc-chip ${medium === m ? "on" : ""}`} onClick={() => setMedium(m)}>{m === "All" ? "All mediums" : m}</button>)}
            </div>
            <div style={{ position: "relative", maxWidth: 360 }}>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a book" aria-label="Search books" style={{ paddingRight: 36 }} />
              <Search size={16} style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", color: "var(--muted)", pointerEvents: "none" }} />
            </div>
            <p className="form-note" style={{ marginBottom: 0 }}>
              Books of the Sindh Textbook Board. Each one opens on the board&apos;s own website (<a href={data.all_url} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-2)" }}>see all Class {ROMAN[data.grade]} books there</a>), where you can read or download it.
            </p>
          </div>

          {list.custom.length > 0 && (
            <div className="portal-panel">
              <h2>School Books &amp; Notes</h2>
              {list.custom.map((b: any) => (
                <div className="hall-row" key={b.id}>
                  <BookOpen size={16} />
                  <span style={{ flex: 1 }}><strong>{b.title}</strong>{b.subject ? ` · ${b.subject}` : ""}{b.note ? <div style={{ fontSize: "0.78rem", color: "var(--muted)" }}>{b.note}</div> : null}</span>
                  {b.medium && <span className="pill pill-gray">{b.medium}</span>}
                  <a className="btn btn-outline" style={{ padding: "3px 10px", fontSize: "0.78rem" }} href={b.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={12} /> Open</a>
                  {onDelete && <button className="btn btn-outline no-print" style={{ padding: "3px 10px", fontSize: "0.78rem", color: "#a13636" }} onClick={() => onDelete(b.id)}>Remove</button>}
                </div>
              ))}
            </div>
          )}

          <div className="portal-panel">
            <h2>Textbooks (STBB){hasCatalog ? ` · ${list.stbb.length}` : ""}</h2>
            {!hasCatalog ? (
              <div>
                <p style={{ marginTop: 0 }}>The list for this class is not stored in the portal. Open it on the board&apos;s website:</p>
                <div className="chip-row">
                  {data.links.map((l: any) => <a key={l.medium} className="btn btn-outline" href={l.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> {l.medium}</a>)}
                </div>
              </div>
            ) : list.stbb.length === 0 ? (
              <p>No book matches.</p>
            ) : (
              list.stbb.map((b: any) => (
                <div className="hall-row" key={b.id}>
                  <BookOpen size={16} />
                  <span style={{ flex: 1 }}><strong>{b.title}</strong>{b.year ? <span style={{ color: "var(--muted)", fontSize: "0.78rem" }}> · {b.year}</span> : null}</span>
                  <span className="pill pill-gray">{b.medium}</span>
                  <a className="btn btn-outline" style={{ padding: "3px 10px", fontSize: "0.78rem" }} href={b.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={12} /> Open</a>
                </div>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}
