"use client";

import SchoolLogo from "@/components/SchoolLogo";
import { useSchool } from "@/components/SchoolProvider";

// A letterhead that shows only on paper: logo, school name and the title of the printed list.
export default function PrintHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  const school = useSchool();
  return (
    <div className="print-header">
      <SchoolLogo size={64} hd />
      <div>
        <div className="print-header-school">{school.name}</div>
        <div className="print-header-title">{title}</div>
        {subtitle ? <div className="print-header-sub">{subtitle}</div> : null}
      </div>
    </div>
  );
}
