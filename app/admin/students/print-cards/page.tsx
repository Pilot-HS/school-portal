"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import AdminLayout from "@/components/AdminLayout";
import { useAdmin } from "@/lib/useAdmin";
import { supabase } from "@/lib/supabaseClient";
import { fetchClasses } from "@/lib/classes";
import { studentQrUrl, portalOrigin } from "@/lib/qr";
import { useSchool } from "@/components/SchoolProvider";
import { ID_CARD_CSS, IdCardBack, IdCardFront } from "@/components/StudentIdCard";
import { BLOOD_GROUPS, BLOOD_UNKNOWN, CARD_FIELD_LABELS, missingCardFields } from "@/lib/idCard";
import type { CardFieldKey } from "@/lib/idCard";

// 3 cards across and 3 down: nine cards on every A4 sheet
const PER_PAGE = 9;

const PAGE_CSS = `
.bulk-sheets { overflow-x: auto; }
.bulk-label { font-size: 0.8rem; color: var(--muted); margin: 0 0 6px; }
.bulk-block { margin-bottom: 6px; }
.bulk-page { display: grid; grid-template-columns: repeat(3, 54mm); gap: 6mm; justify-content: center; padding: 8mm 0; background: #fff; border: 1px solid var(--border); border-radius: 6px; margin-bottom: 14px; width: max-content; min-width: 100%; box-sizing: border-box; }
.bulk-page .idc-card { width: 54mm; box-shadow: none; border-radius: 0; outline: 0.2mm solid #c9c9c9; outline-offset: -0.2mm; }
.bulk-back { position: fixed; left: 0; top: 0; right: 0; bottom: 0; background: rgba(0,0,0,0.55); z-index: 1000; display: flex; align-items: center; justify-content: center; padding: 16px; }
.bulk-modal { background: #fff; border-radius: 12px; width: 100%; max-width: 560px; max-height: 92vh; overflow-y: auto; padding: 20px; }
.bulk-fix-row { border: 1px solid var(--border); border-radius: 10px; padding: 12px 14px; margin-bottom: 12px; }
.bulk-fix-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 6px; }
.bulk-later { display: flex; align-items: center; gap: 6px; font-size: 0.85rem; white-space: nowrap; cursor: pointer; }
.bulk-later input { width: auto; }
.bulk-hint { font-size: 0.78rem; color: var(--muted); }
.bulk-list-wrap { overflow-x: auto; }
.bulk-list-wrap th, .bulk-list-wrap td { white-space: nowrap; }
@media print {
  .bulk-wrap { margin-top: 0 !important; }
  .bulk-sheets { overflow: visible; margin: 0; padding: 0; }
  .bulk-page { border: 0; border-radius: 0; margin: 0; padding: 0; background: none; width: auto; min-width: 0; }
  .bulk-block { margin: 0; break-after: page; page-break-after: always; }
  .bulk-block:last-child { break-after: auto; page-break-after: auto; }
}
`;

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

// For the back sides each row of three is turned around, so every back lands exactly behind its front
// when the sheet is printed double-sided (flip on the long edge).
function mirrorRows<T>(page: T[]): (T | null)[] {
  const out: (T | null)[] = [];
  for (let i = 0; i < page.length; i += 3) {
    const row: (T | null)[] = page.slice(i, i + 3);
    while (row.length < 3) row.push(null);
    out.push(...row.reverse());
  }
  return out;
}

async function runPool<T>(items: T[], limit: number, worker: (item: T) => Promise<void>) {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      await worker(items[index]);
    }
  });
  await Promise.all(runners);
}

