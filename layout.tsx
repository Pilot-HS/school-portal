import "./globals.css";
import type { Metadata } from "next";
import { SchoolProvider } from "@/components/SchoolProvider";
import { getSchool } from "@/lib/school";

// The school name and logo are set by the admin; pages refresh within a minute (and straight away after saving).
export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const school = await getSchool();
  return {
    title: school.name,
    description: `${school.name}: the school website and the student, parent, teacher and admin portal.`,
    icons: { icon: school.logoUrl || "/logo-192.png", apple: school.logoUrl || "/logo-192.png" },
  };
}

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const school = await getSchool();
  return (
    <html lang="en">
      <body>
        <SchoolProvider value={school}>{children}</SchoolProvider>
      </body>
    </html>
  );
}
