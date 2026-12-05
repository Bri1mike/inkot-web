import "server-only";
import { after } from "next/server";
import { processEmailQueue } from "./queue";

/** Sends any queued emails right after the response, so order emails arrive within seconds. */
export function kickEmails() {
  try {
    after(async () => { try { await processEmailQueue(20); } catch (e) { console.error("kickEmails", e instanceof Error ? e.message : e); } });
  } catch { /* outside a request: the scheduler will pick them up */ }
}
