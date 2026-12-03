import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import Link from "next/link";
import { saveTaxonomy, saveZone } from "../actions";
import { toCedis } from "@/lib/money";
import type { DeliveryZone } from "@/lib/types";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { sb } = await requireStaff({ perm: "settings" });
  const [{ data: zones }, { data: categories }, { data: collections }] = await Promise.all([
    sb.from("delivery_zones").select("*").order("sort_order"),
    sb.from("categories").select("*").order("sort_order"),
    sb.from("collections").select("*").order("sort_order"),
  ]);

  return (
    <div className="max-w-5xl space-y-10">
      <PageHeader title="Settings" />

      <section>
        <h2 className="mb-3 font-display text-lg font-bold">Delivery zones & fees</h2>
        <div className="space-y-3">
          {[...((zones ?? []) as DeliveryZone[]), null].map((z, i) => (
            <ActionForm key={z?.id ?? "new"} action={saveZone} resetOnSuccess={!z} className="card grid items-end gap-2 p-4 sm:grid-cols-12">
              {z && <input type="hidden" name="id" value={z.id} />}
              <div className="sm:col-span-3"><label className="label">{z ? "Zone" : "New zone"}</label><input name="name" defaultValue={z?.name} className="input py-2" required /></div>
              <div className="sm:col-span-4"><label className="label">Areas covered</label><input name="description" defaultValue={z?.description ?? ""} className="input py-2" /></div>
              <div className="sm:col-span-1"><label className="label">Fee</label><input name="fee" defaultValue={z ? toCedis(z.fee_pesewas) : ""} className="input py-2" /></div>
              <div className="sm:col-span-1"><label className="label">Min d</label><input name="eta_min_days" type="number" defaultValue={z?.eta_min_days ?? 1} className="input py-2" /></div>
              <div className="sm:col-span-1"><label className="label">Max d</label><input name="eta_max_days" type="number" defaultValue={z?.eta_max_days ?? 3} className="input py-2" /></div>
              <input type="hidden" name="sort_order" value={z?.sort_order ?? i + 1} />
              <label className="flex items-center gap-1 pb-2 text-xs sm:col-span-1"><input type="checkbox" name="is_active" defaultChecked={z?.is_active ?? true} /> On</label>
              <div className="sm:col-span-1"><SubmitButton>{z ? "Save" : "Add"}</SubmitButton></div>
            </ActionForm>
          ))}
        </div>
      </section>

      <section className="grid gap-6 md:grid-cols-2">
        <div>
          <h2 className="mb-3 font-display text-lg font-bold">Team access</h2>
          <div className="card p-5 text-sm">Invite operators and set what they can manage on the <Link href="/admin/team" className="underline">Team page</Link>.</div>
        </div>
        <div>
          <h2 className="mb-3 font-display text-lg font-bold">Categories & collections</h2>
          <div className="card space-y-4 p-5 text-sm">
            <p><b>Categories:</b> {(categories ?? []).map((c) => c.name).join(", ")}</p>
            <p><b>Collections:</b> {(collections ?? []).map((c) => c.name).join(", ")}</p>
            <ActionForm action={saveTaxonomy} resetOnSuccess className="grid grid-cols-2 gap-2">
              <select name="table" className="input py-2"><option value="categories">Category</option><option value="collections">Collection</option></select>
              <input name="name" required placeholder="Name" className="input py-2" />
              <input name="description" placeholder="Description (collections)" className="input col-span-2 py-2" />
              <div><SubmitButton>Add</SubmitButton></div>
            </ActionForm>
          </div>
        </div>
      </section>
    </div>
  );
}
