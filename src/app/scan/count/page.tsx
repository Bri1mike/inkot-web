import { requireStaff } from "@/lib/admin";
import { ScanHeader } from "../scan-header";
import { CountScreen } from "./count-screen";

export const dynamic = "force-dynamic";

export default async function CountPage() {
  await requireStaff({ perm: "inventory" });
  return <><ScanHeader title="Stock count" /><CountScreen /></>;
}
