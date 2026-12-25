"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useParams } from "@/lib/routeParams";
import Link from "next/link";
import QRCode from "qrcode";
import { supabase } from "@/lib/supabaseClient";
import AdminLayout from "@/components/AdminLayout";
import { studentQrUrl, portalOrigin } from "@/lib/qr";
import { useSchool } from "@/components/SchoolProvider";
import { ID_CARD_CSS, IdCardBack, IdCardFront } from "@/components/StudentIdCard";
import {
  BLOOD_GROUPS,
  BLOOD_UNKNOWN,
  CARD_FIELD_LABELS,
  CARD_FIELD_ORDER,
  hasCardTheme,
  missingCardFields,
  themeForSection,
} from "@/lib/idCard";
import type { CardFieldKey } from "@/lib/idCard";

export default function StudentIdCardPage() {
  const router = useRouter();
  const school = useSchool();
  const logoSrc = school.logoUrl || "/logo.png";
  const params = useParams();
  const studentId = params.id as string;

  const [loading, setLoading] = useState(true);
  const [fullName, setFullName] = useState("");
  const [student, setStudent] = useState<any>(null);
  const [photoUrl, setPhotoUrl] = useState("");
  const [qrSrc, setQrSrc] = useState("");
  const [modalMode, setModalMode] = useState<"none" | "missing" | "edit">("none");
  const [modalFields, setModalFields] = useState<CardFieldKey[]>([]);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  async function loadPhoto(path: string, token: string) {
    const res = await fetch("/api/admin/get-signed-url", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ path }),
    });
    const result = await res.json();
    if (res.ok) setPhotoUrl(result.url);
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

      const { data: studentRow } = await supabase
        .from("students")
        .select("*, classes(name, grade, section)")
        .eq("id", studentId)
        .single();
      if (studentRow) {
        setStudent(studentRow);
        if (studentRow.photo_path) await loadPhoto(studentRow.photo_path, session.access_token);
        const missing = missingCardFields(studentRow);
        if (missing.length > 0) {
          setModalFields(missing);
          setModalMode("missing");
        }
      }
      setLoading(false);
    })();
  }, [router, studentId]);

  useEffect(() => {
    if (!student || !student.qr_token) {
      setQrSrc("");
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(studentQrUrl(portalOrigin(), student.qr_token), { margin: 1, width: 480, errorCorrectionLevel: "M" })
      .then((url: string) => {
        if (!cancelled) setQrSrc(url);
      })
      .catch(() => {
        if (!cancelled) setQrSrc("");
      });
    return () => {
      cancelled = true;
    };
  }, [student]);

  function openEdit() {
    setFormError("");
    setModalFields(CARD_FIELD_ORDER);
    setModalMode("edit");
  }

  function cancelModal() {
    if (modalMode === "missing") {
      router.push("/admin/students");
      return;
    }
    setModalMode("none");
  }

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFormError("");
    const formData = new FormData(e.currentTarget);
    formData.set("student_id", studentId);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token || "";
    try {
      const res = await fetch("/api/admin/update-card-details", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const result = await res.json();
      if (!res.ok) {
        setFormError(result.error || "Could not save the details.");
        setSaving(false);
        return;
      }
      const merged = { ...student, ...result.student };
      const photoChanged = merged.photo_path && merged.photo_path !== student.photo_path;
      setStudent(merged);
      if (photoChanged) await loadPhoto(merged.photo_path, token);
      setSaving(false);
      setModalMode("none");
    } catch {
      setFormError("Could not reach the server. Please try again.");
      setSaving(false);
    }
  }

  function renderField(key: CardFieldKey) {
    const required = modalMode === "missing";
    const label = CARD_FIELD_LABELS[key];
    if (key === "blood_group") {
      return (
        <div className="form-field" key={key}>
          <label htmlFor="card_blood_group">{label}</label>
          <select id="card_blood_group" name="blood_group" required={required} defaultValue={student.blood_group || ""}>
            <option value="">Select&hellip;</option>
            {BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>{g}</option>
            ))}
            <option value={BLOOD_UNKNOWN}>Not known (-)</option>
          </select>
        </div>
      );
    }
    if (key === "photo") {
      return (
        <div className="form-field" key={key}>
          <label htmlFor="card_photo">{modalMode === "edit" ? "Replace photograph (optional)" : label}</label>
          <input id="card_photo" name="photo" type="file" accept="image/jpeg,image/png" required={required} />
        </div>
      );
    }
    return (
      <div className="form-field" key={key}>
        <label htmlFor={`card_${key}`}>{label}</label>
        <input
          id={`card_${key}`}
          name={key}
          type={key === "date_of_birth" ? "date" : key === "parent_phone" ? "tel" : "text"}
          required={required}
          defaultValue={student[key] || ""}
        />
      </div>
    );
  }

  if (loading) return <div className="loading-shell">Loading&hellip;</div>;
  if (!student) return <AdminLayout active="students" fullName={fullName}><p>Student not found.</p></AdminLayout>;

  const section = student.classes?.section || "";
  const theme = themeForSection(section);
  const colorName = theme.section === "A" ? "green" : theme.section === "B" ? "blue" : theme.section === "C" ? "yellow" : "purple";

  return (
    <AdminLayout active="students" fullName={fullName}>
      <style>{ID_CARD_CSS}</style>
      <Link href="/admin/students" className="no-print" style={{ fontSize: "0.85rem", color: "var(--accent-2)" }}>&larr; Back to Students</Link>
      <h1 className="no-print" style={{ fontSize: "1.4rem", marginTop: "10px", marginBottom: "10px" }}>Student ID Card</h1>
      <p className="no-print" style={{ marginTop: 0, marginBottom: "16px", fontSize: "0.85rem", color: "var(--muted)" }}>
        {hasCardTheme(section)
          ? `Section ${theme.section} uses the ${colorName} card.`
          : "This class has no section A to D, so the green card is used."}
      </p>

      <div className="no-print" style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginBottom: "20px" }}>
        <button className="btn btn-primary" onClick={() => window.print()}>
          Print / Save as PDF
        </button>
        <button className="btn btn-outline" onClick={openEdit}>
          Edit card details
        </button>
      </div>

      <div className="idc-sheet">
        <IdCardFront student={student} photoUrl={photoUrl} logoSrc={logoSrc} />
        <IdCardBack student={student} qrSrc={qrSrc} logoSrc={logoSrc} />
      </div>

      {modalMode !== "none" && (
        <div
          className="no-print"
          style={{ position: "fixed", left: 0, top: 0, right: 0, bottom: 0, background: "rgba(0,0,0,0.55)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}
        >
          <form
            onSubmit={handleSave}
            style={{ background: "#fff", borderRadius: "10px", maxWidth: "420px", width: "100%", maxHeight: "90vh", overflowY: "auto", padding: "20px" }}
          >
            <h2 style={{ marginTop: 0, fontSize: "1.1rem" }}>
              {modalMode === "missing" ? "Add the missing details" : "Edit card details"}
            </h2>
            <p style={{ marginTop: 0, fontSize: "0.85rem", color: "var(--muted)" }}>
              {modalMode === "missing"
                ? `${student.full_name}'s card needs these details. Fill them in to generate the card.`
                : "Change anything printed on the card. Empty boxes are left as they are."}
            </p>
            {modalFields.map((key) => renderField(key))}
            {formError && <p className="error-text">{formError}</p>}
            <div style={{ display: "flex", gap: "10px", marginTop: "14px" }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving\u2026" : modalMode === "missing" ? "Save & generate card" : "Save changes"}
              </button>
              <button type="button" className="btn btn-outline" onClick={cancelModal}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      )}
    </AdminLayout>
  );
}
