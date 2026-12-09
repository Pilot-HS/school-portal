"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AdminLayout from "@/components/AdminLayout";
import SchoolLogo from "@/components/SchoolLogo";
import { useSchool } from "@/components/SchoolProvider";
import { supabase } from "@/lib/supabaseClient";
import { teacherApi } from "@/lib/teacherApi";
import { useAdmin } from "@/lib/useAdmin";

// One place to change the school's name and logo. They change on every page, printed paper and message.
export default function SchoolSettingsPage() {
  const { loading, fullName } = useAdmin();
  const router = useRouter();
  const school = useSchool();
  const [name, setName] = useState("");
  const [shortName, setShortName] = useState("");
  const [tagline, setTagline] = useState("");
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [logoMsg, setLogoMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setName(school.customName ? school.name : "");
    setShortName(school.shortName);
    setTagline(school.tagline);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [school.name, school.shortName, school.tagline, school.customName]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setBusy(true);
    const { ok, data } = await teacherApi("/api/admin/school-settings", { body: { name, short_name: shortName, tagline } });
    setBusy(false);
    if (!ok) { setMsg({ type: "error", text: data.error || "Could not save." }); return; }
    setMsg({ type: "success", text: "Saved. The new name is used everywhere." });
    router.refresh();
  }

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setLogoMsg(null);
    setBusy(true);
    const { data: s } = await supabase.auth.getSession();
    const form = new FormData();
    form.append("file", file);
    const res = await fetch("/api/admin/school-logo", { method: "POST", headers: { Authorization: `Bearer ${s.session?.access_token}` }, body: form });
    const data = await res.json().catch(() => ({}));
    setBusy(false);
    if (fileInput.current) fileInput.current.value = "";
    if (!res.ok) { setLogoMsg({ type: "error", text: data.error || "Could not upload the logo." }); return; }
    setLogoMsg({ type: "success", text: "Logo changed. It now shows everywhere." });
    router.refresh();
  }

  async function resetLogo() {
    if (!window.confirm("Go back to the logo that came with the portal?")) return;
    setBusy(true);
    const { ok, data } = await teacherApi("/api/admin/school-logo", { body: { action: "reset" } });
    setBusy(false);
    setLogoMsg(ok ? { type: "success", text: "The original logo is back." } : { type: "error", text: data.error || "Could not reset." });
    if (ok) router.refresh();
  }

  if (loading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="school-settings" fullName={fullName}>
      <h1 className="t-page-title">School Name &amp; Logo</h1>
      <p style={{ color: "var(--muted)", maxWidth: 640, marginTop: -6 }}>
        Change these here once. They update the top bar of every portal, the login page, the school website, exam slips, report cards, receipts, ID cards, attendance sheets, printed lists, QR check pages and WhatsApp messages.
      </p>

      <div className="portal-panel" style={{ maxWidth: 560 }}>
        <h2>Logo</h2>
        <div style={{ display: "flex", gap: 18, alignItems: "center", flexWrap: "wrap" }}>
          <SchoolLogo size={110} hd />
          <div style={{ flex: 1, minWidth: 220 }}>
            <input ref={fileInput} type="file" accept="image/png,image/jpeg,image/webp" onChange={upload} disabled={busy} aria-label="Choose a new logo" />
            <p className="form-note">Use a round or square PNG with a real see-through background (not a picture of a checkerboard), at least 400 × 400 pixels and under 2 MB.</p>
            <button className="btn btn-outline" onClick={resetLogo} disabled={busy || !school.logoUrl}>Use the original logo</button>
          </div>
        </div>
        {logoMsg && <p className={logoMsg.type === "success" ? "success-text" : "error-text"} role="status">{logoMsg.text}</p>}
      </div>

      <div className="portal-panel" style={{ maxWidth: 560 }}>
        <h2>Name</h2>
        <form onSubmit={save}>
          <div className="form-field">
            <label htmlFor="ss_name">Full school name (printed on papers)</label>
            <input id="ss_name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Government Boys High School, P.H. Pilot, Dadu" maxLength={120} />
            <p className="form-note" style={{ marginBottom: 0 }}>Leave empty to use the default name.</p>
          </div>
          <div className="form-field">
            <label htmlFor="ss_short">Short name (top bar)</label>
            <input id="ss_short" value={shortName} onChange={(e) => setShortName(e.target.value)} maxLength={40} />
          </div>
          <div className="form-field">
            <label htmlFor="ss_tag">Tagline (login page; can be left empty)</label>
            <input id="ss_tag" value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={100} />
          </div>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Save name"}</button>
          {msg && <p className={msg.type === "success" ? "success-text" : "error-text"} role="status">{msg.text}</p>}
        </form>
      </div>

      <div className="portal-panel" style={{ maxWidth: 560 }}>
        <h2>How it looks now</h2>
        <div className="print-header" style={{ display: "flex" }}>
          <SchoolLogo size={56} hd />
          <div>
            <div className="print-header-school">{school.name}</div>
            <div className="print-header-title">REPORT CARD</div>
          </div>
        </div>
        <p className="form-note" style={{ marginBottom: 0 }}>Top bar: <strong>{school.shortName}</strong>{school.tagline ? <> · Login page tagline: <em>{school.tagline}</em></> : null}</p>
      </div>
    </AdminLayout>
  );
}
