import type { Metadata, Viewport } from "next";
import { Lexend } from "next/font/google";
import ApplySettings from "@/components/ApplySettings";
import "./globals.css";

// Only used when the "Dyslexia-friendly font" setting is on.
const lexend = Lexend({ subsets: ["latin"], variable: "--font-lexend" });

export const metadata: Metadata = {
  title: "Cubicle",
  description: "Photograph a letter and get a plain-language summary.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover", // so env(safe-area-inset-*) works for the pinned "Change ready" bar
  themeColor: "#ffffff",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-GB" className={lexend.variable}>
      <body>
        <ApplySettings />
        {children}
      </body>
    </html>
  );
}
