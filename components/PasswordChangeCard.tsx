"use client";

import { useCallback, useEffect, useState } from "react";
import { teacherApi } from "@/lib/teacherApi";
import { fmtDate } from "@/lib/examHelpers";

// One-time password change for the logged-in student or parent: ask -> a teacher/admin approves -> choose a new password.
export default function PasswordChangeCard() {
  const [state, setState] = useState<string>("loading");
  const [usedAt, setUsedAt] = useState("");
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { ok, data } = await teacherApi("/api/password/status");
    if (!ok) { setState("hidden"); return; }
    setState(data.state || "none");
    setUsedAt(data.used_at || "");
  }, []);

  useEffect(() => { load(); }, [load]);

  async function ask() {
    setBusy(true); setMsg(null);
    const { ok, data } = await teacherApi("/api/password/request", { body: {} });
    setBusy(false);
    if (!ok) { setMsg({ type: "error", text: data.error || "Could not send the request." }); return; }
    await load();
  }

  async function change(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (pw !== pw2) { setMsg({ type: "error", text: "The two passwords are not the same." }); return; }
    setBusy(true);
    const { ok, data } = await teacherApi("/api/password/change", { body: { new_password: pw } });
    setBusy(false);
    if (!ok) { setMsg({ type: "error", text: data.error || "Could not change the password." }); return; }
    setPw(""); setPw2("");
    setMsg({ type: "success", text: "Your password is changed. Use the new one next time you log in." });
    await load();
  }

  if (state === "loading" || state === "hidden" || state === "unavailable") return null;

  return (
    <div className="portal-panel no-print">
      <h2>My Password</h2>
      {(state === "none" || state === "rejected") && (
        <>
          <p style={{ marginTop: 0 }}>{state === "rejected" ? "Your last request was not approved. " : ""}You can change your password <strong>once</strong>. Ask the school first; a teacher or the office will approve it.</p>
          <button className="btn btn-outline" onClick={ask} disabled={busy}>Ask to change my password</button>
        </>
      )}
      {state === "pending" && <p style={{ margin: 0 }}>Your request is waiting for a teacher or the school office to approve it. Check here again later.</p>}
      {state === "approved" && (
        <form onSubmit={change} style={{ maxWidth: 360 }}>
          <p style={{ marginTop: 0 }}>Approved. Choose your new password. You can do this only once, so remember it.</p>
          <div className="form-field"><label htmlFor="pc_new">New password (at least 8 characters)</label><input id="pc_new" type="password" autoComplete="new-password" minLength={8} required value={pw} onChange={(e) => setPw(e.target.value)} /></div>
          <div className="form-field"><label htmlFor="pc_new2">Type it again</label><input id="pc_new2" type="password" autoComplete="new-password" minLength={8} required value={pw2} onChange={(e) => setPw2(e.target.value)} /></div>
          <button className="btn btn-primary" type="submit" disabled={busy}>{busy ? "Saving…" : "Change my password"}</button>
        </form>
      )}
      {state === "used" && <p style={{ margin: 0 }}>You changed your password{usedAt ? ` on ${fmtDate(String(usedAt).slice(0, 10))}` : ""}. If you forget it, ask your teacher or the school office for a new one.</p>}
      {msg && <p className={msg.type === "success" ? "success-text" : "error-text"} role="status">{msg.text}</p>}
    </div>
  );
}
