"use client";

import { createContext, useContext } from "react";
import type { SchoolInfo } from "@/lib/school";

const DEFAULTS: SchoolInfo = {
  name: "Government Boys High School, P.H. Pilot, Dadu",
  shortName: "GBHS Pilot Dadu",
  tagline: "Learning Today, Leading Tomorrow",
  logoUrl: "",
  customName: false,
};

const Ctx = createContext<SchoolInfo>(DEFAULTS);

export function SchoolProvider({ value, children }: { value: SchoolInfo; children: React.ReactNode }) {
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// The school's current name, short name, tagline and logo address (set by the admin in School Settings).
export const useSchool = () => useContext(Ctx);
