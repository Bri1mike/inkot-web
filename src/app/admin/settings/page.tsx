import { requireStaff } from "@/lib/admin";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import Link from "next/link";
import { savePickupPoint, saveStoreSettings, saveTaxonomy, saveZone } from "../actions";
import { toCedis } from "@/lib/money";
import type { DeliveryZone, PickupPoint, StoreSettings } from "@/lib/types";
import { GHANA_REGIONS } from "@/lib/utils";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { sb } = await requireStaff({ perm: "settings" });
  const [{ data: zones }, { data: categories }, { data: collections }, { data: settingsRow }, { data: pickups }] = await Promise.all([
    sb.from("delivery_zones").select("*").order("sort_order"),
    sb.from("categories").select("*").order("sort_order"),
    sb.from("collections").select("*").order("sort_order"),
    sb.from("store_settings").select("*").maybeSingle(),
    sb.from("pickup_points").select("*").order("sort_order"),
  ]);
  const st = settingsRow as StoreSettings | null;

  return (
    <div className="max-w-5xl space-y-10">
      <PageHeader title="Settings" />

      <section>
        <h2 className="mb-3 font-display text-lg font-bold">Checkout options</h2>
        <ActionForm action={saveStoreSettings} className="card grid gap-5 p-5 sm:grid-cols-2">
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="cod_enabled" defaultChecked={st?.cod_enabled ?? true} /> Allow cash on delivery</label>
            <p className="text-xs text-muted">Customers pay the rider (cash or MoMo) or pay when they collect. Stock is set aside as soon as they order.</p>
            <label className="label mt-2">Maximum order for cash on delivery (GH₵)</label>
            <input name="cod_max" defaultValue={st?.cod_max_pesewas != null ? toCedis(st.cod_max_pesewas) : ""} placeholder="No limit" className="input py-2" />
          </div>
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" name="pickup_enabled" defaultChecked={st?.pickup_enabled ?? true} /> Allow pickup</label>
            <p className="text-xs text-muted">Customers collect from one of your pickup points below. No delivery fee.</p>
            <label className="label mt-2">Free delivery when the bag reaches (GH₵)</label>
            <input name="free_threshold" defaultValue={st?.free_delivery_threshold_pesewas != null ? toCedis(st.free_delivery_threshold_pesewas) : ""} placeholder="Off" className="input py-2" />
            <p className="text-xs text-muted">Shown to shoppers as a progress bar in their bag — a simple way to grow order size.</p>
          </div>
          <div className="sm:col-span-2"><SubmitButton variant="accent">Save checkout options</SubmitButton></div>
        </ActionForm>
      </section>

      <section>
        <h2 className="mb-3 font-display text-lg font-bold">Pickup points</h2>
        <div className="space-y-3">
          {[...((pickups ?? []) as PickupPoint[]), null].map((pp) => (
            <ActionForm key={pp?.id ?? "new"} action={savePickupPoint} resetOnSuccess={!pp} className="card grid gap-2 p-4 sm:grid-cols-6">
              {pp && <input type="hidden" name="id" value={pp.id} />}
              <div className="sm:col-span-2"><label className="label">{pp ? "Name" : "New pickup point"}</label><input name="name" defaultValue={pp?.name} required className="input py-2" /></div>
              <div className="sm:col-span-4"><label className="label">Address</label><input name="address" defaultValue={pp?.address} required className="input py-2" /></div>
              <div className="sm:col-span-2"><label className="label">Town / city</label><input name="city" defaultValue={pp?.city} required className="input py-2" /></div>
              <div className="sm:col-span-2"><label className="label">Region</label>
                <select name="region" defaultValue={pp?.region ?? "Greater Accra"} className="input py-2">{GHANA_REGIONS.map((r) => <option key={r}>{r}</option>)}</select></div>
              <div className="sm:col-span-2"><label className="label">Phone</label><input name="phone" defaultValue={pp?.phone ?? ""} className="input py-2" /></div>
              <div className="sm:col-span-2"><label className="label">Opening hours</label><input name="hours" defaultValue={pp?.hours ?? ""} placeholder="Mon–Sat, 9am–6pm" className="input py-2" /></div>
              <div className="sm:col-span-3"><label className="label">Note for customers</label><input name="notes" defaultValue={pp?.notes ?? ""} className="input py-2" /></div>
              <div className="flex items-end justify-between gap-2 sm:col-span-1">
                <label className="flex items-center gap-1 pb-2 text-xs"><input type="checkbox" name="is_active" defaultChecked={pp?.is_active ?? true} /> On</label>
                <SubmitButton>{pp ? "Save" : "Add"}</SubmitButton>
              </div>
            </ActionForm>
          ))}
        </div>
      </section>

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
          <h2 className="mb-3 font-display text-lg font-bold">Categories</h2>
          <div className="card space-y-4 p-5 text-sm">
            <p><b>Categories:</b> {(categories ?? []).map((c) => c.name).join(", ")}</p>
            <p><b>Collections:</b> {(collections ?? []).map((c) => c.name).join(", ")} — <Link href="/admin/collections" className="underline">manage collections & images</Link></p>
            <ActionForm action={saveTaxonomy} resetOnSuccess className="grid grid-cols-2 gap-2">
              <input type="hidden" name="table" value="categories" />
              <input name="name" required placeholder="Name" className="input py-2" />
              <div><SubmitButton>Add</SubmitButton></div>
            </ActionForm>
          </div>
        </div>
      </section>
    </div>
  );
}
