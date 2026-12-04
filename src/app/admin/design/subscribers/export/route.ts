import { requireStaff } from "@/lib/admin";

export async function GET() {
  const { sb } = await requireStaff({ perm: "design" });
  const { data } = await sb.from("newsletter_subscribers").select("email, phone, source, created_at").order("created_at", { ascending: false });
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""').replace(/^[=+\-@]/, "'$&")}"`;
  const csv = ["email,phone,source,joined", ...(data ?? []).map((r) => [r.email, r.phone, r.source, r.created_at].map(esc).join(","))].join("\n");
  return new Response(csv, { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="kotare-subscribers.csv"` } });
}
