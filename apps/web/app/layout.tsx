import type { Metadata } from "next";
import type { CSSProperties } from "react";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Workboard",
  description: "Workboard",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <Toaster
          position="top-right"
          theme="system"
          richColors
          closeButton
          duration={4000}
          toastOptions={{
            classNames: { toast: "font-sans" },
          }}
          style={
            {
              "--normal-bg": "var(--card)",
              "--normal-text": "var(--foreground)",
              "--normal-border": "var(--border)",
              "--success-bg": "var(--status-done-bg)",
              "--success-text": "var(--status-done)",
              "--success-border": "var(--status-done)",
              "--error-bg": "var(--status-cancelled-bg)",
              "--error-text": "var(--status-cancelled)",
              "--error-border": "var(--status-cancelled)",
              "--border-radius": "var(--radius)",
            } as CSSProperties
          }
        />
      </body>
    </html>
  );
}
