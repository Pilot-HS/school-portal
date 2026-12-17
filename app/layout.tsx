import "./globals.css";
import type { Metadata } from "next";
import { SchoolProvider } from "@/components/SchoolProvider";

// Kept fully static on purpose (the free Vercel plan allows only 12 server functions per deployment).
// The school name and logo set in Admin > School Name & Logo are loaded by the browser, see SchoolProvider.
export const metadata: Metadata = {
  title: "Government Boys High School, P.H. Pilot, Dadu",
  description: "Government Boys High School, P.H. Pilot, Dadu: the school website and the student, parent, teacher and admin portal.",
  icons: { icon: "/logo-192.png", apple: "/logo-192.png" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <SchoolProvider>{children}</SchoolProvider>
      </body>
    </html>
  );
}
