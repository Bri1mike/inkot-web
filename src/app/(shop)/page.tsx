import Link from "next/link";
import Image from "next/image";
import { ArrowRight, Eye, Ruler, Sparkles, Truck, Wallet } from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { getCatalogAvailability, getCollections, getProducts } from "@/lib/catalog";

export const revalidate = 60;

const PROMISES = [
  { icon: Wallet, title: "Affordable", text: "Quality pieces priced for everyday life." },
  { icon: Eye, title: "See it on video", text: "Real videos of the actual garment, not edited catalogue shots." },
  { icon: Ruler, title: "Real measurements", text: "Garment sizes, fabric weight and what the model wears." },
  { icon: Truck, title: "Delivered nationwide", text: "Accra to Tamale, tracked to your door." },
];

export default async function HomePage() {
  const [featured, latest, collections, availability] = await Promise.all([
    getProducts({ featured: true, limit: 8 }),
    getProducts({ sort: "new", limit: 8 }),
    getCollections(),
    getCatalogAvailability(),
  ]);
  const showcase = featured.length ? featured : latest;

  return (
    <>
      <section className="relative overflow-hidden bg-ink text-white">
        <div className="absolute -right-32 -top-32 size-[480px] rounded-full bg-flame/25 blur-3xl" aria-hidden />
        <div className="container-x relative grid gap-10 py-20 md:py-28 lg:grid-cols-2 lg:items-center">
          <div className="animate-fade-up space-y-6">
            <p className="eyebrow">New season · Made for Ghana</p>
            <h1 className="h-display text-5xl leading-[0.95] sm:text-6xl lg:text-7xl">
              Style within<br /><span className="text-flame">reach.</span>
            </h1>
            <p className="max-w-md text-lg text-white/70">
              Contemporary fashion at honest prices. Watch every piece on video, check the real measurements, pay with MoMo and get it delivered anywhere in Ghana.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/shop" className="btn-accent">Shop the collection <ArrowRight className="size-4" /></Link>
              <Link href="/create" className="btn border border-white/20 text-white hover:border-white">Create your own</Link>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            {showcase.slice(0, 2).map((p, i) => (
              <div key={p.id} className={`[&_p]:text-white [&_span.text-muted]:text-white/50 ${i === 1 ? "translate-y-10" : ""}`}>
                <ProductCard product={p} available={availability[p.id]} priority />
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="border-b border-line">
        <div className="container-x grid grid-cols-2 gap-6 py-10 lg:grid-cols-4">
          {PROMISES.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-3">
              <Icon className="mt-0.5 size-5 shrink-0 text-flame" />
              <div>
                <p className="text-sm font-semibold">{title}</p>
                <p className="text-xs text-muted">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="container-x py-16">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <p className="eyebrow">Trending now</p>
            <h2 className="h-display mt-2 text-3xl sm:text-4xl">Picked for this week</h2>
          </div>
          <Link href="/shop" className="text-sm font-semibold underline-offset-4 hover:underline">View all</Link>
        </div>
        {showcase.length ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4">
            {showcase.map((p) => <ProductCard key={p.id} product={p} available={availability[p.id]} />)}
          </div>
        ) : (
          <div className="card p-10 text-center text-muted">Products will appear here once they are published in the admin.</div>
        )}
      </section>

      {collections.length > 0 && (
        <section className="container-x pb-16">
          <h2 className="h-display mb-8 text-3xl sm:text-4xl">Shop by collection</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {collections.slice(0, 6).map((c, i) => (
              <Link key={c.id} href={`/shop?collection=${c.slug}`}
                className={`group relative flex min-h-64 flex-col justify-end overflow-hidden rounded-2xl p-6 ${
                  c.image_url ? "text-white" : ["bg-ink text-white", "bg-flame text-white", "bg-paper", "bg-navy text-white", "bg-olive text-white", "bg-paper"][i % 6]}`}>
                {c.image_url && (
                  <>
                    <Image src={c.image_url} alt="" fill sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" className="object-cover transition duration-500 group-hover:scale-105" />
                    <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/20 to-transparent" />
                  </>
                )}
                <p className="h-display relative text-2xl">{c.name.replace("INKOT ", "")}</p>
                <p className="relative text-sm opacity-80">{c.description}</p>
                <ArrowRight className="absolute right-6 top-6 size-5 transition group-hover:translate-x-1" />
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="container-x">
        <div className="grid overflow-hidden rounded-3xl bg-paper lg:grid-cols-2">
          <div className="space-y-5 p-10 lg:p-16">
            <p className="eyebrow flex items-center gap-2"><Sparkles className="size-4" /> INKOT Create · Coming soon</p>
            <h2 className="h-display text-4xl">Your imagination.<br />Your style.</h2>
            <p className="max-w-md text-muted">Describe a design in your own words, preview it on a tee, and we print and deliver it. No design skills needed.</p>
            <Link href="/create" className="btn-primary">Join the waitlist</Link>
          </div>
          <div className="flex items-center justify-center bg-ink p-10">
            <div className="max-w-xs rounded-2xl border border-white/10 p-5 text-sm text-white/80">
              <p className="mb-2 text-xs uppercase tracking-widest text-white/40">Prompt</p>
              “A minimalist golden African lion wearing a crown, with the words <span className="text-flame">Born to Lead</span> underneath.”
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
