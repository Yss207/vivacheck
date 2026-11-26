import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "VivaCheck — Be ready to defend your resume",
  description: "Resume-focused interview practice. Find the claims an interviewer may challenge, face adaptive follow-ups, and leave with a focused prep plan.",
};

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
