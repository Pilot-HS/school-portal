"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useParams } from "@/lib/routeParams";
import { CheckCircle2, XCircle } from "lucide-react";
import SchoolLogo from "@/components/SchoolLogo";

// PUBLIC page opened by scanning the QR on a report card. Shows whether the printed marks are genuine.
function VerifyInner() {
  const params = useParams();
  const search = useSearchParams();
  const token = String(params?.token || "");
  const e = search.get("e") || "";
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch(`/api/verify-report?token=${encodeURIComponent(token)}&e=${encodeURIComponent(e)}`, { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) setError(d.error || "This code is not valid.");
        else setData(d);
      })
      .catch(() => setError("Could not check right now. Please try again."));
  }, [token, e]);

  if (error) return <div className="scan-wrap"><div className="hall-flash bad"><XCircle size={18} style={{ verticalAlign: "-3px" }} /> {error}</div></div>;
  if (!data) return <div className="loading-shell">Checking&hellip;</div>;

  return (
    <div className="scan-wrap">
      <div style={{ textAlign: "center", marginBottom: 12 }}><SchoolLogo size={84} hd /></div>
      <div className={`hall-flash ${data.all_genuine ? "ok" : "bad"}`} style={{ fontSize: "1.05rem" }}>
        {data.all_genuine ? <><CheckCircle2 size={20} style={{ verticalAlign: "-4px" }} /> This report card is genuine.</> : <><XCircle size={20} style={{ verticalAlign: "-4px" }} /> The marks on this card do not match the school record.</>}
      </div>
      <div className="portal-panel">
        <p style={{ margin: "0 0 4px", color: "var(--muted)", fontSize: "0.8rem" }}>{data.school}</p>
        <h2 style={{ margin: "0 0 4px" }}>{data.student.full_name}</h2>
        <p style={{ margin: 0 }}>Class {data.student.class_name} · Roll No. {data.student.roll_no}</p>
      </div>
      {data.checks.map((c: any, i: number) => (
        <div className="portal-panel" key={i}>
          <div className="t-row-between" style={{ gap: 8, flexWrap: "wrap" }}>
            <strong>{c.exam}{c.term ? ` · ${c.term}` : ""}</strong>
            <span className={`pill ${c.genuine ? "pill-green" : "pill-red"}`}>{c.genuine ? "Genuine" : "Not matching"}</span>
          </div>
          {c.genuine ? (
            <p style={{ margin: "8px 0 0" }}>Total {c.total}/{c.max} ({c.pct}%) · Position {c.rank} of {c.of} · {c.result}</p>
          ) : (
            <p className="error-text" style={{ margin: "8px 0 0" }}>{c.reason}</p>
          )}
        </div>
      ))}
      <p className="form-note">Only the total is shown here. Compare it with the card in your hand.</p>
    </div>
  );
}

export default function VerifyPage() {
  return (
    <Suspense fallback={<div className="loading-shell">Checking&hellip;</div>}>
      <VerifyInner />
    </Suspense>
  );
}
