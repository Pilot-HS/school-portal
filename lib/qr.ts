// Student QR codes. The QR holds only a random code inside a web address.
// Nothing private (marks, fees, personal data) is ever written into the QR itself.

export function studentQrUrl(origin: string, token: string): string {
  return `${origin.replace(/\/$/, "")}/s/${token}`;
}

// Pulls the student code out of whatever was scanned (full address or just the code)
export function extractToken(text: string): string | null {
  const t = (text || "").trim();
  const m = /\/s\/([A-Za-z0-9]{16,64})/.exec(t);
  if (m) return m[1];
  if (/^[A-Za-z0-9]{16,64}$/.test(t)) return t;
  return null;
}
