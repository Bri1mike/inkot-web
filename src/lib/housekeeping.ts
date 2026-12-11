import "server-only";
import { createAdminClient } from "@/lib/supabase/server";

/**
 * Privacy clean-up, run by the scheduler:
 *  - model applications not taken forward (new, contacted, declined) are deleted with their photos after 12 months
 *  - used or expired student verification codes are removed after 7 days
 * Runs at most once an hour.
 */
let lastRun = 0;
export async function runHousekeeping() {
  if (Date.now() - lastRun < 3600_000) return { skipped: true };
  lastRun = Date.now();
  const sb = createAdminClient();
  const yearAgo = new Date(Date.now() - 365 * 86400_000).toISOString();
  const { data: old } = await sb.from("model_applications").select("id, photos")
    .in("status", ["new", "contacted", "declined"]).lt("updated_at", yearAgo).limit(100);
  let models = 0;
  for (const a of old ?? []) {
    if (a.photos?.length) await sb.storage.from("model-applications").remove(a.photos);
    const { error } = await sb.from("model_applications").delete().eq("id", a.id);
    if (!error) models++;
  }
  await sb.from("import_captures").delete().lt("created_at", new Date(Date.now() - 2 * 86400_000).toISOString());
  await sb.from("student_verifications").delete().lt("created_at", new Date(Date.now() - 7 * 86400_000).toISOString());
  return { models };
}
