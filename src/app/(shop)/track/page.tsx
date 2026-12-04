import type { Metadata } from "next";
import { MessageCircle, PackageSearch, QrCode, Truck } from "lucide-react";
import { getTheme } from "@/lib/site";
import { TrackForm } from "./track-form";

export const metadata: Metadata = { title: "Track your order", description: "See where your KOTARE order is — preparing, on the way or ready to collect." };

export default async function TrackPage({ searchParams }: { searchParams: Promise<{ error?: string; n?: string }> }) {
  const [{ error, n }, theme] = await Promise.all([searchParams, getTheme()]);
  const wa = theme.social.whatsapp?.replace(/\D/g, "");
  return (
    <div>
      <section className="bg-ink text-white">
        <div className="container-x grid gap-10 py-14 md:grid-cols-2 md:items-center md:py-20">
          <div>
            <p className="eyebrow">Order tracking</p>
            <h1 className="h-display mt-3 text-4xl sm:text-5xl">Where&apos;s my <span className="text-flame">order?</span></h1>
            <p className="mt-4 max-w-md text-white/70">Enter your order number to see its progress. Add the phone number or email you ordered with to see the full details.</p>
          </div>
          <div className="rounded-2xl bg-white p-6 text-ink shadow-xl">
            <TrackForm number={n} error={error} />
          </div>
        </div>
      </section>
      <section className="container-x grid gap-6 py-14 sm:grid-cols-3">
        {[
          { icon: PackageSearch, title: "Find your order number", text: "It starts with KOT- (or INK- for older orders) and is on your confirmation message, receipt and parcel sticker." },
          { icon: QrCode, title: "Scan the parcel", text: "Point your phone camera at the QR code on the parcel sticker to open this page for your order." },
          { icon: Truck, title: "Live updates", text: "Every step, from packing to delivery, is updated as our team scans your parcel." },
        ].map((c) => (
          <div key={c.title} className="card p-6">
            <c.icon className="size-6 text-flame" />
            <p className="mt-3 font-semibold">{c.title}</p>
            <p className="mt-1 text-sm text-muted">{c.text}</p>
          </div>
        ))}
      </section>
      {wa && (
        <p className="container-x pb-6 text-center text-sm text-muted">
          Still stuck? <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-ink underline"><MessageCircle className="size-4" />Chat with us on WhatsApp</a>
        </p>
      )}
    </div>
  );
}
