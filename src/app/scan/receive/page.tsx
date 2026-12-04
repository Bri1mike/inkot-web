import { requireStaff } from "@/lib/admin";
import { ScanHeader } from "../scan-header";
import { ReceiveScreen } from "./receive-screen";

export const dynamic = "force-dynamic";

export default async function ReceivePage() {
  await requireStaff({ perm: "purchasing" });
  return <><ScanHeader title="Receive stock" /><ReceiveScreen /></>;
}
