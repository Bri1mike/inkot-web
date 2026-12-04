import type { Metadata } from "next";
import { Sparkles, Wand2, Shirt, Truck } from "lucide-react";
import { env } from "@/lib/env";

export const metadata: Metadata = { title: "KOTARE Create — design your own" };

const STEPS = [
  { icon: Shirt, title: "Pick your garment", text: "Cotton tee or oversized tee, colour and size." },
  { icon: Wand2, title: "Describe your idea", text: "Type it in plain words — or upload your own artwork." },
  { icon: Sparkles, title: "Preview it", text: "See the design on your garment before you pay." },
  { icon: Truck, title: "We print & deliver", text: "Printed in Ghana and delivered to your door." },
];

export default function CreatePage() {
  return (
    <div>
      <section className="bg-ink text-white">
        <div className="container-x py-24 text-center">
          <p className="eyebrow">Coming soon</p>
          <h1 className="h-display mx-auto mt-4 max-w-3xl text-5xl sm:text-6xl">Your imagination.<br /><span className="text-flame">Your style.</span></h1>
          <p className="mx-auto mt-6 max-w-xl text-white/70">KOTARE Create lets you design your own clothing with AI — no design skills or printer needed.</p>
          {env.whatsapp && (
            <a href={`https://wa.me/${env.whatsapp}?text=${encodeURIComponent("Hi KOTARE, please add me to the KOTARE Create waitlist")}`}
              target="_blank" rel="noreferrer" className="btn-accent mt-8">Join the waitlist on WhatsApp</a>
          )}
        </div>
      </section>
      <section className="container-x grid gap-6 py-16 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(({ icon: Icon, title, text }, i) => (
          <div key={title} className="card p-6">
            <span className="text-xs font-bold text-flame">0{i + 1}</span>
            <Icon className="mt-4 size-6" />
            <p className="mt-4 font-semibold">{title}</p>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
