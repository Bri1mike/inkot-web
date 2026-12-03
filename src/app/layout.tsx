import type { Metadata, Viewport } from "next";
import "./globals.css";
import { env } from "@/lib/env";

export const metadata: Metadata = {
  metadataBase: new URL(env.siteUrl),
  title: { default: "INKOT — Style Within Reach", template: "%s · INKOT" },
  description:
    "Affordable, contemporary fashion in Ghana. See every piece on video before you buy, pay with Mobile Money or card, and get it delivered nationwide.",
  openGraph: { type: "website", siteName: "INKOT", locale: "en_GH" },
};

export const viewport: Viewport = { themeColor: "#0B0B0B", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GH">
      <body>{children}</body>
    </html>
  );
}
