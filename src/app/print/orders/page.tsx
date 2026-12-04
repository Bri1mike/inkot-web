import { redirect } from "next/navigation";
import { requireStaff } from "@/lib/admin";
import { getTheme } from "@/lib/site";
import { OrderLabels, type LabelOrder } from "./order-labels";

export const dynamic = "force-dynamic";

/** /print/orders?ids=<id>,<id>&format=4x6|a6|a4|receipt */
export default async function PrintOrders({ searchParams }: { searchParams: Promise<{ ids?: string; format?: string }> }) {
  const sp = await searchParams;
  const { sb, can } = await requireStaff();
  if (!can("orders") && !can("scanner") && !can("sales")) redirect("/admin?denied=orders");
  const ids = (sp.ids ?? "").split(",").filter((id) => /^[0-9a-f-]{36}$/.test(id)).slice(0, 100);
  const [{ data }, theme] = await Promise.all([
    ids.length ? sb.from("orders").select("id, order_number, created_at, channel, status, full_name, phone, email, region, city, address_line, landmark, gps_address, delivery_method, payment_method, payment_status, payment_channel, subtotal_pesewas, delivery_pesewas, discount_pesewas, total_pesewas, customer_note, courier, tracking_code, delivery_zones(name), pickup_points(name, address, city, phone), order_items(product_name, variant_label, sku, quantity, unit_price_pesewas, line_total_pesewas)").in("id", ids)
      : Promise.resolve({ data: [] as never[] }),
    getTheme(),
  ]);
  const orders = ((data ?? []) as unknown as LabelOrder[]).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  const format = sp.format ?? (orders.length === 1 && orders[0].delivery_method === "in_store" ? "receipt" : "4x6");
  return <OrderLabels orders={orders} brand={theme.brand.name} initialFormat={format} />;
}
