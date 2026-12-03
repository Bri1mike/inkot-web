import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight, Clock, Eye, Gift, Heart, Leaf, Phone, RefreshCw, Ruler, ShieldCheck, Sparkles, Star, Tag, Truck, Wallet,
  type LucideIcon,
} from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { getCatalogAvailability, getCollections, getProducts } from "@/lib/catalog";
import type { Section } from "@/lib/site-types";
import { cn } from "@/lib/utils";

type S = Record<string, unknown>;
const str = (s: S, k: string, fb = "") => (typeof s[k] === "string" ? (s[k] as string) : fb);
const num = (s: S, k: string, fb: number) => (typeof s[k] === "number" ? (s[k] as number) : Number(s[k]) || fb);
const list = (s: S, k: string) => (Array.isArray(s[k]) ? (s[k] as S[]) : []);

const BG: Record<string, string> = {
  white: "", soft: "bg-paper", primary: "bg-ink text-white", accent: "bg-flame text-white",
};
const isDark = (bg: string) => bg === "primary" || bg === "accent";

/** "Style within *reach.*" → accent-coloured "reach." */
export function Accent({ text, accentClass = "text-flame" }: { text: string; accentClass?: string }) {
  const parts = text.split(/(\*[^*]+\*)/g).filter(Boolean);
  return <>{parts.map((p, i) => (p.startsWith("*") && p.endsWith("*")
    ? <span key={i} className={accentClass}>{p.slice(1, -1)}</span> : <span key={i}>{p}</span>))}</>;
}

function Btn({ label, href, variant = "accent", dark }: { label: string; href: string; variant?: "accent" | "primary" | "ghost"; dark?: boolean }) {
  if (!label) return null;
  const cls = variant === "ghost"
    ? cn("btn border", dark ? "border-white/30 text-white hover:border-white" : "border-ink/20 text-ink hover:border-ink")
    : variant === "primary" ? (dark ? "btn bg-white text-ink hover:bg-white/90" : "btn-primary") : "btn-accent";
  return <Link href={href || "/shop"} className={cls}>{label}{variant !== "ghost" && <ArrowRight className="size-4" />}</Link>;
}

function Media({ src, alt = "", className, priority }: { src: string; alt?: string; className?: string; priority?: boolean }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} loading={priority ? "eager" : "lazy"} fetchPriority={priority ? "high" : undefined} />;
}

// ----------------------------------------------------------------- hero
const HERO_H: Record<string, string> = {
  small: "min-h-[340px] py-14", medium: "min-h-[460px] py-16", large: "min-h-[560px] py-20 md:py-28", full: "min-h-[calc(100svh-7rem)] py-20",
};

