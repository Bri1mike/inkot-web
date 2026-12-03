import "server-only";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok?: boolean; error?: string; message?: string } | null;

/** Use at the top of every admin page and server action. */
export async function requireStaff(opts: { admin?: boolean } = {}) {
  const sb = await createClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect("/login?next=/admin");
  const { data: profile } = await sb.from("profiles").select("id, full_name, email, role").eq("id", data.user.id).maybeSingle();
  const role = profile?.role as string | undefined;
  if (role !== "staff" && role !== "admin") redirect("/account");
  if (opts.admin && role !== "admin") redirect("/admin");
  return { sb, user: data.user, profile: profile!, isAdmin: role === "admin" };
}

/** Turns Postgres exception text into something readable for staff. */
export function dbError(message: string | undefined): string {
  if (!message) return "Something went wrong";
  if (message.includes("duplicate key") && message.includes("sku")) return "That SKU already exists.";
  if (message.includes("duplicate key") && message.includes("slug")) return "Another product already uses that web address (slug).";
  if (message.includes("duplicate key") && message.includes("barcode")) return "That barcode is already used.";
  if (message.includes("violates foreign key") ) return "This record is in use elsewhere and can't be removed. Archive it instead.";
  return message.replace(/^.*?ERROR:\s*/, "");
}
