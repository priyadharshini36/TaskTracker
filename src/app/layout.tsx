import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Task Tracker", template: "%s | Task Tracker" },
  description: "Assign, track and report on team tasks.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-surface focus:px-3 focus:py-2">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
