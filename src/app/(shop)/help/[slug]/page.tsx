import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { getDeliveryZones } from "@/lib/catalog";
import { formatGHS } from "@/lib/money";

export const revalidate = 300;

const PAGES: Record<string, { title: string; body: React.ReactNode }> = {
  "size-guide": {
    title: "Size guide",
    body: (
      <>
        <p>Every product page lists the <b>actual garment measurements</b> for each size, measured flat on the real item, plus the model&apos;s height and the size they wear. Compare those numbers with a piece you already own and love.</p>
        <h2>How to measure a garment you own</h2>
        <ul>
          <li><b>Chest:</b> lay the top flat and measure straight across from armpit to armpit.</li>
          <li><b>Length:</b> from the highest point of the shoulder down to the hem.</li>
          <li><b>Waist (trousers):</b> measure across the waistband and double it.</li>
          <li><b>Inseam:</b> from the crotch seam down to the hem.</li>
        </ul>
        <h2>General tops guide (body chest, cm)</h2>
        <table><thead><tr><th>Size</th><th>S</th><th>M</th><th>L</th><th>XL</th><th>XXL</th></tr></thead>
          <tbody><tr><td>Chest</td><td>86–91</td><td>94–99</td><td>102–107</td><td>110–115</td><td>118–123</td></tr></tbody></table>
        <p>Oversized styles are cut roomy on purpose — size down for a regular fit. Unsure? Message us on WhatsApp with your height and weight.</p>
      </>
    ),
  },
  delivery: { title: "Delivery", body: null },
  returns: {
    title: "Returns & refunds",
    body: (
      <>
        <p>We want you to love what you ordered. If something isn&apos;t right, you can return unworn items with tags attached within <b>7 days</b> of delivery.</p>
        <ul>
          <li>Contact us with your order number to start a return.</li>
          <li>Items must be unworn, unwashed and in their original packaging.</li>
          <li>Once we receive and check the item, we refund to your original payment method (Mobile Money or card) within 3–5 working days.</li>
          <li>If we sent the wrong or a faulty item, we cover return delivery.</li>
          <li><b>Personalised (KOTARE Create) items</b> are made just for you and cannot be returned unless they arrive damaged or misprinted.</li>
        </ul>
        <p className="text-sm text-muted">Please have this policy reviewed against your final business terms before launch.</p>
      </>
    ),
  },
  about: {
    title: "About KOTARE",
    body: (
      <>
        <p><b>Style Within Reach.</b> KOTARE is a Ghanaian fashion and lifestyle brand making modern, quality clothing affordable, transparent, accessible and personal.</p>
        <p>We film every piece we sell so you can see the real fabric, fit and finish before you buy. We publish real measurements. We deliver nationwide. And soon, with KOTARE Create, you&apos;ll be able to design your own clothing — no design skills needed.</p>
      </>
    ),
  },
  terms: {
    title: "Terms of sale",
    body: (
      <>
        <p>By placing an order you agree to these terms. Prices are in Ghana cedis (GH₵). Orders are confirmed only once payment is received through Paystack. Items are held for 30 minutes while you pay.</p>
        <p>If an item sells out between payment and dispatch, we will offer you a replacement or a full refund.</p>
        <p className="text-sm text-muted">Template text — have a Ghanaian lawyer finalise your terms before launch.</p>
      </>
    ),
  },
  privacy: {
    title: "Privacy",
    body: (
      <>
        <p>We collect only what we need to deliver your order: your name, contact details and delivery address. Payments are processed by Paystack; we never see or store your card or MoMo PIN.</p>
        <p>We do not sell your data. You can ask us to delete your account at any time.</p>
        <p className="text-sm text-muted">Template text — review against Ghana&apos;s Data Protection Act, 2012 (Act 843) before launch.</p>
      </>
    ),
  },
};

type Params = Promise<{ slug: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { slug } = await params;
  return { title: PAGES[slug]?.title ?? "Help" };
}

export default async function HelpPage({ params }: { params: Params }) {
  const { slug } = await params;
  const page = PAGES[slug];
  if (!page) notFound();
  let body = page.body;
  if (slug === "delivery") {
    const zones = await getDeliveryZones();
    body = (
      <>
        <p>We deliver across Ghana. You&apos;ll get updates as your order is packed and dispatched, and you can <Link href="/track">track it here</Link> at any time.</p>
        <table><thead><tr><th>Area</th><th>Fee</th><th>Usually arrives</th></tr></thead>
          <tbody>{zones.map((z) => (
            <tr key={z.id}><td><b>{z.name}</b><br /><span className="text-xs text-muted">{z.description}</span></td>
              <td>{formatGHS(z.fee_pesewas)}</td><td>{z.eta_min_days}–{z.eta_max_days} days</td></tr>
          ))}</tbody></table>
      </>
    );
  }
  return (
    <article className="container-x max-w-3xl py-14 [&_a]:underline [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_li]:mt-2 [&_p]:mt-4 [&_p]:leading-relaxed [&_table]:mt-6 [&_table]:w-full [&_table]:text-sm [&_td]:border-b [&_td]:border-line [&_td]:py-3 [&_td]:pr-3 [&_th]:border-b [&_th]:border-ink [&_th]:py-2 [&_th]:text-left [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-5">
      <h1 className="h-display text-4xl">{page.title}</h1>
      {body}
    </article>
  );
}
