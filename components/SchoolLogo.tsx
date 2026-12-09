"use client";

import { useSchool } from "@/components/SchoolProvider";

// The school logo. The admin can replace it in School Settings; it changes everywhere at once.
// hd = the larger picture, for print.
export default function SchoolLogo({ size = 48, className, style, hd = false }: { size?: number; className?: string; style?: React.CSSProperties; hd?: boolean }) {
  const { logoUrl } = useSchool();
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={logoUrl || (hd ? "/logo.png" : "/logo-192.png")} alt="School logo" width={size} height={size} className={className} style={{ width: size, height: size, objectFit: "contain", ...style }} />;
}
