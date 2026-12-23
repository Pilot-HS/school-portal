// One printable report card. It only displays what it is given.
import { portalOrigin } from "@/lib/qr";
import QrCode from "@/components/QrCode";
import SchoolLogo from "@/components/SchoolLogo";
import { RESULT_STATUS_SHORT } from "@/lib/examHelpers";
import { useSchool } from "@/components/SchoolProvider";

export type RcStudent = {
  id: string;
  full_name: string;
  roll_no: string;
  gr_number?: string | null;
  house?: string | null;
  class_name: string;
  qr_token?: string | null;
  results: {
    exam_id?: string;
    exam_name: string;
    term?: string | null;
    subject: string;
    marks_obtained: number;
    total_marks: number;
    result_status?: string | null;
    exam_status?: string | null;
  }[];
  // class position and pass/fail per exam id, and the signatures used for the verification QR
  standings?: Record<string, { rank: number; of: number; total: number; max: number; pct: number; result: "PASS" | "FAIL"; failed: string[] }>;
  sigs?: Record<string, string>;
  attendance: { present: number; late?: number; absent: number; leave: number };
};
export type RcBand = { grade_label: string; min_percentage: number; max_percentage: number; remarks?: string | null };

export const examKey = (r: { exam_name: string; term?: string | null }) => `${r.exam_name || "Exam"}${r.term ? ` · ${r.term}` : ""}`;

