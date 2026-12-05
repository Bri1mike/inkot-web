import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { processEmailQueue } from "@/lib/emails/queue";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorised(req: Request) {
  const secret = process.env.CRON_SECRET;
  const got = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ?? "";
  if (!secret || !got) return false;
  const a = Buffer.from(secret), b = Buffer.from(got);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Called every few minutes by the database scheduler (and daily by Vercel Cron as a backup). */
async function handle(req: Request) {
  if (!authorised(req)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });
  const result = await processEmailQueue();
  return NextResponse.json(result);
}
export const GET = handle;
export const POST = handle;
