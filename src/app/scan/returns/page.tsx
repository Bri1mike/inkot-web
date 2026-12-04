import { requireStaff } from "@/lib/admin";
import { ScanHeader } from "../scan-header";
import { ReturnsScreen } from "./returns-screen";

export const dynamic = "force-dynamic";

export default async function ReturnsPage() {
  const { can } = await requireStaff();
  if (!can("scanner") && !can("orders")) return <><ScanHeader title="Returns" /><p className="p-6 text-sm text-muted">You need the Phone scanner permission.</p></>;
  return <><ScanHeader title="Returns" /><ReturnsScreen /></>;
}
