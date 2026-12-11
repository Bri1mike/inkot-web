import type { Metadata } from "next";
import { requireStaff } from "@/lib/admin";
import { CaptureRunner } from "./runner";

export const metadata: Metadata = { title: "Importing product" };
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export default async function CapturePage({ params }: { params: Promise<{ id: string }> }) {
  await requireStaff({ perm: "catalog" });
  const { id } = await params;
  return <CaptureRunner id={id} />;
}
