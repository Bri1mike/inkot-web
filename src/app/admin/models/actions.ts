"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/server";

const STATUSES = ["new", "contacted", "shortlisted", "booked", "declined"] as const;
export type ModelStatus = (typeof STATUSES)[number];

export async function updateModelApplication(id: string, f: { status: ModelStatus; notes: string }): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "design" });
  if (!STATUSES.includes(f.status)) return { error: "Unknown status." };
  const { error } = await sb.from("model_applications").update({ status: f.status, notes: f.notes.trim().slice(0, 2000) || null, updated_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: "Couldn't save." };
  revalidatePath("/admin/models");
  return {};
}

/** Deletes the application and its photos (e.g. when the applicant asks). */
export async function deleteModelApplication(id: string): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "design" });
  const { data: a } = await sb.from("model_applications").select("photos").eq("id", id).maybeSingle();
  if (!a) return { error: "Already deleted." };
  if (a.photos?.length) await createAdminClient().storage.from("model-applications").remove(a.photos);
  const { error } = await sb.from("model_applications").delete().eq("id", id);
  if (error) return { error: "Couldn't delete." };
  revalidatePath("/admin/models");
  return {};
}
