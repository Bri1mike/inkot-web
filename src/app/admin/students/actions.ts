"use server";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/admin";

export async function saveStudentSettings(f: { enabled: boolean; percent: number; min: number; maxUses: number; months: number }): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "settings" });
  if (!(f.percent >= 1 && f.percent <= 50)) return { error: "Student discount must be between 1% and 50%." };
  if (!(f.maxUses >= 1 && f.maxUses <= 50)) return { error: "Orders per student must be between 1 and 50." };
  if (!(f.months >= 1 && f.months <= 24)) return { error: "Codes must last between 1 and 24 months." };
  if (!(f.min >= 0)) return { error: "Minimum spend can't be negative." };
  const { error } = await sb.rpc("save_student_settings", {
    p_enabled: f.enabled, p_percent: Math.round(f.percent), p_min: Math.round(f.min * 100), p_max_uses: Math.round(f.maxUses), p_months: Math.round(f.months),
  });
  if (error) return { error: "Couldn't save the settings." };
  revalidatePath("/admin/students");
  return {};
}

export async function saveStudentDomain(f: { domain: string; institution: string; status: "allowed" | "blocked" }): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "settings" });
  const domain = f.domain.trim().toLowerCase().replace(/^.*@/, "").replace(/^www\./, "");
  if (!/^[a-z0-9.-]+\.[a-z]{2,}$/.test(domain)) return { error: "Enter the part after @, for example st.upsa.edu.gh." };
  if (["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "live.com"].includes(domain) && f.status === "allowed") {
    return { error: "Personal email providers can't be marked as student email." };
  }
  const institution = f.institution.trim().slice(0, 120);
  if (!institution) return { error: "Enter the name of the school." };
  const { error } = await sb.from("student_email_domains").upsert({ domain, institution, status: f.status === "blocked" ? "blocked" : "allowed" });
  if (error) return { error: "Couldn't save the email ending." };
  revalidatePath("/admin/students");
  return {};
}

export async function removeStudentDomain(domain: string): Promise<{ error?: string }> {
  const { sb } = await requireStaff({ perm: "settings" });
  const { error } = await sb.from("student_email_domains").delete().eq("domain", domain);
  if (error) return { error: "Couldn't remove it." };
  revalidatePath("/admin/students");
  return {};
}
