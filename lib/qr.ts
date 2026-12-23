// Student QR codes. The QR holds only a random code inside a web address.
// Nothing private (marks, fees, personal data) is ever written into the QR itself.

// The address that is printed inside QR codes and on login slips. It must always be the real public
// address of the portal, never the address of the page the admin happens to be on: Vercel preview and
// branch addresses (the ones with "-git-" in them) ask for a Vercel login and do not work for students.
// If the school gets its own domain later, set NEXT_PUBLIC_PORTAL_URL in Vercel (or change this address).
export const PORTAL_PUBLIC_URL = (process.env.NEXT_PUBLIC_PORTAL_URL || "https://school-portal-topaz.vercel.app").replace(/\/+$/, "");

export function portalOrigin(): string {
  return PORTAL_PUBLIC_URL;
}

// The first argument is kept so older calls still work, but the public address is always used.
export function studentQrUrl(_origin: string, token: string): string {
  return `${PORTAL_PUBLIC_URL}/s/${token}`;
}

// Pulls the student code out of whatever was scanned (full address or just the code)
export function extractToken(text: string): string | null {
  const t = (text || "").trim();
  const m = /\/s\/([A-Za-z0-9]{16,64})/.exec(t);
  if (m) return m[1];
  if (/^[A-Za-z0-9]{16,64}$/.test(t)) return t;
  return null;
}
