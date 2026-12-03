import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ALL_PERMISSIONS, type Permission } from "@/lib/permissions";

export type ActionResult = { ok?: boolean; error?: string; message?: string } | null;

export interface StaffProfile {
  id: string;
  full_name: string | null;
  email: string | null;
  role: "staff" | "admin";
  permissions: Permission[];
  is_active: boolean;
}

/**
 * Use at the top of every admin page and server action.
 * Pass `perm` to require a specific permission (admins always pass).
 * The database enforces the same rules again, so this is defence in depth.
 */
export async function requireStaff(opts: { admin?: boolean; perm?: Permission } = {}) {
  const sb = await createClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect("/login?next=/admin");
  const { data: profile } = await sb
    .from("profiles")
    .select("id, full_name, email, role, permissions, is_active")
    .eq("id", data.user.id)
    .maybeSingle();
  const role = profile?.role as string | undefined;
  if ((role !== "staff" && role !== "admin") || !profile?.is_active) redirect("/account");
  const isAdmin = role === "admin";
  const perms: Permission[] = isAdmin ? [...ALL_PERMISSIONS] : ((profile.permissions ?? []) as Permission[]);
  if (opts.admin && !isAdmin) redirect("/admin?denied=1");
  if (opts.perm && !perms.includes(opts.perm)) redirect(`/admin?denied=${opts.perm}`);
  const can = (p: Permission) => perms.includes(p);
  return { sb, user: data.user, profile: profile as StaffProfile, isAdmin, perms, can };
}

/** Turns Postgres exception text into something readable for staff. */
export function dbError(message: string | undefined): string {
  if (!message) return "Something went wrong";
  if (message.includes("duplicate key") && message.includes("sku")) return "That SKU already exists.";
  if (message.includes("duplicate key") && message.includes("slug")) return "Another product already uses that web address (slug).";
  if (message.includes("duplicate key") && message.includes("barcode")) return "That barcode is already used.";
  if (message.includes("violates foreign key")) return "This record is in use elsewhere and can't be removed. Archive it instead.";
  if (message.includes("row-level security")) return "You don't have permission to do that. Ask an admin to update your access.";
  return message.replace(/^.*?ERROR:\s*/, "").replace(/^FORBIDDEN:\s*/, "");
}
