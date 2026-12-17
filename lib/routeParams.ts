// The addresses below carry an id or code in the middle (for example /s/<code> or /admin/students/<id>/edit).
// To keep the site on the free Vercel plan these pages are plain static pages, and next.config.mjs sends each
// address to its page. The page then reads the id from the address bar with this function.
const PATTERNS: [RegExp, string][] = [
  [/^\/admin\/exams-schedule\/([^/]+)\/(?:datesheet|duties|seating|slips)\/?$/, "id"],
  [/^\/admin\/exams-schedule\/([^/]+)\/?$/, "id"],
  [/^\/admin\/students\/([^/]+)\/(?:edit|id-card)\/?$/, "id"],
  [/^\/admin\/teachers\/([^/]+)\/edit\/?$/, "id"],
  [/^\/admin\/admissions\/([^/]+)\/convert\/?$/, "id"],
  [/^\/admin\/admissions\/([^/]+)\/?$/, "id"],
  [/^\/receipt\/([^/]+)\/?$/, "id"],
  [/^\/s\/([^/]+)\/?$/, "token"],
  [/^\/v\/([^/]+)\/?$/, "token"],
  [/^\/teacher\/mcq\/papers\/([^/]+)\/?$/, "id"],
  [/^\/teacher\/tests\/([^/]+)\/?$/, "id"],
];

// Same shape as next/navigation's useParams(): { id } or { token }. Empty while the page is being prepared on the server.
export function useParams(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const path = window.location.pathname;
  for (const [re, name] of PATTERNS) {
    const m = re.exec(path);
    if (m) return { [name]: decodeURIComponent(m[1]) };
  }
  return {};
}
