"use server";
import { createHash, randomUUID } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/server";
import { normaliseGhanaPhone } from "@/lib/utils";
import { getTheme } from "@/lib/site";
import { kickEmails } from "@/lib/emails/kick";

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const clip = (fd: FormData, k: string, n: number) => String(fd.get(k) ?? "").trim().slice(0, n);
const handle = (v: string) => v.replace(/^https?:\/\/(www\.)?(instagram|tiktok)\.com\//i, "").replace(/^@+/, "").replace(/[/?#].*$/, "").slice(0, 60);

export async function applyToModel(fd: FormData): Promise<{ ok: true } | { ok: false; error: string }> {
  if (clip(fd, "website", 200)) return { ok: true }; // bots fill the hidden field
  const fullName = clip(fd, "full_name", 120);
  const email = clip(fd, "email", 200).toLowerCase();
  const phone = normaliseGhanaPhone(clip(fd, "phone", 30)) ?? clip(fd, "phone", 20).replace(/[^\d+]/g, "");
  const dob = clip(fd, "dob", 10);
  const city = clip(fd, "city", 80);
  const modelFor = clip(fd, "model_for", 10);
  const experience = clip(fd, "experience", 20) || "none";
  const height = Number(clip(fd, "height_cm", 4)) || null;

  if (fullName.length < 2) return { ok: false, error: "Please enter your full name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Please enter a valid email address." };
  if (phone.replace(/\D/g, "").length < 9) return { ok: false, error: "Please enter a phone number we can call or WhatsApp." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return { ok: false, error: "Please enter your date of birth." };
  const born = new Date(dob + "T00:00:00Z"), adult = new Date(); adult.setUTCFullYear(adult.getUTCFullYear() - 18);
  if (Number.isNaN(born.getTime()) || born > adult) return { ok: false, error: "You need to be 18 or older to apply. Thanks for your interest in KOTARE!" };
  if (born.getUTCFullYear() < 1940) return { ok: false, error: "Please check your date of birth." };
  if (city.length < 2) return { ok: false, error: "Please tell us where you live." };
  if (!["women", "men", "both"].includes(modelFor)) return { ok: false, error: "Please choose which clothes you'd like to model." };
  if (!["none", "some", "professional"].includes(experience)) return { ok: false, error: "Please choose your experience." };
  if (height != null && !(height >= 120 && height <= 230)) return { ok: false, error: "Please enter your height in centimetres (for example 172)." };
  if (fd.get("consent") !== "on") return { ok: false, error: "Please confirm that KOTARE may contact you about shoots." };

  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 4);
  if (files.length < 2) return { ok: false, error: "Please add at least 2 photos: one close-up of your face and one full-length photo." };
  for (const f of files) {
    if (!TYPES[f.type]) return { ok: false, error: "Photos must be JPG, PNG or WebP." };
    if (f.size > 5 * 1024 * 1024) return { ok: false, error: "Each photo must be under 5 MB." };
  }

  const sb = createAdminClient();
  const monthAgo = new Date(Date.now() - 30 * 86400_000).toISOString();
  const { count } = await sb.from("model_applications").select("id", { count: "exact", head: true }).ilike("email", email).gte("created_at", monthAgo);
  if ((count ?? 0) > 0) return { ok: false, error: "We already have your application from the last month. Our team will be in touch if there's a shoot that fits." };

  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim();
  const ipHash = ip ? createHash("sha256").update("kotare-models:" + ip).digest("hex").slice(0, 32) : null;
  if (ipHash) {
    const { count: recent } = await sb.from("model_applications").select("id", { count: "exact", head: true }).eq("ip_hash", ipHash).gte("created_at", new Date(Date.now() - 3600_000).toISOString());
    if ((recent ?? 0) >= 5) return { ok: false, error: "Too many applications from this device. Please try again later." };
  }

  const id = randomUUID();
  const photos: string[] = [];
  for (const f of files) {
    const path = `${id}/${randomUUID()}.${TYPES[f.type]}`;
    const { error } = await sb.storage.from("model-applications").upload(path, Buffer.from(await f.arrayBuffer()), { contentType: f.type, upsert: false });
    if (error) {
      console.error("model photo", error.message);
      if (photos.length) await sb.storage.from("model-applications").remove(photos);
      return { ok: false, error: "Couldn't upload your photos. Please try again." };
    }
    photos.push(path);
  }

  const { error } = await sb.from("model_applications").insert({
    id, full_name: fullName, email, phone, date_of_birth: dob, city, model_for: modelFor, height_cm: height,
    top_size: clip(fd, "top_size", 10) || null, bottom_size: clip(fd, "bottom_size", 10) || null,
    instagram: handle(clip(fd, "instagram", 120)) || null, tiktok: handle(clip(fd, "tiktok", 120)) || null,
    experience, availability: clip(fd, "availability", 300) || null, about: clip(fd, "about", 1000) || null, photos, ip_hash: ipHash,
  });
  if (error) {
    console.error("model application", error.message);
    await sb.storage.from("model-applications").remove(photos);
    return { ok: false, error: "Couldn't send your application. Please try again." };
  }

  const theme = await getTheme();
  const team = theme.contact.email || process.env.EMAIL_FROM || "";
  await sb.rpc("queue_email", { p_kind: "model_application", p_to: email, p_payload: { application_id: id }, p_dedupe: `model:${id}` });
  if (team) await sb.rpc("queue_email", { p_kind: "model_application_team", p_to: team, p_payload: { application_id: id }, p_dedupe: `model-team:${id}` });
  kickEmails();
  return { ok: true };
}
