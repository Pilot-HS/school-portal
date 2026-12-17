"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useParams } from "@/lib/routeParams";
import { Printer } from "lucide-react";
import { teacherApi } from "@/lib/teacherApi";
import { supabase } from "@/lib/supabaseClient";
import { fmtDate } from "@/lib/examHelpers";
import SchoolLogo from "@/components/SchoolLogo";
import { useSchool } from "@/components/SchoolProvider";

const money = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;

// A printable fee receipt. Open to the admin, or to the student/parent it belongs to.
export default function ReceiptPage() {
  const school = useSchool();
  const params = useParams();
  const router = useRouter();
  const id = String(params?.id || "");
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase.auth.getSession();
      if (!s.session) { router.replace("/login"); return; }
      const { ok, data: d } = await teacherApi(`/api/fee-receipt?id=${id}`);
      if (ok) setData(d); else setError(d.error || "Could not open this receipt.");
    })();
  }, [id, router]);

  if (error) return <div className="scan-wrap"><p className="error-text">{error}</p></div>;
  if (!data) return <div className="loading-shell">Loading&hellip;</div>;

  const p = data.payment;
  return (
    <div style={{ padding: "18px 12px" }}>
      <div className="no-print" style={{ textAlign: "center", marginBottom: 14 }}>
        <button className="btn btn-primary" onClick={() => window.print()}><Printer size={15} /> Print receipt</button>
      </div>
      <div className="receipt">
        <div style={{ textAlign: "center", marginBottom: 6 }}><SchoolLogo size={72} hd /></div>
        <h1>{school.name}</h1>
        <div className="receipt-title">FEE RECEIPT</div>
        <div className="receipt-row"><span>Receipt No.</span><strong>{p.receipt_no}</strong></div>
        <div className="receipt-row"><span>Date</span><strong>{fmtDate(p.paid_on)}</strong></div>
        <div className="receipt-row"><span>Student</span><strong>{data.student.full_name}</strong></div>
        <div className="receipt-row"><span>Class / Roll No.</span><strong>{data.student.class_name} / {data.student.roll_no}</strong></div>
        {data.student.gr_number && <div className="receipt-row"><span>GR No.</span><strong>{data.student.gr_number}</strong></div>}
        {data.fee && <div className="receipt-row"><span>Fee</span><strong>{data.fee.charge_name}</strong></div>}
        {data.fee && <div className="receipt-row"><span>Fee amount</span><span>{money(data.fee.amount)}</span></div>}
        {data.fee && data.fee.discount > 0 && <div className="receipt-row"><span>Discount{data.fee.discount_reason ? ` (${data.fee.discount_reason})` : ""}</span><span>- {money(data.fee.discount)}</span></div>}
        <div className="receipt-row"><span>Paid by</span><span>{p.method || "Cash"}</span></div>
        <div className="receipt-total"><span>Amount received</span><span>{money(Number(p.amount))}</span></div>
        <div className="receipt-row" style={{ marginTop: 8 }}><span>Total paid so far</span><span>{money(data.paid_total)}</span></div>
        <div className="receipt-row"><span>Balance remaining</span><strong>{money(data.balance)}</strong></div>
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "16mm", fontSize: "0.85em" }}>
          <div style={{ textAlign: "center", width: 170 }}><div style={{ borderTop: "1px solid #000", marginBottom: 3 }} />Received by / Stamp</div>
        </div>
      </div>
    </div>
  );
}
