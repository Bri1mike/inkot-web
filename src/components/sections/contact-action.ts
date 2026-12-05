"use server";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/server";

export interface ContactInput {
  name: string; email: string; phone: string; orderNumber: string; topic: string; message: string;
  /** Hidden field: real people leave it empty. */
  website: string;
}

const TOPICS = ["Order or delivery", "Sizing or product question", "Return or exchange", "Payment", "Business or partnership", "Something else"];

export async function sendContactMessage(input: ContactInput): Promise<{ ok: true } | { ok: false; error: string }> {
  if (input.website) return { ok: true }; // quietly drop bots
  const name = input.name.trim().slice(0, 120);
  const email = input.email.trim().toLowerCase().slice(0, 200);
  const phone = input.phone.trim().slice(0, 30) || null;
  const orderNumber = input.orderNumber.trim().toUpperCase().slice(0, 30) || null;
  const topic = TOPICS.includes(input.topic) ? input.topic : "Something else";
  const message = input.message.trim().slice(0, 4000);
  if (!name) return { ok: false, error: "Please tell us your name." };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "Please enter a valid email address." };
  if (message.length < 5) return { ok: false, error: "Please write a short message." };
  const ua = (await headers()).get("user-agent")?.slice(0, 200) ?? null;
  const { error } = await createAdminClient().rpc("submit_contact_message", {
    p_name: name, p_email: email, p_phone: phone, p_order_number: orderNumber, p_topic: topic, p_message: message, p_user_agent: ua,
  });
  if (error) {
    if (error.message.includes("TOO_MANY")) return { ok: false, error: "We've received several messages from this email. We'll reply soon." };
    console.error("contact", error.message);
    return { ok: false, error: "Couldn't send your message. Please try again or reach us on WhatsApp." };
  }
  return { ok: true };
}
