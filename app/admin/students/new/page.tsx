"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { fetchClasses } from "@/lib/classes";
import AdminLayout from "@/components/AdminLayout";
import CustomFieldInputs from "@/components/CustomFieldInputs";

export default function NewStudentPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState("");
  const [classes, setClasses] = useState<any[]>([]);
  const [academicYears, setAcademicYears] = useState<any[]>([]);
  const [unlinkedStudentLogins, setUnlinkedStudentLogins] = useState<any[]>([]);
  const [unlinkedParentLogins, setUnlinkedParentLogins] = useState<any[]>([]);
  const [customFields, setCustomFields] = useState<any[]>([]);
  const [defaultAcademicYearId, setDefaultAcademicYearId] = useState("");

  const [createdLogins, setCreatedLogins] = useState<{ name: string; logins: any[] } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function loadDropdownData() {
    const [{ data: classData }, { data: studentProfiles }, { data: parentProfiles }, { data: existingStudents }, { data: years }] = await Promise.all([
      fetchClasses(),
      supabase.from("profiles").select("id, full_name").eq("role", "student"),
      supabase.from("profiles").select("id, full_name").eq("role", "parent"),
      supabase.from("students").select("profile_id, parent_profile_id"),
      supabase.from("academic_years").select("*").order("label", { ascending: false }),
    ]);

    setClasses(classData || []);
    setAcademicYears(years || []);
    const current = (years || []).find((y: any) => y.is_current);
    if (current) setDefaultAcademicYearId(current.id);

    const linkedStudentIds = new Set((existingStudents || []).map((s) => s.profile_id).filter(Boolean));
    setUnlinkedStudentLogins((studentProfiles || []).filter((p) => !linkedStudentIds.has(p.id)));
    setUnlinkedParentLogins(parentProfiles || []);
  }

  useEffect(() => {
    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const session = sessionData.session;
      if (!session) {
        router.replace("/login");
        return;
      }
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, full_name")
        .eq("id", session.user.id)
        .single();
      if (!profile || profile.role !== "admin") {
        router.replace(profile?.role ? `/${profile.role}` : "/login");
        return;
      }
      setFullName(profile.full_name);
      await loadDropdownData();

      const { data: fields } = await supabase
        .from("custom_field_definitions")
        .select("*")
        .eq("form_type", "student")
        .eq("is_active", true)
        .order("display_order");
      setCustomFields(fields || []);

      setLoading(false);
    })();
  }, [router]);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setMessage(null);
    setCreatedLogins(null);

    const form = e.currentTarget;
    const formData = new FormData(form);
    const studentName = formData.get("full_name") as string;

    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;

    const res = await fetch("/api/admin/create-student", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: formData,
    });
    const result = await res.json();

    if (!res.ok) {
      setMessage({ type: "error", text: result.error || "Something went wrong." });
    } else {
      const errs: string[] = result.login_errors || [];
      setMessage(errs.length ? { type: "error", text: `${studentName} was added, but: ${errs.join(" ")}` } : { type: "success", text: `${studentName} added.` });
      if ((result.logins || []).length) setCreatedLogins({ name: studentName, logins: result.logins });
      form.reset();
      await loadDropdownData();
    }
    setSubmitting(false);
  }

  if (loading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="students" fullName={fullName}>
      <h1 className="no-print" style={{ fontSize: "1.4rem", marginTop: "10px" }}>Add a Student</h1>

      {classes.length === 0 && (
        <div className="portal-panel" style={{ borderColor: "#c9992e" }}>
          <p style={{ margin: 0 }}>
            No classes exist yet. <Link href="/admin/classes" style={{ color: "var(--accent-2)", fontWeight: 600 }}>Add a class first</Link>, then come back here.
          </p>
        </div>
      )}

      <div className="portal-panel no-print" style={{ maxWidth: "480px" }}>
        <form onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="full_name">Student's full name</label>
            <input id="full_name" name="full_name" required />
          </div>
          <div className="form-field">
            <label htmlFor="roll_no">Roll number</label>
            <input id="roll_no" name="roll_no" required />
          </div>
          <div className="form-field">
            <label htmlFor="gr_number">GR Number (optional)</label>
            <input id="gr_number" name="gr_number" />
          </div>
          <div className="form-field">
            <label htmlFor="date_of_birth">Date of birth (optional)</label>
            <input id="date_of_birth" name="date_of_birth" type="date" />
          </div>
          <div className="form-field">
            <label htmlFor="father_name">Father&apos;s name (optional)</label>
            <input id="father_name" name="father_name" />
          </div>
          <div className="form-field">
            <label htmlFor="blood_group">Blood group (optional)</label>
            <select id="blood_group" name="blood_group">
              <option value="">Not recorded</option>
              <option>A+</option>
              <option>A-</option>
              <option>B+</option>
              <option>B-</option>
              <option>AB+</option>
              <option>AB-</option>
              <option>O+</option>
              <option>O-</option>
              <option value="-">Not known (-)</option>
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="parent_phone">Parent phone (emergency contact, optional)</label>
            <input id="parent_phone" name="parent_phone" type="tel" placeholder="0300-1234567" />
          </div>
          <div className="form-field">
            <label htmlFor="photo">Photograph (optional)</label>
            <input id="photo" name="photo" type="file" accept="image/jpeg,image/png" />
          </div>
          <div className="form-field">
            <label htmlFor="house">House (optional)</label>
            <select id="house" name="house">
              <option value="">Not assigned</option>
              <option>Iqbal</option>
              <option>Jinnah</option>
              <option>Liaquat</option>
              <option>Fatima</option>
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="class_id">Class</label>
            <select id="class_id" name="class_id" required>
              <option value="">Select a class&hellip;</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.grade}-{c.section}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="academic_year_id">Academic year</label>
            <select id="academic_year_id" name="academic_year_id" defaultValue={defaultAcademicYearId}>
              <option value="">Select&hellip;</option>
              {academicYears.map((y) => (
                <option key={y.id} value={y.id}>{y.label}{y.is_current ? " (Current)" : ""}</option>
              ))}
            </select>
            {academicYears.length === 0 && (
              <p className="form-note" style={{ marginBottom: 0 }}>
                No academic year exists yet. This field is optional, but you can <Link href="/admin/academic-years" style={{ color: "var(--accent-2)", fontWeight: 600 }}>add an academic year</Link> (for example 2026-27) and mark it as current.
              </p>
            )}
          </div>
          <div className="form-field">
            <label htmlFor="profile_id">Link to a student login (optional)</label>
            <select id="profile_id" name="profile_id">
              <option value="">No login yet / skip</option>
              {unlinkedStudentLogins.map((p) => (
                <option key={p.id} value={p.id}>{p.full_name}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="parent_profile_id">Link to a parent login (optional)</label>
            <select id="parent_profile_id" name="parent_profile_id">
              <option value="">No parent login yet / skip</option>
              {unlinkedParentLogins.map((p) => (
                <option key={p.id} value={p.id}>{p.full_name}</option>
              ))}
            </select>
          </div>
          <div className="form-field">
            <label>Or make new logins now</label>
            <label className="rc-chip" style={{ marginBottom: 6 }}>
              <input type="checkbox" name="create_student_login" value="1" /> Create a student login
            </label>
            <label className="rc-chip">
              <input type="checkbox" name="create_parent_login" value="1" /> Create a parent login
            </label>
            <p className="form-note" style={{ marginBottom: 0 }}>The login ID comes from the GR number (add the GR number above). The password is shown once after saving, so write it down or print it.</p>
          </div>
          <CustomFieldInputs definitions={customFields} section="Student Information" />
          <button type="submit" className="btn btn-primary" disabled={submitting || classes.length === 0}>
            {submitting ? "Adding…" : "Add Student"}
          </button>
          {message && <p className={message.type === "success" ? "success-text" : "error-text"}>{message.text}</p>}
        </form>
      </div>

      {createdLogins && (
        <div className="portal-panel" style={{ maxWidth: "480px", borderColor: "#1f5a41" }}>
          <h2>Logins for {createdLogins.name}</h2>
          <p className="form-note" style={{ marginTop: 0 }}>The password is shown only now. Write it down or print this box and give it to the family.</p>
          {createdLogins.logins.map((l) => (
            <div key={l.role} style={{ marginBottom: 10 }}>
              <strong>{l.role === "student" ? "Student" : "Parent"}</strong>
              <div>Login ID: <code>{l.login_id}</code></div>
              <div>Password: <code>{l.password}</code></div>
            </div>
          ))}
          <p className="form-note" style={{ marginBottom: 10 }}>Sign in at the portal login page. Students type their GR number and parents type p + GR number (shown above as the Login ID).</p>
          <button type="button" className="btn btn-outline" onClick={() => window.print()}>Print</button>
        </div>
      )}

      <p style={{ fontSize: "0.82rem", color: "var(--muted)", maxWidth: "480px" }}>
        Already made the login? Choose it in the lists above to link it. To make many logins at once, use <Link href="/admin/bulk-logins" style={{ color: "var(--accent-2)" }}>Bulk Logins</Link>, or <Link href="/admin/create-user" style={{ color: "var(--accent-2)" }}>Create New Account</Link> for one.
      </p>
    </AdminLayout>
  );
}
