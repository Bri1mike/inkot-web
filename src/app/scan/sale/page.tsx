import { requireStaff } from "@/lib/admin";
import { getDeliveryZones, getPickupPoints } from "@/lib/catalog";
import { ScanHeader } from "../scan-header";
import { SaleScreen } from "./sale-screen";

export const dynamic = "force-dynamic";

export default async function SalePage() {
  const { can } = await requireStaff({ perm: "sales" });
  const [zones, pickups] = await Promise.all([getDeliveryZones(), getPickupPoints()]);
  return (
    <>
      <ScanHeader title="New sale" />
      <SaleScreen zones={zones} pickups={pickups} canLink={can("catalog")} />
    </>
  );
}
