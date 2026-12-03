import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import type { Collection } from "@/lib/types";
import { CollectionRow } from "./collection-row";

export const metadata = { title: "Collections" };

export default async function CollectionsAdmin() {
  const { sb } = await requireStaff({ perm: "catalog" });
  const [{ data }, { data: counts }] = await Promise.all([
    sb.from("collections").select("*").order("sort_order"),
    sb.from("products").select("collection_id").neq("status", "archived"),
  ]);
  const count = new Map<string, number>();
  (counts ?? []).forEach((p) => p.collection_id && count.set(p.collection_id, (count.get(p.collection_id) ?? 0) + 1));
  const rows = (data ?? []) as Collection[];
  return (
    <div className="max-w-4xl">
      <PageHeader title="Collections" description="Group products into collections. The image is used on the home page and the Collections page." />
      <div className="space-y-3">
        {rows.map((c) => <CollectionRow key={c.id + (c.image_url ?? "")} collection={c} productCount={count.get(c.id) ?? 0} />)}
        <CollectionRow collection={null} productCount={0} nextSort={rows.length + 1} />
      </div>
    </div>
  );
}
