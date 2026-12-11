"use server";
import { createHash, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/server";
import { emailConfigured, sendEmail } from "@/lib/brevo";
import { studentCodeEmail, verificationEmail } from "@/lib/emails/students";
import { toText } from "@/lib/emails/layout";

type Fail = { ok: false; error: string };
export type StudentCode = { code: string; percent: number; maxUses: number | null; minSubtotal: number; endsAt: string | null };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");

async function ipHash() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? h.get("x-real-ip") ?? "").split(",")[0].trim();
  return ip ? sha("kotare-students:" + ip).slice(0, 32) : null;
}

/** Step 1: check it's a student email, then email a 6-digit code. */
export async function requestStudentCode(rawEmail: string, website: string): Promise<{ ok: true; institution: string } | Fail> {
  if (website) return { ok: true, institution: "" }; // bots fill the hidden field
  const email = rawEmail.trim().toLowerCase().slice(0, 200);
  if (!EMAIL_RE.test(email)) return { ok: false, error: "Enter your full student email address." };
  const sb = createAdminClient();

  const { data: s } = await sb.from("store_settings").select("student_enabled").limit(1).maybeSingle();
  if (s && !s.student_enabled) return { ok: false, error: "The student discount is paused right now. Please check back soon." };

  const { data: dom } = await sb.rpc("student_domain_status", { p_email: email });
  const d = (Array.isArray(dom) ? dom[0] : dom) as { ok: boolean; institution: string | null } | null;
  if (!d?.ok) {
    return { ok: false, error: "That doesn't look like a student email. Use the address your university gave you, for example yourname@st.ug.edu.gh or index@st.knust.edu.gh. Personal emails like Gmail can't be used." };
  }

  const ip = await ipHash();
  const hourAgo = new Date(Date.now() - 3600_000).toISOString();
  const [{ count: byEmail }, { count: byIp }] = await Promise.all([
    sb.from("student_verifications").select("id", { count: "exact", head: true }).eq("email", email).gte("created_at", hourAgo),
    ip ? sb.from("student_verifications").select("id", { count: "exact", head: true }).eq("ip_hash", ip).gte("created_at", hourAgo) : Promise.resolve({ count: 0 }),
  ]);
  if ((byEmail ?? 0) >= 3) return { ok: false, error: "We've sent several codes to this email in the last hour. Check your inbox and spam folder, or try again later." };
  if ((byIp ?? 0) >= 8) return { ok: false, error: "Too many attempts from this device. Please try again in an hour." };

  const id = randomUUID();
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { error } = await sb.from("student_verifications").insert({ id, email, code_hash: sha(`${id}:${code}`), ip_hash: ip });
  if (error) { console.error("student code", error.message); return { ok: false, error: "Couldn't send a code. Please try again." }; }

  try {
    const mail = verificationEmail(code);
    if (!emailConfigured()) console.warn(`[students] email not configured — code for ${email} is ${code}`);
    await sendEmail({ to: email, subject: mail.subject, html: mail.html, text: toText(mail.html), tags: ["student_verify"] });
  } catch (e) {
    console.error("student email", e instanceof Error ? e.message : e);
    await sb.from("student_verifications").delete().eq("id", id);
    return { ok: false, error: "We couldn't send the email. Check the address, or try again in a few minutes." };
  }
  return { ok: true, institution: d.institution ?? "" };
}

/** Step 2: check the code and hand out the student's personal discount code. */
export async function verifyStudentCode(rawEmail: string, rawCode: string, name: string): Promise<{ ok: true; result: StudentCode } | Fail> {
  const email = rawEmail.trim().toLowerCase().slice(0, 200);
  const code = rawCode.replace(/\D/g, "");
  if (code.length !== 6) return { ok: false, error: "Enter the 6-digit code from the email." };
  const sb = createAdminClient();
  const { data: v } = await sb.from("student_verifications").select("id, code_hash, attempts, expires_at, verified_at")
    .eq("email", email).is("verified_at", null).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!v || new Date(v.expires_at).getTime() < Date.now()) return { ok: false, error: "That code has expired. Request a new one." };
  if (v.attempts >= 5) return { ok: false, error: "Too many wrong tries. Request a new code." };
  await sb.from("student_verifications").update({ attempts: v.attempts + 1 }).eq("id", v.id);

  const a = Buffer.from(sha(`${v.id}:${code}`)), b = Buffer.from(v.code_hash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    const left = 4 - v.attempts;
    return { ok: false, error: left > 0 ? `That code isn't right. ${left} ${left === 1 ? "try" : "tries"} left.` : "That code isn't right. Request a new code." };
  }
  await sb.from("student_verifications").update({ verified_at: new Date().toISOString() }).eq("id", v.id);

  const { data: dom } = await sb.rpc("student_domain_status", { p_email: email });
  const d = (Array.isArray(dom) ? dom[0] : dom) as { institution: string | null } | null;
  const { data: issued, error } = await sb.rpc("issue_student_code", { p_email: email, p_name: name.trim().slice(0, 120), p_institution: d?.institution ?? null });
  const c = (Array.isArray(issued) ? issued[0] : issued) as { code: string; value: number; max_uses: number | null; min_subtotal_pesewas: number; ends_at: string | null } | null;
  if (error || !c) {
    if (error?.message.includes("STUDENT_OFF")) return { ok: false, error: "The student discount is paused right now. Please check back soon." };
    console.error("issue student code", error?.message);
    return { ok: false, error: "You're verified, but we couldn't create your code. Please try again." };
  }
  const result: StudentCode = { code: c.code, percent: c.value, maxUses: c.max_uses, minSubtotal: c.min_subtotal_pesewas, endsAt: c.ends_at };
  try {
    const mail = studentCodeEmail(result, name);
    await sendEmail({ to: email, subject: mail.subject, html: mail.html, text: toText(mail.html), tags: ["student_code"] });
  } catch (e) { console.error("student code email", e instanceof Error ? e.message : e); }
  return { ok: true, result };
}
