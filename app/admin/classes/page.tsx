"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import { fetchClasses } from "@/lib/classes";
import AdminLayout from "@/components/AdminLayout";

const GRADES = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"];
const SECTIONS = ["A", "B", "C", "D", "E", "F", "G", "H"];

async function post(path: string, body: any) {
  const { data } = await supabase.auth.getSession();
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` }, body: JSON.stringify(body) });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, json };
}

export default function ClassesPage() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [fullName, setFullName] = useState("");
  const [classes, setClasses] = useState<any[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [grade, setGrade] = useState("");
  const [section, setSection] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    const [{ data: cls }, { data: kids }] = await Promise.all([fetchClasses(), supabase.from("students").select("class_id")]);
    setClasses(cls || []);
    const c: Record<string, number> = {};
    (kids || []).forEach((s: any) => {
      c[String(s.class_id)] = (c[String(s.class_id)] || 0) + 1;
    });
    setCounts(c);
  }, []);

  useEffect(() => {
    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData.session;
      if (!session) {
        router.replace("/login");
        return;
      }
      const { data: profile } = await supabase.from("profiles").select("role, full_name").eq("id", session.user.id).single();
      if (!profile || profile.role !== "admin") {
        router.replace(profile?.role ? `/${profile.role}` : "/login");
        return;
      }
      setFullName(profile.full_name);
      await load();
      setReady(true);
    })();
  }, [router, load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const { ok, json } = await post("/api/admin/create-class", { grade, section });
    if (!ok) setMessage({ type: "error", text: json.error || "Could not add the class." });
    else {
      setMessage({ type: "success", text: `Class ${grade}-${section} added.` });
      setSection("");
      await load();
    }
    setBusy(false);
  }

  async function remove(c: any) {
    if (!window.confirm(`Delete the empty class ${c.grade}-${c.section}?`)) return;
    const { ok, json } = await post("/api/admin/delete-class", { id: c.id });
    if (!ok) setMessage({ type: "error", text: json.error || "Could not delete it." });
    else {
      setMessage({ type: "success", text: `Class ${c.grade}-${c.section} deleted.` });
      await load();
    }
  }

  if (!ready) return <div className="skeleton-wrap"><div className="skeleton" style={{ height: 240 }} /></div>;

  // Group by grade: Class 6 (A B C D), Class 7 ...
  const byGrade = new Map<string, any[]>();
  classes.forEach((c) => {
    const g = String(c.grade).trim();
    if (!byGrade.has(g)) byGrade.set(g, []);
    byGrade.get(g)!.push(c);
  });

  return (
    <AdminLayout active="classes" fullName={fullName}>
      <h1 className="t-page-title">Classes</h1>

      <form className="portal-panel" onSubmit={add} style={{ maxWidth: 520 }}>
        <h2>Add a class</h2>
        <div className="t-form-grid">
          <div className="form-field">
            <label htmlFor="c_grade">Class (grade)</label>
            <select id="c_grade" required value={grade} onChange={(e) => setGrade(e.target.value)}>
              <option value="">Choose…</option>
              {GRADES.map((g) => <option key={g} value={g}>{g === "10" ? "10 (Matric)" : g}</option>)}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="c_section">Section</label>
            <select id="c_section" required value={section} onChange={(e) => setSection(e.target.value)}>
              <option value="">Choose…</option>
              {SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>
        <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Adding…" : "Add class"}</button>
        {message && <p className={message.type === "success" ? "success-text" : "error-text"} role="status">{message.text}</p>}
      </form>

      <div className="portal-panel">
        <h2>All classes ({classes.length})</h2>
        {classes.length === 0 ? (
          <p>No classes yet. Add one above, or use Setup &amp; Cleanup to create Classes 6 to 10 with sections A to D.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table className="data-table">
              <thead><tr><th>Class</th><th>Sections</th></tr></thead>
              <tbody>
                {Array.from(byGrade.entries()).map(([g, list]) => (
                  <tr key={g}>
                    <td style={{ whiteSpace: "nowrap" }}><strong>{g === "10" ? "10 (Matric)" : g}</strong></td>
                    <td>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                        {list.map((c) => {
                          const n = counts[String(c.id)] || 0;
                          return (
                            <span key={c.id} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "5px 10px", border: "1px solid var(--border)", borderRadius: 999, background: "#fafbf8", fontSize: "0.85rem" }}>
                              <strong>{String(c.section).trim().toUpperCase()}</strong>
                              <span style={{ color: "var(--muted)" }}>{n} student{n === 1 ? "" : "s"}</span>
                              {n === 0 && (
                                <button type="button" onClick={() => remove(c)} aria-label={`Delete class ${g}-${c.section}`} style={{ border: "none", background: "none", cursor: "pointer", color: "#b3261e", padding: 0, display: "flex" }}>
                                  <Trash2 size={14} />
                                </button>
                              )}
                            </span>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="t-hint">The bin icon appears only for classes with no students. A class that is used by students, the timetable, homework or tests can&apos;t be deleted.</p>
      </div>
    </AdminLayout>
  );
}
