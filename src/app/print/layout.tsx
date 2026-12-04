import type { Metadata } from "next";
import { requireStaff } from "@/lib/admin";

export const metadata: Metadata = { title: "Print", robots: { index: false, follow: false } };

export default async function PrintLayout({ children }: { children: React.ReactNode }) {
  await requireStaff();
  return <div className="admin-shell min-h-screen bg-paper print:bg-white">{children}</div>;
}
