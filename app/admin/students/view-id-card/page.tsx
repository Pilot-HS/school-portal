"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useParams } from "@/lib/routeParams";
import Link from "next/link";
import QRCode from "qrcode";
import { supabase } from "@/lib/supabaseClient";
import AdminLayout from "@/components/AdminLayout";
import { studentQrUrl } from "@/lib/qr";
import { useSchool } from "@/components/SchoolProvider";
import {
  BLOOD_GROUPS,
  CARD_FIELD_LABELS,
  CARD_FIELD_ORDER,
  SCHOOL_ADDRESS,
  SCHOOL_PHONE,
  bloodLabel,
  classLabel,
  formatCardDate,
  hasCardTheme,
  missingCardFields,
  themeForSection,
} from "@/lib/idCard";
import type { CardFieldKey } from "@/lib/idCard";

// All sizes inside the card use "cqw" (1% of the card width), so the card looks the same on screen and on paper.
const CARD_CSS = `
.idc-sheet { display: flex; flex-wrap: wrap; gap: 24px; align-items: flex-start; }
.idc-card { position: relative; width: 320px; max-width: 100%; aspect-ratio: 2 / 3; container-type: inline-size; overflow: hidden; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.18); background: #fff; font-family: "Segoe UI", Roboto, Arial, sans-serif; color: #1d1d1d; }
.idc-bg { position: absolute; left: 0; top: 0; width: 100%; height: 100%; object-fit: fill; }
.idc-logo { position: absolute; border-radius: 50%; background: #fff; box-sizing: border-box; padding: 1.2cqw; border: 0.7cqw solid var(--idc-gold); box-shadow: 0 0.6cqw 1.6cqw rgba(0,0,0,0.25); display: flex; align-items: center; justify-content: center; }
.idc-logo img { width: 100%; height: 100%; object-fit: contain; display: block; }
.idc-photo-outer { position: absolute; left: 24%; width: 52%; top: var(--idc-pt); height: var(--idc-ph); box-sizing: border-box; border: 0.5cqw solid var(--idc-gold); border-radius: 3.2cqw; padding: 0.9cqw; background: #fff; }
.idc-photo-inner { width: 100%; height: 100%; box-sizing: border-box; border: 1.3cqw solid var(--idc-primary); border-radius: 2.2cqw; overflow: hidden; background: #eef1ee; display: flex; align-items: center; justify-content: center; }
.idc-photo-inner img { width: 100%; height: 100%; object-fit: cover; display: block; }
.idc-nophoto { font-size: 3cqw; color: #6b7a71; text-align: center; }
.idc-fronttext { position: absolute; left: 4%; right: 4%; top: 77.6%; display: flex; flex-direction: column; align-items: center; gap: 1.6cqw; }
.idc-name { text-align: center; font-weight: 800; letter-spacing: 0.04em; text-transform: uppercase; color: var(--idc-ink); line-height: 1.12; }
.idc-classline { text-align: center; font-size: 3.9cqw; color: #1d1d1d; }
.idc-classline b { font-weight: 800; }
.idc-sep { margin: 0 2.2cqw; color: #888; }
.idc-back { position: absolute; left: 0; right: 0; bottom: 6.6%; display: flex; flex-direction: column; align-items: center; justify-content: space-between; }
.idc-back > * { flex-shrink: 0; }
.idc-details { width: 90%; text-align: center; font-size: 3.3cqw; line-height: 1.35; color: #1f1f1f; }
.idc-help-title { text-align: center; font-size: 3.3cqw; font-weight: 800; color: var(--idc-ink); letter-spacing: 0.02em; }
.idc-help-title span { display: inline-block; border-bottom: 0.35cqw solid var(--idc-primary); padding-bottom: 0.8cqw; }
.idc-bullets { width: 84%; box-sizing: border-box; margin: 0; padding-left: 4.5cqw; font-size: 2.8cqw; line-height: 1.25; color: #222; }
.idc-bullets li { margin-bottom: 0.7cqw; }
.idc-bottom { width: 92%; display: flex; align-items: center; gap: 3cqw; }
.idc-side { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2.4cqw; }
.idc-found { box-sizing: border-box; padding: 1.4cqw 1.6cqw; border: 0.5cqw solid var(--idc-primary); border-radius: 2.4cqw; background: #fff; text-align: center; font-size: 2.3cqw; line-height: 1.3; }
.idc-found strong { display: block; font-size: 2.5cqw; font-weight: 800; margin-bottom: 0.4cqw; }
.idc-qr { width: 31cqw; flex-shrink: 0; box-sizing: border-box; padding: 1.2cqw; border: 0.5cqw solid var(--idc-primary); border-radius: 2.4cqw; background: #fff; text-align: center; }
.idc-qr img { width: 100%; display: block; }
.idc-qr span { display: block; margin: 1.3cqw -1cqw 0; white-space: nowrap; font-size: 1.8cqw; font-weight: 800; line-height: 1.2; }
.idc-emergency { text-align: center; font-size: 2.4cqw; font-weight: 600; color: #222; line-height: 1.3; }
.idc-emergency b { display: block; font-size: 3cqw; font-weight: 800; }
@page { size: A4; margin: 10mm; }
@media print {
  .idc-sheet { flex-wrap: nowrap; gap: 6mm; }
  .idc-card { width: 54mm; box-shadow: none; border-radius: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;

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
    QRCode.toDataURL(studentQrUrl(window.location.origin, student.qr_token), { margin: 1, width: 480, errorCorrectionLevel: "M" })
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
          type={key === "date_of_birth" ? "date" : "text"}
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
  const cardVars = {
    "--idc-primary": theme.primary,
    "--idc-gold": theme.gold,
    "--idc-ink": theme.ink,
    "--idc-pt": theme.photoTop,
    "--idc-ph": theme.photoHeight,
  } as React.CSSProperties;
  const nameLength = String(student.full_name || "").length;
  const nameSize = nameLength > 30 ? 4.2 : nameLength > 24 ? 4.8 : nameLength > 18 ? 5.6 : 6.4;
  const colorName = theme.section === "A" ? "green" : theme.section === "B" ? "blue" : theme.section === "C" ? "yellow" : "purple";

  return (
    <AdminLayout active="students" fullName={fullName}>
      <style>{CARD_CSS}</style>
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
        <div className="idc-card" style={cardVars}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="idc-bg" src={theme.image} alt="" />
          <div className="idc-logo" style={{ left: `${theme.logo.left}cqw`, top: `${theme.logo.top}cqw`, width: `${theme.logo.size}cqw`, height: `${theme.logo.size}cqw` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logoSrc} alt="School logo" />
          </div>
          <div className="idc-photo-outer">
            <div className="idc-photo-inner">
              {photoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt={student.full_name} />
              ) : (
                <span className="idc-nophoto">No Photo</span>
              )}
            </div>
          </div>
          <div className="idc-fronttext">
            <div className="idc-name" style={{ fontSize: `${nameSize}cqw` }}>{student.full_name}</div>
            <div className="idc-classline">
              Roll No: <b>{student.roll_no || "\u2014"}</b>
              <span className="idc-sep">|</span>
              Class: <b>{classLabel(student.classes?.grade, section)}</b>
            </div>
          </div>
        </div>

        <div className="idc-card" style={cardVars}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="idc-bg" src={theme.image} alt="" />
          <div className="idc-logo" style={{ left: `${theme.logo.left}cqw`, top: `${theme.logo.top}cqw`, width: `${theme.logo.size}cqw`, height: `${theme.logo.size}cqw` }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logoSrc} alt="School logo" />
          </div>
          <div className="idc-back" style={{ top: theme.backTop }}>
            <div className="idc-details">
              <div>Father Name: {student.father_name || "\u2014"}</div>
              <div>GR No: {student.gr_number || "\u2014"}</div>
              <div>Date of Birth: {formatCardDate(student.date_of_birth) || "\u2014"}</div>
              <div>Blood Group: {bloodLabel(student.blood_group) || "\u2014"}</div>
            </div>
            <div className="idc-help-title"><span>STUDENT HELPLINE &amp; CARD INFO</span></div>
            <ul className="idc-bullets">
              <li>Use this card for daily attendance, library books, lab entry, and exam hall check-in.</li>
              <li>Keep it with you during school hours and visit the office if lost or damaged.</li>
            </ul>
            <div className="idc-bottom">
              <div className="idc-qr">
                {qrSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qrSrc} alt="QR code" />
                ) : null}
                <span>SCAN FOR ATTENDANCE,<br />LIBRARY &amp; PORTAL</span>
              </div>
              <div className="idc-side">
                <div className="idc-found">
                  <strong>IF FOUND PLEASE RETURN TO SCHOOL OFFICE</strong>
                  {SCHOOL_ADDRESS}
                </div>
                <div className="idc-emergency">
                  EMERGENCY CONTACT:
                  <b>{SCHOOL_PHONE}</b>
                </div>
              </div>
            </div>
          </div>
        </div>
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
