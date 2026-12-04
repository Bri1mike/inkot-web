import { NextResponse } from "next/server";
import { getRecommendations, getStoreSettings, getVariantAvailability } from "@/lib/catalog";
import { toUpsellItem } from "@/lib/upsell";
import { isDept } from "@/lib/department";

const UUID = /^[0-9a-f-]{36}$/i;

export async function GET(request: Request) {
  const url = new URL(request.url);
  const ids = (url.searchParams.get("products") ?? "").split(",").filter((x) => UUID.test(x)).slice(0, 20);
  const limit = Math.min(parseInt(url.searchParams.get("limit") ?? "4", 10) || 4, 8);
  const d = url.searchParams.get("dept");
  const dept = isDept(d) ? d : null;
  const [settings, recs] = await Promise.all([getStoreSettings(), ids.length ? getRecommendations(ids, limit, dept) : Promise.resolve([])]);
  const availability = await getVariantAvailability(recs.map((p) => p.id));
  return NextResponse.json(
    {
      freeDeliveryThreshold: settings.free_delivery_threshold_pesewas,
      items: recs.map((p) => toUpsellItem(p, availability)).filter((i) => i.variants.some((v) => v.available > 0)),
    },
    { headers: { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300" } },
  );
}
