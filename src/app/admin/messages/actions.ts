"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin";

export async function setMessageStatus(id: string, status: "new" | "handled"): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "orders" });
  const { error } = await sb.from("contact_messages").update({ status }).eq("id", id);
  if (error) return { error: "Couldn't update the message." };
  revalidatePath("/admin/messages");
  return {};
}
