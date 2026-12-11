import type { Metadata } from "next";
import { Camera, MapPin, ShieldCheck, Users } from "lucide-react";
import { ModelForm } from "./model-form";

export const metadata: Metadata = {
  title: "Model for KOTARE",
  description: "Be the face of KOTARE. We shoot real people wearing our clothes on the streets of Accra and around Ghana. Apply in two minutes.",
};

const POINTS = [
  { icon: MapPin, title: "Real streets, real Ghana", text: "Our shoots happen around Accra and at well-known places across Ghana: markets, beaches, rooftops and city streets." },
  { icon: Users, title: "Real people, not just pros", text: "No modelling experience needed. We want confident people of every size, shape and style." },
  { icon: Camera, title: "Shot by our team", text: "If you're a fit for a shoot, we'll share the date, place, outfits and what you'll receive before you agree to anything." },
  { icon: ShieldCheck, title: "Safe and above board", text: "We only contact you from our official email or WhatsApp. KOTARE will never ask you to pay to model." },
];

export default function ModelPage() {
  return (
    <div>
      <section className="bg-ink text-white">
        <div className="container-x py-16 lg:py-24">
          <p className="eyebrow">Model for KOTARE</p>
          <h1 className="h-display mt-4 max-w-3xl text-4xl sm:text-6xl">Be the face of <span className="text-flame">KOTARE.</span></h1>
          <p className="mt-5 max-w-xl text-white/70">
            We photograph real people wearing KOTARE on the streets of Accra and around Ghana. Tell us a little about yourself,
            add two photos, and our team will contact you when there&apos;s a shoot that fits.
          </p>
          <a href="#apply" className="btn-accent mt-8">Apply now</a>
        </div>
      </section>

      <section className="container-x grid gap-6 py-14 sm:grid-cols-2 lg:grid-cols-4">
        {POINTS.map(({ icon: Icon, title, text }) => (
          <div key={title} className="card p-6">
            <Icon className="size-6 text-flame" />
            <p className="mt-4 font-semibold">{title}</p>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </div>
        ))}
      </section>

      <section id="apply" className="container-x max-w-3xl scroll-mt-24 pb-16">
        <h2 className="font-display text-3xl font-bold">Apply to model</h2>
        <p className="mt-2 text-muted">It takes about two minutes. You must be 18 or older.</p>
        <div className="mt-6"><ModelForm /></div>
      </section>
    </div>
  );
}
