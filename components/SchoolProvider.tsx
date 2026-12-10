"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { SchoolInfo } from "@/lib/school";

const DEFAULTS: SchoolInfo = {
  name: "Government Boys High School, P.H. Pilot, Dadu",
  shortName: "GBHS Pilot Dadu",
  tagline: "Learning Today, Leading Tomorrow",
  logoUrl: "",
  customName: false,
};

const CACHE_KEY = "school_info_v1";

type Value = { school: SchoolInfo; reload: () => Promise<void> };
const Ctx = createContext<Value>({ school: DEFAULTS, reload: async () => {} });

// Puts the school's own logo in the browser tab
function applyIcon(url: string) {
  if (!url || typeof document === "undefined") return;
  document.querySelectorAll<HTMLLinkElement>('link[rel~="icon"], link[rel="apple-touch-icon"]').forEach((l) => (l.href = url));
}

// Gives every page the school's current name, short name, tagline and logo (set in Admin > School Name & Logo).
// The last known values are shown straight away, then refreshed from the server.
export function SchoolProvider({ children }: { children: React.ReactNode }) {
  const [school, setSchool] = useState<SchoolInfo>(DEFAULTS);

  const reload = useCallback(async () => {
    try {
      const res = await fetch("/api/school", { cache: "no-store" });
      if (!res.ok) return;
      const d = (await res.json()) as SchoolInfo;
      setSchool(d);
      applyIcon(d.logoUrl);
      try {
        localStorage.setItem(CACHE_KEY, JSON.stringify(d));
      } catch {
        /* storage may be blocked */
      }
    } catch {
      /* offline: keep what is shown */
    }
  }, []);

  useEffect(() => {
    try {
      const cached = localStorage.getItem(CACHE_KEY);
      if (cached) {
        const d = JSON.parse(cached) as SchoolInfo;
        setSchool(d);
        applyIcon(d.logoUrl);
      }
    } catch {
      /* ignore */
    }
    void reload();
  }, [reload]);

  return <Ctx.Provider value={{ school, reload }}>{children}</Ctx.Provider>;
}

// The school's current name, short name, tagline and logo address.
export const useSchool = () => useContext(Ctx).school;
// Call after the admin changes the name or logo so the page updates at once.
export const useSchoolReload = () => useContext(Ctx).reload;
