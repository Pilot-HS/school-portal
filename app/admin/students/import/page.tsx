"use client";

import { portalOrigin } from "@/lib/qr";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Download, Upload, FileSpreadsheet, CheckCircle2, ArrowLeft, KeyRound, Printer } from "lucide-react";
import { teacherApi } from "@/lib/teacherApi";
import { supabase } from "@/lib/supabaseClient";
import AdminLayout from "@/components/AdminLayout";
import { readSpreadsheet, toStudentRecords, StudentImportRecord } from "@/lib/readSpreadsheet";
import SchoolLogo from "@/components/SchoolLogo";
import { useSchool } from "@/components/SchoolProvider";

type RowResult = { row: number; name: string; roll_no: string; class_name: string; status: "ok" | "error"; message?: string };
type Summary = { total: number; ok: number; errors: number; imported: number };

export default function ImportStudentsPage() {
  const school = useSchool();
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [ready, setReady] = useState(false);
  const [fullName, setFullName] = useState("");

  const [fileName, setFileName] = useState("");
  const [records, setRecords] = useState<StudentImportRecord[]>([]);
  const [results, setResults] = useState<RowResult[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [checking, setChecking] = useState(false);
  const [importing, setImporting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  // logins for the students that were just imported
  const [importedIds, setImportedIds] = useState<string[]>([]);
  const [wantStudent, setWantStudent] = useState(true);
  const [wantParent, setWantParent] = useState(false);
  const [makingLogins, setMakingLogins] = useState(false);
  const [loginRows, setLoginRows] = useState<any[]>([]);
  const [loginFailed, setLoginFailed] = useState<{ name: string; label: string; error: string }[]>([]);
  const [loginError, setLoginError] = useState("");
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    setOrigin(portalOrigin());
  }, []);

  async function makeLogins() {
    const kinds = [wantStudent && "student", wantParent && "parent"].filter(Boolean) as string[];
    if (kinds.length === 0 || importedIds.length === 0) return;
    setMakingLogins(true);
    setLoginError("");
    setLoginRows([]);
    setLoginFailed([]);
    const rows: any[] = [];
    const bad: any[] = [];
    for (const kind of kinds) {
      for (let i = 0; i < importedIds.length; i += 50) {
        const { ok, data } = await teacherApi("/api/admin/bulk-logins", { body: { kind, student_ids: importedIds.slice(i, i + 50) } });
        if (!ok) {
          setLoginError(data.error || "Something went wrong. The logins made so far are listed below.");
          break;
        }
        rows.push(...data.created);
        bad.push(...data.failed);
        setLoginRows([...rows]);
        setLoginFailed([...bad]);
      }
    }
    setMakingLogins(false);
  }

  function downloadLoginCsv() {
    const table = [["Role", "Name", "Class", "Roll", "Login ID", "Password"], ...loginRows.map((c) => [c.role, c.name, c.label, c.roll, c.login_id || c.email, c.password])];
    const csv = table.map((r) => r.map((x: any) => `"${String(x).replace(/"/g, '""')}"`).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = "new-logins.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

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
      setReady(true);
    })();
  }, [router]);

  async function callApi(rows: StudentImportRecord[], dryRun: boolean) {
    const { data } = await supabase.auth.getSession();
    const res = await fetch("/api/admin/import-students", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token}` },
      body: JSON.stringify({ rows, dry_run: dryRun }),
    });
    const json = await res.json().catch(() => ({}));
    return { ok: res.ok, json };
  }

  function reset() {
    setFileName("");
    setRecords([]);
    setResults([]);
    setSummary(null);
    setDone(false);
    setError("");
    setImportedIds([]);
    setLoginRows([]);
    setLoginFailed([]);
    setLoginError("");
    if (fileInput.current) fileInput.current.value = "";
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError("");
    setResults([]);
    setSummary(null);
    setDone(false);
    setFileName(file.name);
    setChecking(true);
    try {
      const rows = await readSpreadsheet(file);
      const { records: recs, missing } = toStudentRecords(rows);
      if (missing.length > 0) {
        setError(`These column titles are missing from the file: ${missing.join(", ")}. Please use the template without changing the titles.`);
        setRecords([]);
        setChecking(false);
        return;
      }
      if (recs.length === 0) {
        setError("The file has no student rows. Add students starting from row 2.");
        setRecords([]);
        setChecking(false);
        return;
      }
      setRecords(recs);
      const { ok, json } = await callApi(recs, true);
      if (!ok) {
        setError(json.error || "Could not check the file. Please try again.");
      } else {
        setResults(json.results);
        setSummary(json.summary);
      }
    } catch (err: any) {
      setError(err?.message || "This file couldn't be read. Please use the template.");
      setRecords([]);
    }
    setChecking(false);
  }

  async function handleImport() {
    if (!summary || summary.ok === 0) return;
    setImporting(true);
    setError("");
    const { ok, json } = await callApi(records, false);
    if (!ok) {
      setError(json.error || "Import failed. Nothing was changed. Please try again.");
    } else {
      setResults(json.results);
      setSummary(json.summary);
      setImportedIds(json.imported_ids || []);
      setDone(true);
    }
    setImporting(false);
  }

  if (!ready) {
    return (
      <div className="skeleton-wrap" aria-busy="true">
        <div className="skeleton" style={{ height: 120 }} />
        <div className="skeleton" style={{ height: 200 }} />
      </div>
    );
  }

  const problems = results.filter((r) => r.status === "error");

  return (
    <AdminLayout active="students" fullName={fullName}>
      <Link href="/admin/students" className="t-back no-print"><ArrowLeft size={15} /> Students</Link>
      <h1 className="t-page-title no-print" style={{ marginTop: 8 }}>Import Students from a File</h1>

      <div className="portal-panel no-print">
        <h2>Step 1 &mdash; Download the template</h2>
        <p style={{ marginTop: 0 }}>
          Fill in one student per row. Full Name, Roll No and Class are required. GR Number and Parent Phone are optional but useful: the GR number becomes the login ID and the phone number is used for WhatsApp fee reminders. The sheet named
          &ldquo;Instructions&rdquo; explains every column.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a className="btn btn-primary" href="/student-import-template.xlsx" download>
            <Download size={15} /> Excel template (.xlsx)
          </a>
          <a className="btn btn-outline" href="/student-import-template.csv" download>
            <FileSpreadsheet size={15} /> CSV template
          </a>
        </div>
      </div>

      <div className="portal-panel no-print">
        <h2>Step 2 &mdash; Upload your filled file</h2>
        <p style={{ marginTop: 0 }}>You&apos;ll see a preview first. Nothing is saved until you press Import.</p>
        <label className="import-drop">
          <Upload size={22} />
          <span>{fileName || "Tap to choose an Excel or CSV file"}</span>
          <input ref={fileInput} type="file" accept=".xlsx,.csv,.txt" onChange={handleFile} disabled={checking || importing} />
        </label>
        {checking && <p className="t-hint">Checking your file&hellip;</p>}
        {error && <p className="error-text" role="alert">{error}</p>}
      </div>

      {summary && (
        <div className="portal-panel no-print">
          {done ? (
            <div className="import-done">
              <CheckCircle2 size={28} />
              <div>
                <h2 style={{ margin: 0 }}>{summary.imported} {summary.imported === 1 ? "student" : "students"} added</h2>
                {summary.errors > 0 && <p style={{ margin: "4px 0 0" }}>{summary.errors} {summary.errors === 1 ? "row was" : "rows were"} skipped. See below.</p>}
              </div>
            </div>
          ) : (
            <>
              <h2>Step 3 &mdash; Check and import</h2>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
                <span className="pill pill-green">{summary.ok} ready</span>
                <span className={`pill ${summary.errors > 0 ? "pill-red" : "pill-gray"}`}>{summary.errors} with problems</span>
              </div>
              {summary.errors > 0 && summary.ok > 0 && (
                <p className="t-hint" style={{ marginTop: 0 }}>Rows with problems will be skipped. Fix them in your file and upload it again if you want them added.</p>
              )}
              {summary.ok === 0 && <p className="error-text" style={{ marginTop: 0 }}>No row can be imported yet. Fix the problems below and upload the file again.</p>}
            </>
          )}

          {(done ? problems : results).length > 0 && (
            <div style={{ overflowX: "auto", maxHeight: 420, overflowY: "auto", marginTop: 8 }}>
              <table className="data-table">
                <thead><tr><th>Row</th><th>Name</th><th>Roll</th><th>Class</th><th>Result</th></tr></thead>
                <tbody>
                  {(done ? problems : results).map((r) => (
                    <tr key={r.row + r.name}>
                      <td>{r.row}</td>
                      <td>{r.name || "—"}</td>
                      <td>{r.roll_no || "—"}</td>
                      <td>{r.class_name || "—"}</td>
                      <td>
                        {r.status === "ok" ? (
                          <span className="pill pill-green">{done ? "Added" : "Ready"}</span>
                        ) : (
                          <span style={{ color: "#a13636", fontSize: "0.82rem" }}>{r.message}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
            {done ? (
              <>
                <Link href="/admin/students" className="btn btn-primary">View students</Link>
                <button className="btn btn-outline" onClick={reset}>Import another file</button>
              </>
            ) : (
              <>
                <button className="btn btn-primary" onClick={handleImport} disabled={importing || summary.ok === 0}>
                  {importing ? "Importing…" : `Import ${summary.ok} ${summary.ok === 1 ? "student" : "students"}`}
                </button>
                <button className="btn btn-outline" onClick={reset} disabled={importing}>Start over</button>
              </>
            )}
          </div>
        </div>
      )}

      {done && importedIds.length > 0 && (
        <div className="portal-panel no-print">
          <h2>Make logins for these {importedIds.length} students</h2>
          <p style={{ marginTop: 0 }}>Each login is linked to its student. The login ID is the GR number (students without one get a class-and-roll ID). Passwords are shown once, so print or download them.</p>
          <label className="rc-chip" style={{ marginBottom: 6 }}><input type="checkbox" checked={wantStudent} onChange={(e) => setWantStudent(e.target.checked)} /> Student logins</label>{" "}
          <label className="rc-chip" style={{ marginBottom: 6 }}><input type="checkbox" checked={wantParent} onChange={(e) => setWantParent(e.target.checked)} /> Parent logins</label>
          <div>
            <button className="btn btn-primary" onClick={makeLogins} disabled={makingLogins || (!wantStudent && !wantParent)}>
              <KeyRound size={15} /> {makingLogins ? `Creating… ${loginRows.length}` : "Create logins"}
            </button>
          </div>
          {loginError && <p className="error-text" role="alert">{loginError}</p>}
          {loginRows.length > 0 && (
            <>
              <div className="t-error" style={{ background: "#fff7e0", color: "#7a5a00", borderColor: "#ecd48b", marginTop: 12 }}>
                <span><strong>Save these now.</strong> Passwords can&apos;t be shown again after you leave this page.</span>
              </div>
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "12px 0" }}>
                <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print slips</button>
                <button className="btn btn-outline" onClick={downloadLoginCsv}><Download size={15} /> Download list (CSV)</button>
              </div>
              <div style={{ overflowX: "auto", maxHeight: 320, overflowY: "auto" }}>
                <table className="data-table">
                  <thead><tr><th>Name</th><th>Class</th><th>Login ID</th><th>Password</th></tr></thead>
                  <tbody>
                    {loginRows.map((c) => (
                      <tr key={c.email}>
                        <td>{c.name}</td><td>{c.label}{c.roll ? ` · Roll ${c.roll}` : ""}</td>
                        <td style={{ fontFamily: "monospace", fontSize: "0.8rem" }}>{c.login_id || c.email}</td>
                        <td style={{ fontFamily: "monospace", fontWeight: 700 }}>{c.password}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {loginFailed.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <strong>{loginFailed.length} could not be created</strong>
              {loginFailed.map((f, i) => <p key={i} className="error-text" style={{ margin: "4px 0" }}>{f.name} ({f.label}): {f.error}</p>)}
            </div>
          )}
        </div>
      )}

      <div className="print-only">
        <div className="slip-grid">
          {loginRows.map((c) => (
            <div className="slip" key={c.email}>
              <SchoolLogo size={32} hd className="slip-logo" />
              <div className="slip-school">{school.name}</div>
              <div className="slip-role">{c.role === "parent" ? "Parent" : "Student"} Portal Login</div>
              <div className="slip-name">{c.name}</div>
              <div className="slip-line">{c.label}{c.roll ? ` · Roll ${c.roll}` : ""}</div>
              <div className="slip-line">Website: <strong>{origin}/login</strong></div>
              <div className="slip-line">Login ID: <strong>{c.login_id || c.email}</strong></div>
              <div className="slip-line">Password: <strong className="slip-pw">{c.password}</strong></div>
              <div className="slip-note">Please change your password after your first login.</div>
            </div>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}