export function examKeysOf(student: RcStudent): string[] {
  return Array.from(new Set(student.results.map(examKey))).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

function gradeFor(pct: number, bands: RcBand[]): string {
  if (!bands.length) return "";
  const exact = bands.find((b) => pct >= Number(b.min_percentage) && pct <= Number(b.max_percentage));
  if (exact) return exact.grade_label;
  const below = bands.filter((b) => Number(b.min_percentage) <= pct).sort((a, b) => Number(b.min_percentage) - Number(a.min_percentage))[0];
  return below ? below.grade_label : bands[bands.length - 1].grade_label;
}

export function autoRemark(overallPct: number | null, attendancePct: number | null): string {
  if (overallPct === null) return "";
  let r =
    overallPct >= 90 ? "Outstanding performance. Keep up the excellent work!"
    : overallPct >= 80 ? "Very good performance. Keep it up."
    : overallPct >= 70 ? "Good work. A little more effort will bring even better results."
    : overallPct >= 60 ? "Satisfactory. Needs to work harder and revise regularly."
    : overallPct >= 40 ? "Below average. Needs regular practice and more attention to studies."
    : "Poor performance. Needs urgent improvement and parental support.";
  if (attendancePct !== null && attendancePct < 75) r += " Attendance needs to improve.";
  return r;
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

export default function ReportCard({
  student,
  bands,
  yearLabel,
  remark,
  includeExams,
  school,
}: {
  student: RcStudent;
  bands: RcBand[];
  yearLabel?: string;
  remark?: string;
  includeExams?: string[];
  school?: string;
}) {
  const sc = useSchool();
  const schoolName = school || sc.name;
  const allKeys = examKeysOf(student);
  const exams = includeExams ? allKeys.filter((k) => includeExams.includes(k)) : allKeys;
  const rows = student.results.filter((r) => exams.includes(examKey(r)));
  const subjects = Array.from(new Set(rows.map((r) => r.subject))).sort((a, b) => a.localeCompare(b));

  const cell = (subject: string, ek: string) => rows.find((r) => r.subject === subject && examKey(r) === ek);
  // Medical-leave and withdrawn papers are left out of the totals; an absent paper counts as 0 marks
  const counts = (r: { result_status?: string | null }) => !r.result_status || r.result_status === "present" || r.result_status === "absent";
  const got = (r: { marks_obtained: number; result_status?: string | null }) => (r.result_status === "absent" ? 0 : Number(r.marks_obtained || 0));
  const sum = (rs: typeof rows) => {
    const used = rs.filter(counts);
    return { got: used.reduce((a, r) => a + got(r), 0), max: used.reduce((a, r) => a + Number(r.total_marks || 0), 0) };
  };
  const examTotals = exams.map((ek) => {
    const t = sum(rows.filter((r) => examKey(r) === ek));
    return { ...t, pct: t.max > 0 ? (t.got / t.max) * 100 : null };
  });
  const subjectTotals = subjects.map((sb) => {
    const t = sum(rows.filter((r) => r.subject === sb));
    return { ...t, pct: t.max > 0 ? (t.got / t.max) * 100 : null };
  });
  const grand = sum(rows);
  const grandGot = grand.got;
  const grandMax = grand.max;
  const overall = grandMax > 0 ? (grandGot / grandMax) * 100 : null;

  // class position of each shown exam
  const examIdOf = (ek: string) => rows.find((r) => examKey(r) === ek && r.exam_id)?.exam_id || null;
  const positions = exams
    .map((ek) => {
      const id = examIdOf(ek);
      const st = id && student.standings ? student.standings[id] : null;
      return st ? { ek, ...st } : null;
    })
    .filter(Boolean) as { ek: string; rank: number; of: number; total: number; max: number; pct: number; result: "PASS" | "FAIL"; failed: string[] }[];
  const unpublished = rows.some((r) => r.exam_status && r.exam_status !== "published");

  // verification QR: lets anyone check on the school website that these marks are genuine
  const verifyPairs = exams
    .map((ek) => {
      const id = examIdOf(ek);
      const sig = id && student.sigs ? student.sigs[id] : null;
      return id && sig ? `${String(id).slice(0, 8)}.${sig}` : null;
    })
    .filter(Boolean) as string[];
  const origin = typeof window !== "undefined" ? portalOrigin() : "";
  const verifyUrl = student.qr_token && verifyPairs.length > 0 && !unpublished && origin ? `${origin}/v/${student.qr_token}?e=${verifyPairs.join(",")}` : "";

  const att = student.attendance;
  const attended = att.present + (att.late || 0);
  const attTotal = attended + att.absent + att.leave;
  const attPct = attTotal > 0 ? Math.round((attended / attTotal) * 100) : null;
  const finalRemark = (remark && remark.trim()) || autoRemark(overall, attPct);

  return (
    <div className={`report-card ${exams.length > 5 ? "rc-dense" : ""}`}>
      <div className="rc-head">
        <SchoolLogo size={72} hd className="rc-logo" />
        <div className="rc-school">{schoolName}</div>
        <div className="rc-title">STUDENT REPORT CARD</div>
        {yearLabel && <div className="rc-year">Academic Year {yearLabel}</div>}
        {unpublished && <div className="rc-year" style={{ color: "#a13636", fontWeight: 700 }}>DRAFT: results not published yet</div>}
      </div>

      <div className="rc-info">
        <div><span>Name</span><strong>{student.full_name}</strong></div>
        <div><span>Class</span><strong>{student.class_name || "—"}</strong></div>
        <div><span>Roll No.</span><strong>{student.roll_no}</strong></div>
        <div><span>GR No.</span><strong>{student.gr_number || "—"}</strong></div>
        {student.house && <div><span>House</span><strong>{student.house}</strong></div>}
      </div>

      {exams.length === 0 ? (
        <p className="rc-empty">No exam results have been recorded yet.</p>
      ) : (
        <table className="rc-table">
          <thead>
            <tr>
              <th style={{ textAlign: "left" }}>Subject</th>
              {exams.map((ek) => <th key={ek}>{ek}</th>)}
              <th>Total</th>
              <th>%</th>
              {bands.length > 0 && <th>Grade</th>}
            </tr>
          </thead>
          <tbody>
            {subjects.map((s, i) => {
              const st = subjectTotals[i];
              return (
                <tr key={s}>
                  <td style={{ textAlign: "left" }}>{s}</td>
                  {exams.map((ek) => {
                    const c = cell(s, ek);
                    const flagged = c && c.result_status && c.result_status !== "present";
                    return <td key={ek}>{c ? (flagged ? <strong>{RESULT_STATUS_SHORT[c.result_status as string] || c.result_status}</strong> : `${fmt(Number(c.marks_obtained))}/${fmt(Number(c.total_marks))}`) : "—"}</td>;
                  })}
                  <td>{fmt(st.got)}/{fmt(st.max)}</td>
                  <td>{st.pct === null ? "—" : `${Math.round(st.pct)}%`}</td>
                  {bands.length > 0 && <td><strong>{st.pct === null ? "—" : gradeFor(st.pct, bands)}</strong></td>}
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <td style={{ textAlign: "left" }}><strong>Total</strong></td>
              {examTotals.map((t, i) => (
                <td key={i}><strong>{fmt(t.got)}/{fmt(t.max)}</strong><div>{t.pct === null ? "" : `${Math.round(t.pct)}%`}</div></td>
              ))}
              <td><strong>{fmt(grandGot)}/{fmt(grandMax)}</strong></td>
              <td><strong>{overall === null ? "—" : `${Math.round(overall)}%`}</strong></td>
              {bands.length > 0 && <td><strong>{overall === null ? "—" : gradeFor(overall, bands)}</strong></td>}
            </tr>
          </tfoot>
        </table>
      )}

      {positions.length > 0 && (
        <table className="rc-table rc-pos">
          <thead>
            <tr><th style={{ textAlign: "left" }}>Exam</th><th>Marks</th><th>%</th><th>Position in class</th><th>Result</th></tr>
          </thead>
          <tbody>
            {positions.map((p) => (
              <tr key={p.ek}>
                <td style={{ textAlign: "left" }}>{p.ek}</td>
                <td>{fmt(p.total)}/{fmt(p.max)}</td>
                <td>{Math.round(p.pct)}%</td>
                <td><strong>{p.rank}</strong> of {p.of}</td>
                <td><strong>{p.result}</strong>{p.result === "FAIL" && p.failed.length > 0 ? <div style={{ fontSize: "0.85em" }}>{p.failed.join(", ")}</div> : null}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <div className="rc-att">
        <strong>Attendance:</strong> {attTotal === 0 ? "No attendance recorded." : `${attended} present${att.late ? ` (${att.late} late)` : ""}, ${att.absent} absent, ${att.leave} on leave out of ${attTotal} days (${attPct}%)`}
      </div>

      <div className="rc-remark">
        <strong>Remarks:</strong> {finalRemark || "—"}
      </div>

      {verifyUrl && (
        <div className="rc-verify">
          <QrCode value={verifyUrl} size={78} />
          <div>
            <strong>Scan to verify this report card</strong>
            <div>Opens the school&apos;s record and confirms that the marks printed here are genuine.</div>
          </div>
        </div>
      )}

      <div className="rc-sign">
        <div><span />Class Teacher</div>
        <div><span />Head Master</div>
        <div><span />Parent / Guardian</div>
      </div>
    </div>
  );
}
