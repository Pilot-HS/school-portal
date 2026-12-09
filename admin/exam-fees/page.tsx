"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Printer, Receipt } from "lucide-react";
import AdminLayout from "@/components/AdminLayout";
import { supabase } from "@/lib/supabaseClient";
import { fetchClasses } from "@/lib/classes";
import { teacherApi } from "@/lib/teacherApi";
import { useAdmin } from "@/lib/useAdmin";
import { fmtDate, waNumber } from "@/lib/examHelpers";
import PrintHeader from "@/components/PrintHeader";
import { useSchool } from "@/components/SchoolProvider";

const money = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;
const classText = (c: any) => c?.name || [c?.grade, c?.section].filter(Boolean).join("-");

export default function ExamFeesPage() {
  const school = useSchool();
  const { loading: authLoading, fullName } = useAdmin();
  const [exams, setExams] = useState<any[]>([]);
  const [classes, setClasses] = useState<any[]>([]);
  const [examId, setExamId] = useState("");
  const [classId, setClassId] = useState("");
  const [status, setStatus] = useState("all");
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [feeAmount, setFeeAmount] = useState("");
  const [feeDue, setFeeDue] = useState("");
  const [block, setBlock] = useState(false);

  const [openId, setOpenId] = useState("");
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("Cash");
  const [payNote, setPayNote] = useState("");
  const [discAmount, setDiscAmount] = useState("");
  const [discReason, setDiscReason] = useState("");
  const [phoneEdit, setPhoneEdit] = useState("");

  useEffect(() => {
    if (authLoading) return;
    supabase.from("exams").select("*").order("created_at", { ascending: false }).then(({ data: d }) => setExams(d || []));
    fetchClasses().then((r: any) => setClasses(r.data || []));
  }, [authLoading]);

  const load = useCallback(async () => {
    if (!examId) { setData(null); return; }
    setLoading(true);
    const { ok, data: d } = await teacherApi(`/api/admin/exam-fee/list?exam_id=${examId}${classId ? `&class_id=${classId}` : ""}`);
    setLoading(false);
    if (!ok) { setMsg({ type: "error", text: d.error || "Could not load." }); setData(null); return; }
    setData(d);
    setFeeAmount(d.exam.fee_amount ? String(d.exam.fee_amount) : "");
    setFeeDue(d.exam.fee_due_date || "");
    setBlock(!!d.exam.block_slip_unpaid);
  }, [examId, classId]);

  useEffect(() => { load(); }, [load]);

  async function saveSettings() {
    setMsg(null);
    const { ok, data: d } = await teacherApi("/api/admin/exam-fee/settings", { body: { exam_id: examId, fee_amount: feeAmount, fee_due_date: feeDue, block_slip_unpaid: block } });
    setMsg(ok ? { type: "success", text: "Fee settings saved." } : { type: "error", text: d.error || "Could not save." });
    if (ok) await load();
  }

  async function applyFee() {
    setMsg(null);
    const { ok, data: d } = await teacherApi("/api/admin/exam-fee/apply", { body: { exam_id: examId, class_id: classId || null } });
    setMsg(ok ? { type: "success", text: `Fee added for ${d.created} students${d.skipped ? ` (${d.skipped} already had it)` : ""}.` } : { type: "error", text: d.error || "Could not add the fee." });
    if (ok) await load();
  }

  async function receive(feeId: string) {
    setMsg(null);
    const { ok, data: d } = await teacherApi("/api/admin/exam-fee/payment", { body: { fee_id: feeId, amount: payAmount, method: payMethod, note: payNote } });
    if (!ok) { setMsg({ type: "error", text: d.error || "Could not save the payment." }); return; }
    setMsg({ type: "success", text: `Payment saved. Receipt ${d.receipt_no}.` });
    setOpenId(""); setPayAmount(""); setPayNote("");
    await load();
    window.open(`/receipt/${d.payment_id}`, "_blank");
  }

  async function discount(feeId: string) {
    setMsg(null);
    const { ok, data: d } = await teacherApi("/api/admin/exam-fee/discount", { body: { fee_id: feeId, discount: discAmount || 0, reason: discReason } });
    if (!ok) { setMsg({ type: "error", text: d.error || "Could not save." }); return; }
    setMsg({ type: "success", text: "Discount saved." });
    setOpenId(""); setDiscAmount(""); setDiscReason("");
    await load();
  }

  function reminderLink(r: any) {
    const text = `Assalam o Alaikum. Reminder from ${school.name}: ${r.name} (Class ${r.class_label}, Roll ${r.roll_no}) still has PKR ${Math.round(r.balance).toLocaleString()} left to pay for the ${data?.exam?.name || "exam"} fee. Please pay at the school office. JazakAllah.`;
    const num = waNumber(r.phone);
    return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
  }

  async function savePhone(r: any) {
    setMsg(null);
    const { ok, data: d } = await teacherApi("/api/admin/set-parent-phone", { body: { student_id: r.student_id, phone: phoneEdit } });
    setMsg(ok ? { type: "success", text: "Number saved." } : { type: "error", text: d.error || "Could not save the number." });
    if (ok) await load();
  }

  const rows: any[] = useMemo(() => (data?.rows || []).filter((r: any) => status === "all" || (status === "owing" ? r.balance > 0 : r.status === status)), [data, status]);

  if (authLoading) return <div className="loading-shell">Loading&hellip;</div>;
  const small = { padding: "4px 10px", fontSize: "0.78rem" } as const;
  const examName = exams.find((e) => String(e.id) === examId)?.name || "";

  return (
    <AdminLayout active="exam-fees" fullName={fullName}>
      <div className="no-print">
        <h1 style={{ fontSize: "1.4rem", marginBottom: 16 }}>Exam Fee Collection</h1>
        <div className="portal-panel" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
          <div className="form-field" style={{ margin: 0, minWidth: 220 }}>
            <label htmlFor="ef_exam">Exam</label>
            <select id="ef_exam" value={examId} onChange={(e) => { setExamId(e.target.value); setMsg(null); }}>
              <option value="">Select an exam&hellip;</option>
              {exams.map((e) => <option key={e.id} value={e.id}>{e.name}{e.term ? ` (${e.term})` : ""}</option>)}
            </select>
          </div>
          <div className="form-field" style={{ margin: 0, minWidth: 160 }}>
            <label htmlFor="ef_class">Class</label>
            <select id="ef_class" value={classId} onChange={(e) => setClassId(e.target.value)}>
              <option value="">All classes</option>
              {classes.map((c) => <option key={c.id} value={c.id}>{classText(c)}</option>)}
            </select>
          </div>
          <div className="form-field" style={{ margin: 0, minWidth: 150 }}>
            <label htmlFor="ef_status">Show</label>
            <select id="ef_status" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="all">Everyone</option>
              <option value="owing">Not fully paid</option>
              <option value="unpaid">Nothing paid</option>
              <option value="partial">Part paid</option>
              <option value="paid">Fully paid</option>
            </select>
          </div>
        </div>
        {msg && <p className={msg.type === "success" ? "success-text" : "error-text"} role="status">{msg.text}</p>}
        {loading && <div className="skeleton" style={{ height: 120 }} />}

        {data && (
          <>
            <div className="portal-panel" style={{ maxWidth: 640 }}>
              <h2>Fee Settings for {data.exam.name}</h2>
              <div className="form-grid">
                <div className="form-field">
                  <label htmlFor="ef_amt">Exam fee per student (PKR)</label>
                  <input id="ef_amt" type="number" min="0" value={feeAmount} onChange={(e) => setFeeAmount(e.target.value)} />
                </div>
                <div className="form-field">
                  <label htmlFor="ef_due">Due date</label>
                  <input id="ef_due" type="date" value={feeDue} onChange={(e) => setFeeDue(e.target.value)} />
                </div>
              </div>
              <label className="rc-chip" style={{ marginBottom: 12 }}>
                <input type="checkbox" checked={block} onChange={(e) => setBlock(e.target.checked)} /> No exam slip until the fee is fully paid
              </label>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button className="btn btn-primary" onClick={saveSettings}>Save settings</button>
                <button className="btn btn-outline" onClick={applyFee}>Add this fee to {classId ? "this class" : "all students"} ({data.summary.not_applied} without it)</button>
              </div>
            </div>

            <div className="t-stats">
              <div className="t-stat"><div><div className="t-stat-num">{money(data.summary.expected)}</div><div className="t-stat-label">Expected</div></div></div>
              <div className="t-stat"><div><div className="t-stat-num">{money(data.summary.collected)}</div><div className="t-stat-label">Collected</div></div></div>
              <div className="t-stat"><div><div className="t-stat-num">{money(data.summary.outstanding)}</div><div className="t-stat-label">Outstanding</div></div></div>
              <div className="t-stat"><div><div className="t-stat-num">{(data.rows as any[]).filter((r) => r.balance > 0).length}</div><div className="t-stat-label">Defaulters</div></div></div>
            </div>
            <button className="btn btn-outline" style={{ marginBottom: 14 }} onClick={() => window.print()}><Printer size={15} /> Print this list</button>
          </>
        )}
      </div>

      {data && (
        <div className="portal-panel">
          <PrintHeader title={`${examName} fee list`} />
          {rows.length === 0 ? <p>No students match.</p> : (
            <div style={{ overflowX: "auto" }}>
              <table className="data-table">
                <thead><tr><th>Class</th><th>Roll</th><th>Student</th><th>Payable</th><th>Paid</th><th>Balance</th><th>Status</th><th className="no-print"></th></tr></thead>
                <tbody>
                  {rows.map((r) => (
                    <Fragment key={r.fee_id}>
                      <tr>
                        <td>{r.class_label}</td>
                        <td>{r.roll_no}</td>
                        <td>{r.name}{r.discount > 0 && <div style={{ fontSize: "0.72rem", color: "var(--muted)" }}>Discount {money(r.discount)}: {r.discount_reason}</div>}</td>
                        <td>{money(r.payable)}</td>
                        <td>{money(r.paid)}</td>
                        <td><strong>{money(r.balance)}</strong></td>
                        <td>{r.status === "paid" ? <span className="pill pill-green">Paid</span> : r.status === "partial" ? <span className="pill pill-amber">Part paid</span> : <span className="pill pill-red">Unpaid</span>}</td>
                        <td className="no-print" style={{ whiteSpace: "nowrap" }}>
                          <button className="btn btn-outline" style={small} onClick={() => { setOpenId(openId === r.fee_id ? "" : r.fee_id); setPayAmount(String(r.balance || "")); setDiscAmount(String(r.discount || "")); setDiscReason(r.discount_reason || ""); setPhoneEdit(r.phone || ""); }}>Manage</button>{" "}
                          {r.balance > 0 && <a className="btn btn-outline" style={small} href={reminderLink(r)} target="_blank" rel="noopener noreferrer" title={r.phone ? "Send a reminder on WhatsApp" : "No number saved: WhatsApp will ask you to choose a contact"}>WhatsApp</a>}
                        </td>
                      </tr>
                      {openId === r.fee_id && (
                        <tr className="no-print">
                          <td colSpan={8} style={{ background: "#f6f8f4" }}>
                            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: 16, padding: "6px 0" }}>
                              <div>
                                <strong>Receive payment</strong>
                                {r.balance > 0 ? (
                                  <>
                                    <div className="form-field"><label>Amount (balance {money(r.balance)})</label><input type="number" min="1" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} /></div>
                                    <div className="form-field"><label>Method</label><select value={payMethod} onChange={(e) => setPayMethod(e.target.value)}><option>Cash</option><option>Bank</option><option>JazzCash</option><option>Easypaisa</option><option>Other</option></select></div>
                                    <div className="form-field"><label>Note (optional)</label><input value={payNote} onChange={(e) => setPayNote(e.target.value)} /></div>
                                    <button className="btn btn-primary" onClick={() => receive(r.fee_id)}><Receipt size={14} /> Save and print receipt</button>
                                  </>
                                ) : <p style={{ margin: "6px 0" }}>Fully paid.</p>}
                                {r.payments.length > 0 && (
                                  <div style={{ marginTop: 10, fontSize: "0.82rem" }}>
                                    {r.payments.map((p: any) => (
                                      <div key={p.id}>{fmtDate(p.paid_on)} · {money(Number(p.amount))} · <Link href={`/receipt/${p.id}`} target="_blank" style={{ color: "var(--accent-2)" }}>{p.receipt_no}</Link></div>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <div>
                                <strong>Discount or waiver</strong>
                                <div className="form-field"><label>Discount amount (fee is {money(r.amount)})</label><input type="number" min="0" max={r.amount} value={discAmount} onChange={(e) => setDiscAmount(e.target.value)} /></div>
                                <div className="form-field"><label>Reason</label><input value={discReason} onChange={(e) => setDiscReason(e.target.value)} placeholder="Sibling, orphan, staff child…" /></div>
                                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                  <button className="btn btn-outline" onClick={() => discount(r.fee_id)}>Save discount</button>
                                  <button className="btn btn-outline" onClick={() => setDiscAmount(String(r.amount))}>Waive fully</button>
                                </div>
                              </div>
                            </div>
                            <div style={{ marginTop: 8, maxWidth: 360 }}>
                              <strong>Parent&apos;s WhatsApp number</strong>
                              <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                                <input value={phoneEdit} onChange={(e) => setPhoneEdit(e.target.value)} placeholder="0300 1234567" inputMode="tel" />
                                <button className="btn btn-outline" onClick={() => savePhone(r)}>Save</button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </AdminLayout>
  );
}