async function Hero({ s, first }: { s: S; first: boolean }) {
  const media = str(s, "media", "products");
  const image = str(s, "imageUrl");
  const mobile = str(s, "mobileImageUrl");
  const video = str(s, "videoUrl");
  const poster = str(s, "posterUrl");
  const center = str(s, "align") === "center";
  const hasBackdrop = (media === "image" && (image || mobile)) || (media === "video" && video);
  const lightText = hasBackdrop ? str(s, "tone", "dark") === "dark" : isDark(str(s, "background", "primary"));
  const bgClass = hasBackdrop ? "bg-ink" : (BG[str(s, "background", "primary")] ?? "bg-ink");
  const overlay = Math.min(num(s, "overlay", 40), 90) / 100;

  let products: Awaited<ReturnType<typeof getProducts>> = [];
  let availability: Record<string, number> = {};
  if (media === "products") {
    [products, availability] = await Promise.all([getProducts({ featured: true, limit: 2 }), getCatalogAvailability()]);
    if (!products.length) products = await getProducts({ sort: "new", limit: 2 });
  }

  const copy = (
    <div className={cn("animate-fade-up relative space-y-6", center && "mx-auto max-w-3xl text-center", !center && media !== "products" && "max-w-2xl")}>
      {str(s, "eyebrow") && <p className={cn("eyebrow", hasBackdrop && lightText && "text-white/90")}>{str(s, "eyebrow")}</p>}
      <h1 className="h-display text-5xl leading-[0.95] sm:text-6xl lg:text-7xl">
        <Accent text={str(s, "heading")} accentClass={bgClass.includes("bg-flame") ? "text-ink" : "text-flame"} />
      </h1>
      {str(s, "subheading") && <p className={cn("max-w-xl text-lg", center && "mx-auto", lightText ? "text-white/75" : "text-muted")}>{str(s, "subheading")}</p>}
      <div className={cn("flex flex-wrap gap-3", center && "justify-center")}>
        <Btn label={str(s, "primaryLabel")} href={str(s, "primaryHref")} variant={bgClass.includes("bg-flame") ? "primary" : "accent"} dark={lightText} />
        <Btn label={str(s, "secondaryLabel")} href={str(s, "secondaryHref")} variant="ghost" dark={lightText} />
      </div>
    </div>
  );

  return (
    <section className={cn("relative flex items-center overflow-hidden", bgClass, lightText ? "text-white" : "text-ink", HERO_H[str(s, "height", "large")] ?? HERO_H.large)}>
      {media === "image" && (image || mobile) && (
        <picture className="absolute inset-0">
          {mobile && image && <source media="(max-width: 767px)" srcSet={mobile} />}
          <Media src={image || mobile} className="size-full object-cover" priority={first} />
        </picture>
      )}
      {media === "video" && video && (
        <video className="absolute inset-0 size-full object-cover" autoPlay muted loop playsInline preload="metadata" poster={poster || mobile || undefined}>
          <source src={video} type="video/mp4" />
        </video>
      )}
      {hasBackdrop && overlay > 0 && (
        <div className="absolute inset-0" style={{ background: lightText ? `rgba(0,0,0,${overlay})` : `rgba(255,255,255,${overlay})` }} />
      )}
      {media === "products" && bgClass === "bg-ink" && <div className="absolute -right-32 -top-32 size-[480px] rounded-full bg-flame/25 blur-3xl" aria-hidden />}
      <div className={cn("container-x relative", media === "products" && products.length > 0 && "grid gap-10 lg:grid-cols-2 lg:items-center")}>
        {copy}
        {media === "products" && products.length > 0 && (
          <div className="grid grid-cols-2 gap-4">
            {products.slice(0, 2).map((p, i) => (
              <div key={p.id} className={cn(lightText && "[&_p]:text-white [&_span.text-muted]:text-white/50", i === 1 && "translate-y-10")}>
                <ProductCard product={p} available={availability[p.id]} priority={first} />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

// ----------------------------------------------------------------- features
const ICONS: Record<string, LucideIcon> = {
  truck: Truck, wallet: Wallet, eye: Eye, ruler: Ruler, refresh: RefreshCw, shield: ShieldCheck, star: Star,
  heart: Heart, sparkles: Sparkles, gift: Gift, clock: Clock, phone: Phone, tag: Tag, leaf: Leaf,
};

function Features({ s }: { s: S }) {
  const items = list(s, "items");
  const bg = str(s, "background", "white");
  const dark = isDark(bg);
  return (
    <section className={cn("border-b border-line", BG[bg])}>
      <div className={cn("container-x grid grid-cols-2 gap-6 py-10", items.length >= 4 ? "lg:grid-cols-4" : items.length === 3 ? "lg:grid-cols-3" : "")}>
        {items.map((it, i) => {
          const Icon = ICONS[str(it, "icon")] ?? Star;
          return (
            <div key={i} className="flex gap-3">
              <Icon className={cn("mt-0.5 size-5 shrink-0", bg === "accent" ? "text-white" : "text-flame")} />
              <div>
                <p className="text-sm font-semibold">{str(it, "title")}</p>
                <p className={cn("text-xs", dark ? "text-white/70" : "text-muted")}>{str(it, "text")}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ----------------------------------------------------------------- products
const COLS: Record<number, string> = { 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-3 lg:grid-cols-4", 5: "md:grid-cols-3 lg:grid-cols-5" };

async function ProductGrid({ s }: { s: S }) {
  const source = str(s, "source", "new");
  const limit = Math.min(Math.max(num(s, "limit", 8), 1), 24);
  const opts = source === "featured" ? { featured: true, limit }
    : source === "collection" && str(s, "collection") ? { collection: str(s, "collection"), limit }
    : source === "category" && str(s, "category") ? { category: str(s, "category"), limit }
    : { sort: "new" as const, limit };
  let [products, availability] = await Promise.all([getProducts(opts), getCatalogAvailability()]);
  if (!products.length && source === "featured") products = await getProducts({ sort: "new", limit });
  const viewAll = source === "collection" ? `/shop?collection=${str(s, "collection")}` : source === "category" ? `/shop?category=${str(s, "category")}` : source === "new" ? "/shop?sort=new" : "/shop";
  return (
    <section className="container-x py-16">
      {(str(s, "heading") || str(s, "eyebrow")) && (
        <div className="mb-8 flex items-end justify-between gap-4">
          <div>
            {str(s, "eyebrow") && <p className="eyebrow">{str(s, "eyebrow")}</p>}
            {str(s, "heading") && <h2 className="h-display mt-2 text-3xl sm:text-4xl"><Accent text={str(s, "heading")} /></h2>}
          </div>
          {s.showViewAll !== false && <Link href={viewAll} className="shrink-0 text-sm font-semibold underline-offset-4 hover:underline">View all</Link>}
        </div>
      )}
      {products.length ? (
        <div className={cn("grid grid-cols-2 gap-x-4 gap-y-10", COLS[num(s, "columns", 4)] ?? COLS[4])}>
          {products.map((p) => <ProductCard key={p.id} product={p} available={availability[p.id]} />)}
        </div>
      ) : (
        <div className="card p-10 text-center text-muted">Products will appear here once they are published in the admin.</div>
      )}
    </section>
  );
}

async function Collections({ s }: { s: S }) {
  const collections = (await getCollections()).slice(0, num(s, "limit", 6));
  if (!collections.length) return null;
  return (
    <section className="container-x py-16">
      {str(s, "heading") && <h2 className="h-display mb-8 text-3xl sm:text-4xl"><Accent text={str(s, "heading")} /></h2>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {collections.map((c, i) => (
          <Link key={c.id} href={`/shop?collection=${c.slug}`}
            className={cn("group card relative flex min-h-64 flex-col justify-end overflow-hidden p-6",
              c.image_url ? "text-white" : ["bg-ink text-white", "bg-flame text-white", "bg-paper", "bg-navy text-white", "bg-olive text-white", "bg-paper"][i % 6])}>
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
  );
}

// ----------------------------------------------------------------- content
function ImageText({ s }: { s: S }) {
  const bg = str(s, "background", "soft");
  const dark = isDark(bg);
  const img = str(s, "imageUrl");
  return (
    <section className="container-x py-8">
      <div className={cn("card grid overflow-hidden lg:grid-cols-2", BG[bg] || "bg-paper")}>
        <div className={cn("flex flex-col justify-center space-y-5 p-10 lg:p-16", str(s, "imageSide") === "left" && "lg:order-2")}>
          {str(s, "eyebrow") && <p className={cn("eyebrow flex items-center gap-2", bg === "accent" && "text-white")}>{str(s, "eyebrow")}</p>}
          <h2 className="h-display text-4xl"><Accent text={str(s, "heading")} /></h2>
          {str(s, "text") && <p className={cn("max-w-md whitespace-pre-line", dark ? "text-white/75" : "text-muted")}>{str(s, "text")}</p>}
          {str(s, "buttonLabel") && <div><Btn label={str(s, "buttonLabel")} href={str(s, "buttonHref")} variant={dark ? "primary" : "primary"} dark={dark} /></div>}
        </div>
        <div className="relative min-h-72 bg-ink/5">
          {img ? <Media src={img} alt={str(s, "heading")} className="absolute inset-0 size-full object-cover" />
            : <div className="flex size-full items-center justify-center p-10 text-sm text-muted">Add an image in the designer</div>}
        </div>
      </div>
    </section>
  );
}

function Banner({ s }: { s: S }) {
  const img = str(s, "imageUrl");
  const bg = str(s, "background", "accent");
  const light = img ? true : isDark(bg);
  const center = str(s, "align", "center") === "center";
  return (
    <section className="container-x py-8">
      <div className={cn("card relative overflow-hidden px-8 py-16 sm:px-14", img ? "bg-ink text-white" : BG[bg] || "bg-paper", center && "text-center")}>
        {img && <Media src={img} className="absolute inset-0 size-full object-cover" />}
        {img && <div className="absolute inset-0" style={{ background: `rgba(0,0,0,${num(s, "overlay", 40) / 100})` }} />}
        <div className={cn("relative space-y-4", center ? "mx-auto max-w-2xl" : "max-w-xl")}>
          <h2 className="h-display text-4xl sm:text-5xl"><Accent text={str(s, "heading")} accentClass={bg === "accent" && !img ? "text-ink" : "text-flame"} /></h2>
          {str(s, "text") && <p className={cn("whitespace-pre-line text-lg", light ? "text-white/80" : "text-muted")}>{str(s, "text")}</p>}
          {str(s, "buttonLabel") && <div className={cn("pt-2", center && "flex justify-center")}>
            <Btn label={str(s, "buttonLabel")} href={str(s, "buttonHref")} variant={bg === "accent" && !img ? "primary" : "accent"} dark={light} /></div>}
        </div>
      </div>
    </section>
  );
}

/** Tiny, safe markdown: paragraphs, **bold**, [links](/url) and "- " bullets. */
function inline(text: string, key: string) {
  const out: React.ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\))/g;
  let last = 0; let m: RegExpExecArray | null; let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) out.push(<strong key={`${key}-${i++}`}>{tok.slice(2, -2)}</strong>);
    else {
      const [, label, href] = tok.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/)!;
      const safe = /^(\/|https?:\/\/|mailto:|tel:)/.test(href) ? href : "#";
      out.push(<a key={`${key}-${i++}`} href={safe} className="underline underline-offset-4">{label}</a>);
    }
    last = m.index + tok.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

export function Prose({ text, muted }: { text: string; muted?: boolean }) {
  const blocks = text.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  return (
    <div className={cn("space-y-4 leading-relaxed", muted && "opacity-80")}>
      {blocks.map((b, bi) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
          return <ul key={bi} className="list-disc space-y-1 pl-5">{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*[-•]\s+/, ""), `${bi}-${li}`)}</li>)}</ul>;
        }
        return <p key={bi}>{lines.map((l, li) => <span key={li}>{li > 0 && <br />}{inline(l, `${bi}-${li}`)}</span>)}</p>;
      })}
    </div>
  );
}

function RichText({ s }: { s: S }) {
  const bg = str(s, "background", "white");
  const center = str(s, "align") === "center";
  return (
    <section className={cn(BG[bg], bg !== "white" ? "py-16" : "py-12")}>
      <div className={cn("container-x", str(s, "width", "narrow") === "narrow" && "max-w-3xl", center && "text-center")}>
        {str(s, "eyebrow") && <p className="eyebrow mb-2">{str(s, "eyebrow")}</p>}
        {str(s, "heading") && <h2 className="h-display mb-6 text-3xl sm:text-4xl"><Accent text={str(s, "heading")} /></h2>}
        <Prose text={str(s, "text")} muted={!isDark(bg)} />
      </div>
    </section>
  );
}

function youtubeId(url: string) {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
  return m?.[1] ?? null;
}

function VideoSection({ s }: { s: S }) {
  const url = str(s, "videoUrl");
  const yt = youtubeId(url);
  const bg = str(s, "background", "white");
  return (
    <section className={cn("py-16", BG[bg])}>
      <div className="container-x">
        {(str(s, "heading") || str(s, "text")) && (
          <div className="mx-auto mb-8 max-w-2xl text-center">
            {str(s, "heading") && <h2 className="h-display text-3xl sm:text-4xl"><Accent text={str(s, "heading")} /></h2>}
            {str(s, "text") && <p className={cn("mt-3", isDark(bg) ? "text-white/75" : "text-muted")}>{str(s, "text")}</p>}
          </div>
        )}
        <div className="card relative mx-auto aspect-video max-w-5xl overflow-hidden bg-ink">
          {yt ? (
            <iframe src={`https://www.youtube-nocookie.com/embed/${yt}`} title={str(s, "heading") || "Video"} className="absolute inset-0 size-full"
              allow="accelerometer; encrypted-media; gyroscope; picture-in-picture" allowFullScreen loading="lazy" />
          ) : url ? (
            <video className="absolute inset-0 size-full object-cover" poster={str(s, "posterUrl") || undefined} preload="metadata" playsInline
              {...(s.autoplay ? { autoPlay: true, muted: true, loop: true } : { controls: true })}>
              <source src={url} type="video/mp4" />
            </video>
          ) : <div className="flex size-full items-center justify-center text-sm text-white/50">Add a video in the designer</div>}
        </div>
      </div>
    </section>
  );
}

function Testimonials({ s }: { s: S }) {
  const bg = str(s, "background", "soft");
  const dark = isDark(bg);
  return (
    <section className={cn("py-16", BG[bg])}>
      <div className="container-x">
        {str(s, "heading") && <h2 className="h-display mb-10 text-center text-3xl sm:text-4xl"><Accent text={str(s, "heading")} /></h2>}
        <div className="grid gap-4 md:grid-cols-3">
          {list(s, "items").map((it, i) => (
            <figure key={i} className={cn("card p-6", dark ? "bg-white/10" : "bg-white")}>
              <div className="mb-3 flex gap-0.5 text-flame">{Array.from({ length: 5 }, (_, k) => <Star key={k} className="size-4 fill-current" />)}</div>
              <blockquote className="text-sm leading-relaxed">“{str(it, "quote")}”</blockquote>
              <figcaption className={cn("mt-4 text-sm font-semibold")}>{str(it, "name")}
                {str(it, "detail") && <span className={cn("font-normal", dark ? "text-white/60" : "text-muted")}> · {str(it, "detail")}</span>}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}

function Faq({ s }: { s: S }) {
  const bg = str(s, "background", "white");
  return (
    <section className={cn("py-16", BG[bg])}>
      <div className="container-x max-w-3xl">
        {str(s, "heading") && <h2 className="h-display mb-8 text-3xl sm:text-4xl"><Accent text={str(s, "heading")} /></h2>}
        <div className={cn("divide-y", isDark(bg) ? "divide-white/15" : "divide-line")}>
          {list(s, "items").map((it, i) => (
            <details key={i} className="group py-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold">
                {str(it, "question")}<span className="text-xl transition group-open:rotate-45">+</span>
              </summary>
              <div className={cn("pt-3 text-sm", isDark(bg) ? "text-white/75" : "text-muted")}><Prose text={str(it, "answer")} /></div>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Spacer({ s }: { s: S }) {
  const h = { small: "h-6", medium: "h-14", large: "h-24" }[str(s, "size", "medium")] ?? "h-14";
  return <div className={cn("container-x flex items-center", h)} aria-hidden>{s.divider === true && <hr className="w-full border-line" />}</div>;
}

// ----------------------------------------------------------------- renderer
export async function SectionRenderer({ sections }: { sections: Section[] }) {
  return (
    <>
      {sections.map((sec, i) => {
        const s = (sec.settings ?? {}) as S;
        const key = sec.id || `${sec.type}-${i}`;
        switch (sec.type) {
          case "hero": return <Hero key={key} s={s} first={i === 0} />;
          case "features": return <Features key={key} s={s} />;
          case "product_grid": return <ProductGrid key={key} s={s} />;
          case "collections": return <Collections key={key} s={s} />;
          case "image_text": return <ImageText key={key} s={s} />;
          case "banner": return <Banner key={key} s={s} />;
          case "rich_text": return <RichText key={key} s={s} />;
          case "video": return <VideoSection key={key} s={s} />;
          case "testimonials": return <Testimonials key={key} s={s} />;
          case "faq": return <Faq key={key} s={s} />;
          case "spacer": return <Spacer key={key} s={s} />;
          default: return null;
        }
      })}
    </>
  );
}
