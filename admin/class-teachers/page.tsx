"use client";

import { useCallback, useEffect, useState } from "react";
import AdminLayout from "@/components/AdminLayout";
import { supabase } from "@/lib/supabaseClient";
import { teacherApi } from "@/lib/teacherApi";
import { useAdmin } from "@/lib/useAdmin";
import { classLabel } from "@/lib/teacherUi";

// Choose the class teacher of every class. A class teacher can take attendance, enter marks and see the students
// of that class even if the timetable has not been set up yet.
export default function ClassTeachersPage() {
  const { loading, fullName } = useAdmin();
  const [classes, setClasses] = useState<any[]>([]);
  const [teachers, setTeachers] = useState<any[]>([]);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    const [c, t] = await Promise.all([
      supabase.from("classes").select("*").order("name"),
      supabase.from("teachers").select("id, full_name, is_active").order("full_name"),
    ]);
    setClasses(c.data || []);
    setTeachers((t.data || []).filter((x: any) => x.is_active !== false));
    setLoaded(true);
  }, []);

  useEffect(() => { if (!loading) load(); }, [loading, load]);

  async function save(classId: string, teacherId: string) {
    setMsg(null);
    const { ok, data } = await teacherApi("/api/admin/set-class-teacher", { body: { class_id: classId, teacher_id: teacherId || null } });
    if (!ok) { setMsg({ type: "error", text: data.error || "Could not save." }); return; }
    setMsg({ type: "success", text: "Saved." });
    setClasses((cs) => cs.map((c) => (c.id === classId ? { ...c, class_teacher_id: teacherId || null } : c)));
  }

  if (loading || !loaded) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="class-teachers" fullName={fullName}>
      <h1 className="t-page-title">Class Teachers</h1>
      <p style={{ color: "var(--muted)", maxWidth: 640, marginTop: -6 }}>
        A class teacher gets that class in their teacher panel straight away (attendance, marks, students, slips), without needing a timetable.
        A teacher can be class teacher of more than one class.
      </p>
      {msg && <p className={msg.type === "success" ? "success-text" : "error-text"} role="status">{msg.text}</p>}
      <div className="portal-panel" style={{ maxWidth: 560 }}>
        {classes.length === 0 && <p>No classes yet.</p>}
        {classes.map((c) => (
          <div className="hall-row" key={c.id}>
            <strong style={{ minWidth: 70 }}>{classLabel(c)}</strong>
            <select value={c.class_teacher_id || ""} onChange={(e) => save(c.id, e.target.value)} aria-label={`Class teacher of ${classLabel(c)}`}>
              <option value="">No class teacher</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}
            </select>
          </div>
        ))}
      </div>
    </AdminLayout>
  );
}
