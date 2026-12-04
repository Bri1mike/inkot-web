import type { Metadata, Viewport } from "next";
import { requireStaff } from "@/lib/admin";

export const metadata: Metadata = {
  title: "Scanner",
  robots: { index: false, follow: false },
  manifest: "/scan-manifest.webmanifest",
  icons: { apple: "/scan-icon.png" },
  appleWebApp: { capable: true, title: "KOTARE Scanner", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = { themeColor: "#0b0b0b", width: "device-width", initialScale: 1, maximumScale: 1 };

export default async function ScanLayout({ children }: { children: React.ReactNode }) {
  await requireStaff();
  return <div className="admin-shell min-h-dvh bg-paper pb-10">{children}</div>;
}
