import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { organizeProduct } from "@/lib/importer/ai";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Health check for AI translation (protected by CRON_SECRET). Translates one tiny sample product. */
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  const a = Buffer.from(secret), b = Buffer.from(got);
  if (!secret || a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const sample = { sourceUrl: "https://detail.1688.com/offer/1.html", site: "1688", title: "夏季男士宽松纯棉短袖T恤", description: "", images: [], price: 18, currency: "CNY",
    colors: [{ name: "黑色" }], sizes: ["均码"], variants: [], attributes: [{ name: "面料", value: "棉" }] };
  const r = await organizeProduct(sample, [{ slug: "t-shirts", name: "T-shirts" }, { slug: "shirts", name: "Shirts" }]);
  return NextResponse.json({ model: r.model ?? null, translated: r.translated, note: r.note ?? null, name: r.result.name, color: r.result.colors[0], size: r.result.sizes[0], category: r.result.category_slug, gender: r.result.gender });
}
