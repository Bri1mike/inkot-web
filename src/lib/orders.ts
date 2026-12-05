import "server-only";
import { createAdminClient } from "@/lib/supabase/server";
import { verifyTransaction } from "@/lib/paystack";
import type { Order } from "@/lib/types";
import { kickEmails } from "@/lib/emails/kick";

/**
 * Verifies a Paystack reference directly with Paystack and, if successful,
 * confirms the order in the database. Safe to call repeatedly (callback page
 * and webhook may both call it).
 */
export async function verifyAndConfirm(reference: string): Promise<{ order: Order | null; status: string }> {
  const tx = await verifyTransaction(reference);
  if (tx.status !== "success") return { order: null, status: tx.status };
  if (tx.currency !== "GHS") throw new Error(`Unexpected currency ${tx.currency}`);

  const { data, error } = await createAdminClient().rpc("confirm_order_payment", {
    p_reference: reference,
    p_amount_pesewas: tx.amount,
    p_channel: tx.channel,
    p_raw: tx as unknown as Record<string, unknown>,
  });
  if (error) throw new Error(error.message);
  kickEmails();
  return { order: data as Order, status: "success" };
}
