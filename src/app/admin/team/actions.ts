"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dbError, requireStaff, type ActionResult } from "@/lib/admin";
import { createAdminClient, createPublicClient } from "@/lib/supabase/server";
import { ALL_PERMISSIONS, type Permission } from "@/lib/permissions";
import { env } from "@/lib/env";

const welcomeUrl = () => `${env.siteUrl}/auth/callback?next=/admin/welcome`;

function readPermissions(fd: FormData): Permission[] {
  return fd.getAll("permissions").map(String).filter((p): p is Permission => (ALL_PERMISSIONS as readonly string[]).includes(p));
}

/** Invite a new operator by email (or give an existing customer account operator access). */
export async function inviteOperator(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb, isAdmin, user } = await requireStaff({ perm: "team" });
  const parsed = z.object({ email: z.string().trim().toLowerCase().email(), full_name: z.string().trim().min(2).max(120) })
    .safeParse({ email: fd.get("email"), full_name: fd.get("full_name") });
  if (!parsed.success) return { error: "Enter their full name and a valid email address." };
  const { email, full_name } = parsed.data;
  const makeAdmin = fd.get("role") === "admin";
  const permissions = readPermissions(fd);
  if (makeAdmin && !isAdmin) return { error: "Only an admin can create another admin." };
  if (!isAdmin && permissions.includes("team")) return { error: "Only an admin can grant team management." };
  if (!makeAdmin && permissions.length === 0) return { error: "Choose at least one area they can manage." };

  const admin = createAdminClient();
  const { data: existing } = await admin.from("profiles").select("id, role").eq("email", email).maybeSingle();
  let userId = existing?.id as string | undefined;
  let invited = false;

  if (existing?.role === "admin") return { error: `${email} is already an admin.` };
  if (!userId) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: { full_name }, redirectTo: welcomeUrl() });
    if (error) return { error: `Could not send the invite: ${error.message}` };
    userId = data.user.id;
    invited = true;
  }

  // Apply access with the inviter's own session so the database's own rules are enforced too.
  const { error } = await sb.from("profiles").update({
    full_name, role: makeAdmin ? "admin" : "staff", permissions: makeAdmin ? [] : permissions,
    is_active: true, invited_by: user.id, invited_at: new Date().toISOString(),
  }).eq("id", userId);
  if (error) return { error: dbError(error.message) };

  if (!invited) {
    await createPublicClient().auth.signInWithOtp({ email, options: { emailRedirectTo: welcomeUrl(), shouldCreateUser: false } });
  }
  revalidatePath("/admin/team");
  return { ok: true, message: invited ? `Invite sent to ${email}. They'll get an email to set up their account.` : `${email} already had an account. Access granted and a sign-in link sent.` };
}

export async function updateOperator(_: ActionResult, fd: FormData): Promise<ActionResult> {
  const { sb, isAdmin } = await requireStaff({ perm: "team" });
  const id = String(fd.get("id"));
  const role = fd.get("role") === "admin" ? "admin" : "staff";
  if (role === "admin" && !isAdmin) return { error: "Only an admin can create another admin." };
  const permissions = readPermissions(fd);
  if (role === "staff" && permissions.length === 0) return { error: "Choose at least one area, or use Remove access." };
  const { error } = await sb.from("profiles").update({ role, permissions: role === "admin" ? [] : permissions }).eq("id", id);
  if (error) return { error: dbError(error.message) };
  revalidatePath("/admin/team");
  return { ok: true, message: "Access updated" };
}

export async function setOperatorActive(fd: FormData) {
  const { sb } = await requireStaff({ perm: "team" });
  const id = String(fd.get("id"));
  const active = fd.get("active") === "true";
  const { error } = await sb.from("profiles").update({ is_active: active }).eq("id", id);
  if (!error) {
    // Also block / unblock sign-in so a suspended operator is signed out of every device.
    await createAdminClient().auth.admin.updateUserById(id, { ban_duration: active ? "none" : "876000h" });
  }
  revalidatePath("/admin/team");
}

export async function removeOperator(fd: FormData) {
  const { sb } = await requireStaff({ perm: "team" });
  await sb.from("profiles").update({ role: "customer", permissions: [] }).eq("id", String(fd.get("id")));
  revalidatePath("/admin/team");
}

export async function sendSignInLink(fd: FormData) {
  await requireStaff({ perm: "team" });
  await createPublicClient().auth.signInWithOtp({
    email: String(fd.get("email")), options: { emailRedirectTo: welcomeUrl(), shouldCreateUser: false },
  });
  revalidatePath("/admin/team");
}
