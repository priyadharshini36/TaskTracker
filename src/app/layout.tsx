import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Task Tracker", template: "%s | Task Tracker" },
  description: "Assign, track and report on team tasks.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
