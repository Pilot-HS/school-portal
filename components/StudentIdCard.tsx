"use client";

import { SCHOOL_ADDRESS, SCHOOL_PHONE, bloodLabel, classLabel, formatCardDate, themeForSection } from "@/lib/idCard";
import type { CardTheme } from "@/lib/idCard";

// The student ID card (front and back), used by the single card page and by bulk printing.
// All sizes inside the card use "cqw" (1% of the card width), so the card looks the same on screen and on paper.
export const ID_CARD_CSS = `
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

function cardVars(theme: CardTheme): React.CSSProperties {
  return {
    "--idc-primary": theme.primary,
    "--idc-gold": theme.gold,
    "--idc-ink": theme.ink,
    "--idc-pt": theme.photoTop,
    "--idc-ph": theme.photoHeight,
  } as React.CSSProperties;
}

function LogoBadge({ theme, logoSrc }: { theme: CardTheme; logoSrc: string }) {
  return (
    <div className="idc-logo" style={{ left: `${theme.logo.left}cqw`, top: `${theme.logo.top}cqw`, width: `${theme.logo.size}cqw`, height: `${theme.logo.size}cqw` }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logoSrc} alt="School logo" />
    </div>
  );
}

export function IdCardFront({ student, photoUrl, logoSrc }: { student: any; photoUrl: string; logoSrc: string }) {
  const section = student.classes?.section || "";
  const theme = themeForSection(section);
  const nameLength = String(student.full_name || "").length;
  const nameSize = nameLength > 30 ? 4.2 : nameLength > 24 ? 4.8 : nameLength > 18 ? 5.6 : 6.4;
  return (
    <div className="idc-card" style={cardVars(theme)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="idc-bg" src={theme.image} alt="" />
      <LogoBadge theme={theme} logoSrc={logoSrc} />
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
  );
}

export function IdCardBack({ student, qrSrc, logoSrc }: { student: any; qrSrc: string; logoSrc: string }) {
  const theme = themeForSection(student.classes?.section || "");
  return (
    <div className="idc-card" style={cardVars(theme)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="idc-bg" src={theme.image} alt="" />
      <LogoBadge theme={theme} logoSrc={logoSrc} />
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
  );
}