export default function PrintCardsPage() {
  const { loading: authLoading, fullName } = useAdmin();
  const school = useSchool();
  const logoSrc = school.logoUrl || "/logo.png";

  const [classes, setClasses] = useState<any[]>([]);
  const [classId, setClassId] = useState("");
  const [students, setStudents] = useState<any[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState("");
  const [chosen, setChosen] = useState<Record<string, boolean>>({});
  const [later, setLater] = useState<Record<string, boolean>>({});
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const [side, setSide] = useState<"both" | "front" | "back">("both");
  const [onlyMissing, setOnlyMissing] = useState(false);
  const [message, setMessage] = useState("");

  const [fixIds, setFixIds] = useState<string[] | null>(null);
  const [fixThenPrint, setFixThenPrint] = useState(false);
  const [skipInPopup, setSkipInPopup] = useState<Record<string, boolean>>({});
  const [rowErrors, setRowErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [printRequested, setPrintRequested] = useState(false);

  const photoRequested = useRef<Record<string, string>>({});
  const qrRequested = useRef<Record<string, string>>({});

  useEffect(() => {
    if (authLoading) return;
    fetchClasses().then((r: any) => setClasses(r.data || []));
  }, [authLoading]);

  // Load the students of the chosen class
  useEffect(() => {
    if (!classId) {
      setStudents([]);
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingList(true);
      setListError("");
      setMessage("");
      const { data, error } = await supabase.from("students").select("*, classes(name, grade, section)").eq("class_id", classId);
      if (cancelled) return;
      if (error) {
        setListError(error.message);
        setLoadingList(false);
        return;
      }
      const list = (data || [])
        .filter((s: any) => s.is_active !== false)
        .sort((a: any, b: any) => String(a.roll_no || "").localeCompare(String(b.roll_no || ""), undefined, { numeric: true }));
      photoRequested.current = {};
      qrRequested.current = {};
      const pick: Record<string, boolean> = {};
      for (const s of list) pick[s.id] = true;
      setChosen(pick);
      setLater({});
      setPhotoUrls({});
      setQrs({});
      setStudents(list);
      setLoadingList(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [classId]);

  // Get the photo links and QR codes of the students (again when a photo is added)
  const prepKey = students.map((s) => `${s.id}:${s.photo_path || ""}:${s.qr_token || ""}`).join("|");
  useEffect(() => {
    if (students.length === 0) return;
    (async () => {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData.session?.access_token || "";
      const needPhoto = students.filter((s) => s.photo_path && photoRequested.current[s.id] !== s.photo_path);
      const needQr = students.filter((s) => s.qr_token && qrRequested.current[s.id] !== s.qr_token);
      for (const s of needPhoto) photoRequested.current[s.id] = s.photo_path;
      for (const s of needQr) qrRequested.current[s.id] = s.qr_token;
      await Promise.all([
        runPool(needPhoto, 8, async (s) => {
          let url = "";
          try {
            const res = await fetch("/api/admin/get-signed-url", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
              body: JSON.stringify({ path: s.photo_path }),
            });
            if (res.ok) url = (await res.json()).url || "";
          } catch {
            url = "";
          }
          setPhotoUrls((prev) => ({ ...prev, [s.id]: url }));
        }),
        runPool(needQr, 8, async (s) => {
          let url = "";
          try {
            url = await QRCode.toDataURL(studentQrUrl(portalOrigin(), s.qr_token), { margin: 1, width: 480, errorCorrectionLevel: "M" });
          } catch {
            url = "";
          }
          setQrs((prev) => ({ ...prev, [s.id]: url }));
        }),
      ]);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prepKey]);

  const info = useMemo(() => students.map((s) => ({ s, missing: missingCardFields(s) })), [students]);
  const selectedInfo = info.filter((x) => chosen[x.s.id]);
  const readyList = selectedInfo.filter((x) => x.missing.length === 0).map((x) => x.s);
  const missingList = selectedInfo.filter((x) => x.missing.length > 0);
  const needFixList = missingList.filter((x) => !later[x.s.id]);
  const leftLater = missingList.filter((x) => later[x.s.id]);

  // The cards are drawn only when every photo and QR code of the ready students has arrived
  const preparing = readyList.some((s) => (s.photo_path && photoUrls[s.id] === undefined) || (s.qr_token && qrs[s.id] === undefined));

  useEffect(() => {
    if (!printRequested || preparing) return;
    setPrintRequested(false);
    if (readyList.length === 0) {
      setMessage("There is no complete card to print yet.");
      return;
    }
    setTimeout(() => window.print(), 400);
  }, [printRequested, preparing, readyList.length]);

  function openFix(ids: string[], thenPrint: boolean) {
    setSkipInPopup({});
    setRowErrors({});
    setFixThenPrint(thenPrint);
    setFixIds(ids);
  }

  function onPrint() {
    setMessage("");
    if (needFixList.length > 0) {
      openFix(needFixList.map((x) => x.s.id), true);
      return;
    }
    setPrintRequested(true);
  }

  async function saveFixes(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!fixIds) return;
    setSaving(true);
    setRowErrors({});
    const formData = new FormData(e.currentTarget);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token || "";
    const failed: string[] = [];
    const errors: Record<string, string> = {};
    const nowLater: Record<string, boolean> = {};

    for (const id of fixIds) {
      if (skipInPopup[id]) {
        nowLater[id] = true;
        continue;
      }
      const student = students.find((x) => x.id === id);
      if (!student) continue;
      const body = new FormData();
      body.set("student_id", id);
      let any = false;
      for (const key of missingCardFields(student)) {
        const value = formData.get(`${id}__${key}`);
        if (key === "photo") {
          if (value && typeof value !== "string" && value.size > 0) {
            body.set("photo", value);
            any = true;
          }
        } else if (typeof value === "string" && value.trim() !== "") {
          body.set(key, value.trim());
          any = true;
        }
      }
      if (!any) {
        errors[id] = "Nothing was entered for this student.";
        failed.push(id);
        continue;
      }
      try {
        const res = await fetch("/api/admin/update-card-details", { method: "POST", headers: { Authorization: `Bearer ${token}` }, body });
        let result: any = {};
        try {
          result = await res.json();
        } catch {
          result = {};
        }
        if (!res.ok) {
          errors[id] = result.error || "Could not save this student.";
          failed.push(id);
          continue;
        }
        setStudents((prev) => prev.map((x) => (x.id === id ? { ...x, ...result.student, classes: x.classes } : x)));
      } catch {
        errors[id] = "Could not reach the server. Please try again.";
        failed.push(id);
      }
    }

    setLater((prev) => ({ ...prev, ...nowLater }));
    setSaving(false);
    if (failed.length > 0) {
      setRowErrors(errors);
      setFixIds(failed);
      return;
    }
    setFixIds(null);
    if (fixThenPrint) setPrintRequested(true);
    else setMessage("Details saved.");
  }

  function renderField(id: string, key: CardFieldKey, student: any) {
    const name = `${id}__${key}`;
    const label = CARD_FIELD_LABELS[key];
    if (key === "blood_group") {
      return (
        <div className="form-field" key={key}>
          <label htmlFor={name}>{label}</label>
          <select id={name} name={name} required defaultValue="">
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
          <label htmlFor={name}>{label}</label>
          <input id={name} name={name} type="file" accept="image/jpeg,image/png" required />
        </div>
      );
    }
    return (
      <div className="form-field" key={key}>
        <label htmlFor={name}>{label}</label>
        <input id={name} name={name} type={key === "date_of_birth" ? "date" : key === "parent_phone" ? "tel" : "text"} required defaultValue={student[key] || ""} />
      </div>
    );
  }

  const shownRows = info.filter((x) => !onlyMissing || x.missing.length > 0);
  const frontPages = chunk(readyList, PER_PAGE);
  const backPages = frontPages.map((pg) => mirrorRows(pg));

  // Fronts and backs alternate (front 1, back 1, front 2, ...), ready for a double-sided printer
  const blocks: { key: string; label: string; cards: (any | null)[]; kind: "front" | "back" }[] = [];
  frontPages.forEach((pg, i) => {
    if (side !== "back") blocks.push({ key: `f${i}`, label: `Fronts, sheet ${i + 1} of ${frontPages.length}`, cards: pg, kind: "front" });
    if (side !== "front") blocks.push({ key: `b${i}`, label: `Backs, sheet ${i + 1} of ${frontPages.length}`, cards: backPages[i], kind: "back" });
  });

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;

  return (
    <AdminLayout active="students" fullName={fullName}>
      <style>{ID_CARD_CSS}</style>
      <style>{PAGE_CSS}</style>
      <Link href="/admin/students" className="no-print" style={{ fontSize: "0.85rem", color: "var(--accent-2)" }}>&larr; Back to Students</Link>
      <h1 className="no-print" style={{ fontSize: "1.4rem", marginTop: "10px", marginBottom: "6px" }}>Print ID Cards</h1>
      <p className="no-print" style={{ marginTop: 0, marginBottom: "16px", fontSize: "0.85rem", color: "var(--muted)" }}>
        Choose a class. Nine cards are printed on each A4 sheet, in the colour of the student&apos;s section.
      </p>

      <div className="portal-panel no-print">
        <div style={{ display: "flex", flexWrap: "wrap", gap: "12px", alignItems: "flex-end" }}>
          <div className="form-field" style={{ marginBottom: 0 }}>
            <label htmlFor="bulk-class">Class</label>
            <select id="bulk-class" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">Choose a class&hellip;</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>Class {c.name}</option>
              ))}
            </select>
          </div>
          <div className="form-field" style={{ marginBottom: 0 }}>
            <label htmlFor="bulk-side">Print</label>
            <select id="bulk-side" value={side} onChange={(e) => setSide(e.target.value as "both" | "front" | "back")}>
              <option value="both">Fronts and backs (double-sided printer)</option>
              <option value="front">Fronts only</option>
              <option value="back">Backs only</option>
            </select>
          </div>
          <button type="button" className="btn btn-primary" onClick={onPrint} disabled={students.length === 0 || selectedInfo.length === 0 || preparing}>
            {preparing ? "Getting photos…" : `Print cards (${selectedInfo.length})`}
          </button>
        </div>
        {message ? <p style={{ margin: "12px 0 0", color: "var(--accent-2)" }}>{message}</p> : null}
        {listError ? <p className="error-text">{listError}</p> : null}
      </div>

      {classId && !loadingList && students.length > 0 ? (
        <div className="portal-panel no-print" style={{ marginTop: "16px" }}>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "14px", alignItems: "center", marginBottom: "10px" }}>
            <strong>{readyList.length} ready</strong>
            <span>{needFixList.length} missing details</span>
            <span>{leftLater.length} left for later</span>
            <button type="button" className="btn btn-outline" style={{ padding: "6px 12px" }} onClick={() => {
              const all: Record<string, boolean> = {};
              for (const s of students) all[s.id] = true;
              setChosen(all);
            }}>Select all</button>
            <button type="button" className="btn btn-outline" style={{ padding: "6px 12px" }} onClick={() => setChosen({})}>Select none</button>
            <label style={{ display: "flex", gap: "6px", alignItems: "center", fontSize: "0.85rem" }}>
              <input type="checkbox" style={{ width: "auto" }} checked={onlyMissing} onChange={(e) => setOnlyMissing(e.target.checked)} />
              Show only students with missing details
            </label>
          </div>
          <div className="bulk-list-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th></th>
                  <th>Roll No.</th>
                  <th>Name</th>
                  <th>Card</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shownRows.map(({ s, missing }) => (
                  <tr key={s.id}>
                    <td>
                      <input type="checkbox" style={{ width: "auto" }} checked={!!chosen[s.id]} onChange={(e) => setChosen((prev) => ({ ...prev, [s.id]: e.target.checked }))} aria-label={`Select ${s.full_name}`} />
                    </td>
                    <td>{s.roll_no}</td>
                    <td>{s.full_name}</td>
                    <td>
                      {missing.length === 0 ? (
                        <span className="pill pill-green">Ready</span>
                      ) : (
                        <span className="pill pill-amber" title={missing.map((k) => CARD_FIELD_LABELS[k]).join(", ")}>
                          {later[s.id] ? "Left for later: " : "Missing: "}
                          {missing.map((k) => CARD_FIELD_LABELS[k].replace(" (JPG or PNG)", "")).join(", ")}
                        </span>
                      )}
                    </td>
                    <td>
                      {missing.length > 0 ? (
                        <button type="button" className="btn btn-outline" style={{ padding: "4px 10px", fontSize: "0.8rem" }} onClick={() => openFix([s.id], false)}>
                          Add details
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      {classId && loadingList ? <p className="no-print">Loading students&hellip;</p> : null}
      {classId && !loadingList && students.length === 0 && !listError ? <p className="no-print">There are no active students in this class.</p> : null}

      {readyList.length > 0 ? (
        <div className="bulk-wrap" style={{ marginTop: "18px" }}>
          <h2 className="no-print" style={{ fontSize: "1.1rem" }}>
            Preview: {readyList.length} cards on {frontPages.length} sheet{frontPages.length === 1 ? "" : "s"}
          </h2>
          <p className="no-print bulk-hint" style={{ marginTop: 0 }}>
            Print on A4, double-sided, and flip on the long edge. Choose &ldquo;Actual size&rdquo; (100%) in the print window.
          </p>
          <div className="bulk-sheets">
            {blocks.map((b) => (
              <div className="bulk-block" key={b.key}>
                <div className="bulk-label no-print">{b.label}</div>
                <div className="bulk-page">
                  {b.cards.map((s, i) =>
                    s ? (
                      b.kind === "front" ? (
                        <IdCardFront key={s.id} student={s} photoUrl={photoUrls[s.id] || ""} logoSrc={logoSrc} />
                      ) : (
                        <IdCardBack key={s.id} student={s} qrSrc={qrs[s.id] || ""} logoSrc={logoSrc} />
                      )
                    ) : (
                      <div key={`gap${i}`} />
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {fixIds ? (
        <div className="bulk-back no-print">
          <form className="bulk-modal" onSubmit={saveFixes}>
            <h2 style={{ marginTop: 0, fontSize: "1.1rem" }}>
              {fixThenPrint ? "Some students have missing details" : "Add the missing details"}
            </h2>
            <p style={{ marginTop: 0, fontSize: "0.85rem", color: "var(--muted)" }}>
              Fill in the details to make the card now, or tick &ldquo;Leave for later&rdquo; if you do not have them at the moment.
              {" "}If the blood group is not known, choose &ldquo;Not known (-)&rdquo;.
            </p>
            {fixIds.map((id) => {
              const student = students.find((x) => x.id === id);
              if (!student) return null;
              const missing = missingCardFields(student);
              const skip = !!skipInPopup[id];
              return (
                <div className="bulk-fix-row" key={id}>
                  <div className="bulk-fix-head">
                    <div>
                      <strong>{student.full_name}</strong>
                      <div className="bulk-hint">Roll {student.roll_no} · Class {student.classes?.name}</div>
                    </div>
                    <label className="bulk-later">
                      <input type="checkbox" checked={skip} onChange={(e) => setSkipInPopup((prev) => ({ ...prev, [id]: e.target.checked }))} />
                      Leave for later
                    </label>
                  </div>
                  {rowErrors[id] ? <p className="error-text" style={{ margin: "4px 0" }}>{rowErrors[id]}</p> : null}
                  {skip ? <p className="bulk-hint" style={{ margin: "4px 0" }}>No card will be printed for this student now.</p> : missing.map((key) => renderField(id, key, student))}
                </div>
              );
            })}
            <div style={{ display: "flex", gap: "10px", marginTop: "14px", flexWrap: "wrap" }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? "Saving…" : fixThenPrint ? "Save and print cards" : "Save details"}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setFixIds(null)} disabled={saving}>
                Cancel
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </AdminLayout>
  );
}
