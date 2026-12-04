import { requireStaff } from "@/lib/admin";
import { ScanHeader } from "../scan-header";
import { PackScreen } from "./pack-screen";

export const dynamic = "force-dynamic";

export default async function PackPage() {
  const { sb, can } = await requireStaff();
  if (!can("scanner") && !can("orders")) return <><ScanHeader title="Pack order" /><p className="p-6 text-sm text-muted">You need the Phone scanner permission.</p></>;
  const { data } = await sb.from("orders").select("id, order_number, full_name, status, delivery_method, created_at, order_items(quantity)")
    .in("status", ["paid", "confirmed", "processing"]).order("created_at").limit(40);
  return (
    <>
      <ScanHeader title="Pack order" />
      <PackScreen queue={(data ?? []).map((o) => ({ id: o.id, order_number: o.order_number, full_name: o.full_name, status: o.status, delivery_method: o.delivery_method,
        units: (o.order_items as { quantity: number }[]).reduce((s, i) => s + i.quantity, 0) }))} />
    </>
  );
}
