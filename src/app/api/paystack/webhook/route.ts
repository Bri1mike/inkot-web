import { NextResponse } from "next/server";
import { isValidWebhookSignature } from "@/lib/paystack";
import { verifyAndConfirm } from "@/lib/orders";

/**
 * Paystack webhook. Set this URL in Paystack → Settings → API Keys & Webhooks:
 *   https://YOUR-DOMAIN/api/paystack/webhook
 * This guarantees orders are confirmed even if the customer closes the
 * browser before returning to the site.
 */
export async function POST(request: Request) {
  const raw = await request.text();
  if (!isValidWebhookSignature(raw, request.headers.get("x-paystack-signature"))) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let event: { event?: string; data?: { reference?: string } };
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ error: "bad json" }, { status: 400 }); }

  if (event.event === "charge.success" && event.data?.reference) {
    try {
      // Re-verify with Paystack rather than trusting the payload amount.
      await verifyAndConfirm(event.data.reference);
    } catch (e) {
      console.error("webhook confirm failed", e);
      return NextResponse.json({ error: "retry" }, { status: 500 }); // Paystack retries
    }
  }
  return NextResponse.json({ received: true });
}
