import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { requireServerEnv } from "@/lib/env";

const API = "https://api.paystack.co";

async function paystack<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(API + path, {
    ...init,
    headers: {
      Authorization: `Bearer ${requireServerEnv("PAYSTACK_SECRET_KEY")}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.status === false) {
    throw new Error(`Paystack ${path} failed: ${body.message ?? res.statusText}`);
  }
  return body as T;
}

export interface PaystackInitResult { data: { authorization_url: string; access_code: string; reference: string } }
export interface PaystackTransaction {
  status: "success" | "failed" | "abandoned" | "ongoing" | "pending" | "reversed" | string;
  reference: string;
  amount: number;          // in pesewas
  currency: string;
  channel: string;         // mobile_money | card | bank ...
  paid_at: string | null;
  metadata?: Record<string, unknown>;
}

/** Amount is in pesewas (Paystack's GHS subunit). */
export function initializeTransaction(input: {
  email: string; amountPesewas: number; reference: string; callbackUrl: string; metadata: Record<string, unknown>;
}) {
  return paystack<PaystackInitResult>("/transaction/initialize", {
    method: "POST",
    body: JSON.stringify({
      email: input.email,
      amount: input.amountPesewas,
      currency: "GHS",
      reference: input.reference,
      callback_url: input.callbackUrl,
      channels: ["mobile_money", "card"],
      metadata: input.metadata,
    }),
  });
}

export async function verifyTransaction(reference: string): Promise<PaystackTransaction> {
  const res = await paystack<{ data: PaystackTransaction }>(`/transaction/verify/${encodeURIComponent(reference)}`);
  return res.data;
}

/** Validates the x-paystack-signature header (HMAC-SHA512 of the raw body). */
export function isValidWebhookSignature(rawBody: string, signature: string | null): boolean {
  if (!signature) return false;
  const expected = createHmac("sha512", requireServerEnv("PAYSTACK_SECRET_KEY")).update(rawBody).digest("hex");
  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(signature, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}
