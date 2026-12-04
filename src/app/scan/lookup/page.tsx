import { requireStaff } from "@/lib/admin";
import { ScanHeader } from "../scan-header";
import { LookupScreen } from "./lookup-screen";

export const dynamic = "force-dynamic";

export default async function LookupPage() {
  const { can } = await requireStaff();
  return <><ScanHeader title="Look up" /><LookupScreen canSeeOrders={can("orders")} /></>;
}
