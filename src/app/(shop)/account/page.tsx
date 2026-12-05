import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { ShareCode } from "./share-code";
import { env } from "@/lib/env";
import { formatGHS } from "@/lib/money";
import { formatDate } from "@/lib/utils";
import { ORDER_STATUS_LABEL, type Order } from "@/lib/types";

export const metadata: Metadata = { title: "My account", robots: { index: false } };
export const dynamic = "force-dynamic";

async function saveProfile(formData: FormData) {
  "use server";
  const sb = await createClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect("/login");
  await sb.from("profiles").update({
    full_name: String(formData.get("full_name") ?? "").slice(0, 120),
    phone: String(formData.get("phone") ?? "").slice(0, 20),
  }).eq("id", data.user.id);
  revalidatePath("/account");
}

export default async function AccountPage() {
  const sb = await createClient();
  const { data } = await sb.auth.getUser();
  if (!data.user) redirect("/login?next=/account");
  const [{ data: profile }, { data: orders }] = await Promise.all([
    sb.from("profiles").select("*").eq("id", data.user.id).maybeSingle(),
    sb.from("orders").select("*").eq("customer_id", data.user.id).order("created_at", { ascending: false }).limit(50),
  ]);
  const isStaff = profile?.role === "staff" || profile?.role === "admin";
  const email = data.user.email?.toLowerCase() ?? "";
  const admin = createAdminClient();
  const [{ data: share }, { data: rewards }, { data: settings }] = await Promise.all([
    admin.from("discount_codes").select("code, value, min_subtotal_pesewas").eq("source", "referral").eq("owner_email", email).maybeSingle(),
    admin.from("discount_codes").select("code, value, ends_at, uses, max_uses").eq("source", "reward").eq("owner_email", email).order("created_at", { ascending: false }),
    admin.from("store_settings").select("referral_enabled, referral_reward_pesewas").limit(1).maybeSingle(),
  ]);
  const openRewards = (rewards ?? []).filter((r) => r.uses < (r.max_uses ?? 1) && (!r.ends_at || new Date(r.ends_at) > new Date()));

  return (
    <div className="container-x py-10">
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="h-display text-4xl">Hi{profile?.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}</h1>
          <p className="text-muted">{data.user.email}</p>
        </div>
        <div className="flex gap-2">
          {isStaff && <Link href="/admin" className="btn-accent btn-sm">Open admin</Link>}
          <form action="/auth/signout" method="post"><button className="btn-outline btn-sm">Sign out</button></form>
        </div>
      </div>

      <div className="grid gap-10 lg:grid-cols-[1fr_340px]">
        <section>
          <h2 className="mb-4 font-display text-lg font-bold">Your orders</h2>
          {orders?.length ? (
            <ul className="card divide-y divide-line">
              {(orders as Order[]).map((o) => (
                <li key={o.id}>
                  <Link href={`/order/${o.order_number}`} className="flex items-center justify-between gap-4 p-4 hover:bg-paper">
                    <div>
                      <p className="font-semibold">{o.order_number}</p>
                      <p className="text-xs text-muted">{formatDate(o.created_at)}</p>
                    </div>
                    <span className="badge bg-paper">{ORDER_STATUS_LABEL[o.status]}</span>
                    <span className="font-semibold">{formatGHS(o.total_pesewas)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <div className="card p-8 text-center text-muted">No orders yet. <Link href="/shop" className="underline">Start shopping</Link></div>}
        </section>
        <section className="space-y-8">
          {settings?.referral_enabled && (
            <div className="card bg-paper p-5">
              <h2 className="font-display text-lg font-bold">Give {formatGHS(share?.value ?? 2000)}, get {formatGHS(settings.referral_reward_pesewas)}</h2>
              {share ? (
                <>
                  <p className="mt-1 text-sm text-muted">Friends get {formatGHS(share.value)} off their first order{share.min_subtotal_pesewas ? ` over ${formatGHS(share.min_subtotal_pesewas)}` : ""}. When they pay, you get {formatGHS(settings.referral_reward_pesewas)} off.</p>
                  <ShareCode code={share.code} link={`${env.siteUrl}/?promo=${share.code}`} amount={formatGHS(share.value)} />
                </>
              ) : <p className="mt-1 text-sm text-muted">Your personal share code arrives after your first paid order.</p>}
              {openRewards.length > 0 && (
                <div className="mt-4 border-t border-line pt-4">
                  <p className="label">Your rewards</p>
                  <ul className="space-y-1 text-sm">{openRewards.map((r) => <li key={r.code}><span className="font-mono font-semibold">{r.code}</span>: {formatGHS(r.value)} off{r.ends_at ? `, until ${formatDate(r.ends_at)}` : ""}</li>)}</ul>
                </div>
              )}
            </div>
          )}
          <div>
          <h2 className="mb-4 font-display text-lg font-bold">Your details</h2>
          <form action={saveProfile} className="card space-y-4 p-5">
            <div><label className="label" htmlFor="full_name">Full name</label>
              <input id="full_name" name="full_name" defaultValue={profile?.full_name ?? ""} className="input" /></div>
            <div><label className="label" htmlFor="phone">Phone</label>
              <input id="phone" name="phone" defaultValue={profile?.phone ?? ""} className="input" /></div>
            <button className="btn-primary w-full">Save</button>
          </form>
          </div>
        </section>
      </div>
    </div>
  );
}
