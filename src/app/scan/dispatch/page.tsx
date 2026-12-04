import { requireStaff } from "@/lib/admin";
import { ScanHeader } from "../scan-header";
import { DispatchScreen } from "./dispatch-screen";

export const dynamic = "force-dynamic";

export default async function DispatchPage() {
  const { sb, can } = await requireStaff();
  if (!can("scanner") && !can("orders")) return <><ScanHeader title="Dispatch" /><p className="p-6 text-sm text-muted">You need the Phone scanner permission.</p></>;
  const { count } = await sb.from("orders").select("id", { count: "exact", head: true }).eq("status", "packed").eq("delivery_method", "delivery");
  return <><ScanHeader title="Dispatch parcels" /><DispatchScreen waiting={count ?? 0} /></>;
}
