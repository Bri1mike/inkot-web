import { requireStaff } from "@/lib/admin";
import { ScanHeader } from "../scan-header";
import { DeliverScreen } from "./deliver-screen";

export const dynamic = "force-dynamic";

export default async function DeliverPage() {
  const { can } = await requireStaff();
  if (!can("scanner") && !can("orders")) return <><ScanHeader title="Delivered / collected" /><p className="p-6 text-sm text-muted">You need the Phone scanner permission.</p></>;
  return <><ScanHeader title="Delivered / collected" /><DeliverScreen /></>;
}
