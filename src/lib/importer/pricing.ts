import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface ImportSettings {
  button_token: string; markup_percent: number; shipping_pesewas: number; round_to_pesewas: number;
  live_rates: boolean; rates: Record<string, number>; rates_updated_at: string | null; translate: boolean;
}

/** Cedis per 1 unit of each currency. Refreshed from a free rates service at most every 12 hours. */
export async function currentRates(sb: SupabaseClient, s: ImportSettings): Promise<Record<string, number>> {
  if (!s.live_rates) return s.rates;
  const fresh = s.rates_updated_at && Date.now() - new Date(s.rates_updated_at).getTime() < 12 * 3600_000;
  if (fresh) return s.rates;
  try {
    const r = await fetch("https://open.er-api.com/v6/latest/GHS", { signal: AbortSignal.timeout(6000), cache: "no-store" });
    const j = await r.json() as { result?: string; rates?: Record<string, number> };
    if (j.result !== "success" || !j.rates) return s.rates;
    const rates: Record<string, number> = {};
    for (const c of ["USD", "CNY", "EUR", "GBP", "NGN", "ZAR", "KES", "AED", "TRY"]) if (j.rates[c]) rates[c] = Math.round((1 / j.rates[c]) * 10000) / 10000;
    await sb.from("import_settings").update({ rates, rates_updated_at: new Date().toISOString() }).eq("id", true);
    return rates;
  } catch { return s.rates; }
}

/** Supplier price -> landed cost and suggested selling price, in pesewas. */
export function priceFor(supplierPrice: number | null, currency: string | null, rates: Record<string, number>, s: ImportSettings) {
  if (supplierPrice == null || !(supplierPrice > 0)) return { cost: null as number | null, price: null as number | null };
  const cur = (currency ?? "USD").toUpperCase();
  const rate = cur === "GHS" ? 1 : rates[cur] ?? rates.USD ?? 15;
  const cost = Math.round(supplierPrice * rate * 100) + s.shipping_pesewas;
  const raw = cost * (1 + s.markup_percent / 100);
  const step = s.round_to_pesewas || 500;
  return { cost, price: Math.ceil(raw / step) * step };
}
