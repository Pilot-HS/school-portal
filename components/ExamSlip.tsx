import QrCode from "@/components/QrCode";
import SchoolLogo from "@/components/SchoolLogo";
import { fmtDate, fmtTimeRange } from "@/lib/examHelpers";
import { studentQrUrl, portalOrigin } from "@/lib/qr";
import { useSchool } from "@/components/SchoolProvider";

export type SlipPaper = { id: string; subject: string; exam_date: string | null; day: string; start_time: string | null; end_time: string | null; room: string };
export type Slip = {
  student: { id: string; full_name: string; roll_no: string; gr_number?: string | null; house?: string | null; class_label: string; qr_token: string | null; photo_url?: string };
  papers: SlipPaper[];
  seat: { room: string; seat_no: number } | null;
  blocked?: boolean;
  balance?: number;
};

// One exam slip (admit card): who, which papers on which day and time, seat and the student's QR code.
export default function ExamSlip({
  slip,
  examName,
  term,
  yearLabel,
  school,
}: {
  slip: Slip;
  examName: string;
  term?: string | null;
  yearLabel?: string;
  school?: string;
}) {
  const sc = useSchool();
  const schoolName = school || sc.name;
  const s = slip.student;
  const origin = typeof window !== "undefined" ? portalOrigin() : "";
  const showRoom = slip.papers.some((p) => p.room);

  return (
    <div className="exam-slip">
      <div className="es-head">
        <SchoolLogo size={64} hd className="es-logo" />
        <div className="es-school">{schoolName}</div>
        <div className="es-title">EXAM SLIP</div>
        <div className="es-sub">
          {examName}
          {term ? ` · ${term}` : ""}
          {yearLabel ? ` · ${yearLabel}` : ""}
        </div>
      </div>

      <div className="es-info">
        <div className="es-photo">
          {s.photo_url ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={s.photo_url} alt={s.full_name} /> : <span>Photo</span>}
        </div>
        <div className="es-fields">
          <div><span>Name</span><strong>{s.full_name}</strong></div>
          <div><span>Class</span><strong>{s.class_label || "—"}</strong></div>
          <div><span>Roll No.</span><strong>{s.roll_no}</strong></div>
          <div><span>GR No.</span><strong>{s.gr_number || "—"}</strong></div>
          {slip.seat && <div><span>Room / Seat</span><strong>{slip.seat.room} / {slip.seat.seat_no}</strong></div>}
        </div>
        <div className="es-qr">
          {s.qr_token && origin ? <QrCode value={studentQrUrl(origin, s.qr_token)} size={86} /> : <div className="es-noqr">No QR yet</div>}
          <div>Student QR</div>
        </div>
      </div>

      {slip.papers.length === 0 ? (
        <p className="es-empty">The paper schedule has not been set for this class yet.</p>
      ) : (
        <table className="es-table">
          <thead>
            <tr>
              <th>#</th>
              <th style={{ textAlign: "left" }}>Subject</th>
              <th>Date</th>
              <th>Day</th>
              <th>Time</th>
              {showRoom && <th>Room</th>}
            </tr>
          </thead>
          <tbody>
            {slip.papers.map((p, i) => (
              <tr key={p.id}>
                <td>{i + 1}</td>
                <td style={{ textAlign: "left" }}>{p.subject}</td>
                <td>{fmtDate(p.exam_date)}</td>
                <td>{p.day}</td>
                <td>{fmtTimeRange(p.start_time, p.end_time)}</td>
                {showRoom && <td>{p.room || "—"}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <ul className="es-rules">
        <li>Bring this slip to every paper. A student without it may not be allowed to sit.</li>
        <li>Reach the exam hall 15 minutes before the paper starts.</li>
        <li>Mobile phones and any copying material are not allowed in the hall.</li>
      </ul>

      <div className="es-sign">
        <div><span />Class Teacher</div>
        <div><span />Head Master</div>
      </div>
    </div>
  );
}
