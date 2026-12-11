import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/server";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

const page = (title: string, text: string, status = 400) => new NextResponse(
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title>
<body style="font:16px/1.5 system-ui,sans-serif;max-width:520px;margin:15vh auto;padding:0 20px;color:#0B1F2A"><h1 style="font-size:22px">${title}</h1><p>${text}</p>
<p><a href="/admin/imports" style="color:#0A5C8A">Go to Imports</a></p></body>`,
  { status, headers: { "content-type": "text/html; charset=utf-8" } },
);

/** Receives page data from the "Send to KOTARE" button, then opens it in Admin (sign-in required there). */
export async function POST(req: NextRequest) {
  let form: FormData;
  try { form = await req.formData(); } catch { return page("Couldn't read the product", "The page sent no data. Try the button again."); }
  const token = String(form.get("token") ?? "");
  const payload = String(form.get("payload") ?? "");
  const sb = createAdminClient();
  const { data: s } = await sb.from("import_settings").select("button_token").eq("id", true).maybeSingle();
  const a = Buffer.from(token), b = Buffer.from(s?.button_token ?? "");
  if (!token || a.length !== b.length || !timingSafeEqual(a, b)) {
    return page("This button is out of date", "Your “Send to KOTARE” button was replaced. Open Admin → Imports and drag the new button to your bookmarks bar.", 403);
  }
  if (payload.length > 4_000_000) return page("This page is too large", "Try the button again on the product page itself.");
  let data: { url?: unknown };
  try { data = JSON.parse(payload); } catch { return page("Couldn't read the product", "Try the button again once the product page has fully loaded."); }
  if (typeof data.url !== "string" || !/^https?:\/\//.test(data.url)) return page("Couldn't read the product", "Use the button on a product page.");

  const dayAgo = new Date(Date.now() - 86400_000).toISOString();
  const { count } = await sb.from("import_captures").select("id", { count: "exact", head: true }).gte("created_at", dayAgo);
  if ((count ?? 0) > 300) return page("Too many imports today", "Please try again tomorrow.", 429);

  const { data: row, error } = await sb.from("import_captures").insert({ payload: data }).select("id").single();
  if (error || !row) return page("Couldn't save the product", "Please try again.", 500);
  return NextResponse.redirect(new URL(`/admin/imports/capture/${row.id}`, env.siteUrl || req.url), 303);
}
