import { cache } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight, Clock, Eye, Gift, Heart, Leaf, Mail, MessageCircle, Phone, RefreshCw, Ruler, ShieldCheck, Sparkles, Star, Tag, Truck, Wallet,
  type LucideIcon,
} from "lucide-react";
import { ProductCard } from "@/components/product-card";
import { getCatalogAvailability, getCollections, getDeliveryZones, getProductBySlug, getProducts, getStoreSettings } from "@/lib/catalog";
import { ContactForm } from "./contact-form";
import { formatGHS } from "@/lib/money";
import type { SectionStyle } from "@/lib/site-sections";
import { TrackForm } from "@/app/(shop)/track/track-form";
import { Carousel, Countdown, NewsletterForm, Reveal, Tabs } from "./client-widgets";
import type { Section } from "@/lib/site-types";
import { DEPT_LABEL, type Dept } from "@/lib/department";

/** Department for this render (women/men pages): product sections show only that department. */
const deptStore = cache(() => ({ dept: null as Dept | null }));
const dept = () => deptStore().dept;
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
    [products, availability] = await Promise.all([getProducts({ featured: true, limit: 2, dept: dept() }), getCatalogAvailability()]);
    if (!products.length) products = await getProducts({ sort: "new", limit: 2, dept: dept() });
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
  let [products, availability] = await Promise.all([getProducts({ ...opts, dept: dept() }), getCatalogAvailability()]);
  if (!products.length && source === "featured") products = await getProducts({ sort: "new", limit, dept: dept() });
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
  const collections = (await getCollections(dept())).slice(0, num(s, "limit", 6));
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
            <p className="h-display relative text-2xl">{c.name.replace(/^(KOTARE|INKOT) /, "")}</p>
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
  const re = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|\[[^\]]+\]\([^)\s]+\)|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/g;
  let last = 0; let m: RegExpExecArray | null; let i = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const tok = m[0];
    if (tok.startsWith("**")) out.push(<strong key={`${key}-${i++}`}>{tok.slice(2, -2)}</strong>);
    else if (tok.startsWith("*")) out.push(<em key={`${key}-${i++}`}>{tok.slice(1, -1)}</em>);
    else if (!tok.startsWith("[")) out.push(<a key={`${key}-${i++}`} href={`mailto:${tok}`} className="underline underline-offset-4">{tok}</a>);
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
        if (lines.length === 1 && /^#{2,3}\s+/.test(lines[0])) {
          return <h3 key={bi} className="!mt-8 font-display text-lg font-bold opacity-100">{inline(lines[0].replace(/^#{2,3}\s+/, ""), `${bi}`)}</h3>;
        }
        if (/^\d+[.)]\s+/.test(lines[0]) && lines.every((l) => /^\s*\d+[.)]\s+/.test(l))) {
          return <ol key={bi} className="list-decimal space-y-1 pl-5">{lines.map((l, li) => <li key={li}>{inline(l.replace(/^\s*\d+[.)]\s+/, ""), `${bi}-${li}`)}</li>)}</ol>;
        }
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


// ----------------------------------------------------------------- more sections
function productOpts(s: S, limit: number) {
  const source = str(s, "source", "new");
  return source === "featured" ? { featured: true, limit }
    : source === "collection" && str(s, "collection") ? { collection: str(s, "collection"), limit }
    : source === "category" && str(s, "category") ? { category: str(s, "category"), limit }
    : { sort: "new" as const, limit };
}

function Heading({ s, center, viewAll }: { s: S; center?: boolean; viewAll?: string | null }) {
  if (!str(s, "heading") && !str(s, "eyebrow")) return null;
  return (
    <div className={cn("mb-8 flex items-end justify-between gap-4", center && "justify-center text-center")}>
      <div>
        {str(s, "eyebrow") && <p className="eyebrow">{str(s, "eyebrow")}</p>}
        {str(s, "heading") && <h2 className="h-display mt-2 text-3xl sm:text-4xl"><Accent text={str(s, "heading")} /></h2>}
      </div>
      {viewAll && <Link href={viewAll} className="shrink-0 text-sm font-semibold underline-offset-4 hover:underline">View all</Link>}
    </div>
  );
}

async function ProductCarousel({ s }: { s: S }) {
  const limit = Math.min(Math.max(num(s, "limit", 10), 3), 24);
  let [products, availability] = await Promise.all([getProducts({ ...productOpts(s, limit), dept: dept() }), getCatalogAvailability()]);
  if (!products.length && str(s, "source") === "featured") products = await getProducts({ sort: "new", limit, dept: dept() });
  const src = str(s, "source", "new");
  const viewAll = s.showViewAll === false ? null : src === "collection" ? `/shop?collection=${str(s, "collection")}` : src === "category" ? `/shop?category=${str(s, "category")}` : "/shop";
  return (
    <section className="container-x py-16">
      <Heading s={s} viewAll={viewAll} />
      {products.length ? (
        <Carousel>
          {products.map((p) => <div key={p.id} className="w-[46%] shrink-0 snap-start sm:w-[31%] lg:w-[23%]"><ProductCard product={p} available={availability[p.id]} /></div>)}
        </Carousel>
      ) : <div className="card p-10 text-center text-muted">Products will appear here once they are published.</div>}
    </section>
  );
}

async function CollectionTabs({ s }: { s: S }) {
  const all = await getCollections(dept());
  const picked = list(s, "collections").map((it) => ({ slug: str(it, "collection"), label: str(it, "label") })).filter((x) => x.slug);
  const tabs = (picked.length ? picked : all.slice(0, 4).map((c) => ({ slug: c.slug, label: "" })))
    .map((t) => ({ ...t, label: t.label || all.find((c) => c.slug === t.slug)?.name.replace(/^(KOTARE|INKOT) /, "") || t.slug }));
  if (!tabs.length) return null;
  const limit = Math.min(Math.max(num(s, "limit", 8), 2), 16);
  const [lists, availability] = await Promise.all([Promise.all(tabs.map((t) => getProducts({ collection: t.slug, limit, dept: dept() }))), getCatalogAvailability()]);
  return (
    <section className="container-x py-16">
      {str(s, "heading") && <h2 className="h-display mb-6 text-center text-3xl sm:text-4xl"><Accent text={str(s, "heading")} /></h2>}
      <div className="[&_[role=tablist]]:justify-center">
        <Tabs labels={tabs.map((t) => t.label)} panels={lists.map((ps, i) => (
          <div key={i}>
            {ps.length ? <div className="grid grid-cols-2 gap-x-4 gap-y-10 md:grid-cols-3 lg:grid-cols-4">{ps.map((p) => <ProductCard key={p.id} product={p} available={availability[p.id]} />)}</div>
              : <p className="py-10 text-center text-muted">No products in this collection yet.</p>}
            <div className="mt-8 text-center"><Link href={`/shop?collection=${tabs[i].slug}`} className="btn-outline">Shop {tabs[i].label}</Link></div>
          </div>
        ))} />
      </div>
    </section>
  );
}

async function FeaturedProduct({ s }: { s: S }) {
  const slug = str(s, "product");
  const p = slug ? await getProductBySlug(slug) : (await getProducts({ featured: true, limit: 1, dept: dept() }))[0] ?? null;
  const bg = str(s, "background", "soft");
  const dark = isDark(bg);
  if (!p) return <section className="container-x py-8"><div className="card p-10 text-center text-muted">Choose a product in the designer.</div></section>;
  const imgs = p.product_media.filter((m) => m.kind === "image");
  const price = p.price_pesewas;
  const compare = p.compare_at_pesewas;
  return (
    <section className="container-x py-8">
      <div className={cn("card grid overflow-hidden lg:grid-cols-2", BG[bg] || "bg-paper")}>
        <div className={cn("relative grid min-h-80 grid-cols-2 gap-1 bg-ink/5", str(s, "imageSide") === "right" && "lg:order-2")}>
          {imgs.slice(0, 2).map((m, i) => <Media key={m.id} src={m.url} alt={m.alt ?? p.name} className={cn("size-full object-cover", imgs.length === 1 && "col-span-2", i === 0 && imgs.length > 1 && "")} />)}
          {imgs.length === 0 && <div className="col-span-2" />}
        </div>
        <div className="flex flex-col justify-center space-y-4 p-10 lg:p-14">
          {str(s, "eyebrow") && <p className={cn("eyebrow", bg === "accent" && "text-white")}>{str(s, "eyebrow")}</p>}
          <h2 className="h-display text-4xl"><Accent text={str(s, "heading") || p.name} /></h2>
          <p className="text-2xl font-bold">{formatGHS(price)}{compare && compare > price && <span className={cn("ml-2 text-base font-normal line-through", dark ? "text-white/50" : "text-muted")}>{formatGHS(compare)}</span>}</p>
          {(str(s, "text") || p.description) && <p className={cn("max-w-md whitespace-pre-line", dark ? "text-white/75" : "text-muted")}>{(str(s, "text") || p.description || "").slice(0, 400)}</p>}
          <div><Btn label={str(s, "buttonLabel") || "Shop now"} href={`/product/${p.slug}`} variant={dark ? "primary" : "accent"} dark={dark} /></div>
        </div>
      </div>
    </section>
  );
}

const RATIO: Record<string, string> = { portrait: "aspect-[4/5]", square: "aspect-square", landscape: "aspect-[16/10]" };
const GCOLS: Record<number, string> = { 2: "sm:grid-cols-2", 3: "sm:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4", 5: "sm:grid-cols-3 lg:grid-cols-5" };

function Gallery({ s }: { s: S }) {
  const items = list(s, "items").filter((it) => str(it, "imageUrl"));
  return (
    <section className="container-x py-16">
      <Heading s={s} center />
      {items.length ? (
        <div className={cn("grid grid-cols-2 gap-3", GCOLS[num(s, "columns", 3)] ?? GCOLS[3])}>
          {items.map((it, i) => {
            const inner = (
              <figure className={cn("group relative overflow-hidden rounded-[var(--card-radius,1rem)] bg-paper", RATIO[str(s, "ratio", "portrait")])}>
                <Media src={str(it, "imageUrl")} alt={str(it, "caption")} className="size-full object-cover transition duration-500 group-hover:scale-105" />
                {str(it, "caption") && <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink/70 to-transparent p-3 pt-10 text-sm font-semibold text-white">{str(it, "caption")}</figcaption>}
              </figure>
            );
            return str(it, "href") ? <Link key={i} href={str(it, "href")}>{inner}</Link> : <div key={i}>{inner}</div>;
          })}
        </div>
      ) : <div className="card p-10 text-center text-muted">Add images in the designer.</div>}
    </section>
  );
}

function Columns({ s }: { s: S }) {
  const items = list(s, "items");
  const bg = str(s, "background", "white");
  const dark = isDark(bg);
  const center = str(s, "align", "center") === "center";
  const cols = { 1: "", 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" }[Math.min(items.length, 4) as 1 | 2 | 3 | 4] ?? "";
  return (
    <section className={cn("py-16", BG[bg])}>
      <div className="container-x">
        {str(s, "heading") && <h2 className={cn("h-display mb-10 text-3xl sm:text-4xl", center && "text-center")}><Accent text={str(s, "heading")} /></h2>}
        <div className={cn("grid gap-8", cols)}>
          {items.map((it, i) => {
            const Icon = ICONS[str(it, "icon")] ?? Star;
            return (
              <div key={i} className={cn("space-y-3", center && "text-center")}>
                {str(it, "imageUrl")
                  ? <Media src={str(it, "imageUrl")} alt={str(it, "title")} className="aspect-[16/10] w-full rounded-[var(--card-radius,1rem)] object-cover" />
                  : <span className={cn("inline-flex size-12 items-center justify-center rounded-full", dark ? "bg-white/10" : "bg-flame/10")}><Icon className={cn("size-6", bg === "accent" ? "text-white" : "text-flame")} /></span>}
                <p className="text-lg font-bold">{str(it, "title")}</p>
                {str(it, "text") && <p className={cn("text-sm", dark ? "text-white/75" : "text-muted")}>{str(it, "text")}</p>}
                {str(it, "linkLabel") && <Link href={str(it, "href") || "#"} className="inline-flex items-center gap-1 text-sm font-semibold underline-offset-4 hover:underline">{str(it, "linkLabel")}<ArrowRight className="size-3.5" /></Link>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function CountdownSection({ s }: { s: S }) {
  const bg = str(s, "background", "primary");
  const dark = isDark(bg);
  return (
    <section className="container-x py-8">
      <div className={cn("card px-6 py-14 text-center", BG[bg] || "bg-paper")}>
        <div className="mx-auto max-w-2xl space-y-5">
          {str(s, "heading") && <h2 className="h-display text-3xl sm:text-5xl"><Accent text={str(s, "heading")} accentClass={bg === "accent" ? "text-ink" : "text-flame"} /></h2>}
          {str(s, "text") && <p className={dark ? "text-white/75" : "text-muted"}>{str(s, "text")}</p>}
          <Countdown endsAt={str(s, "endsAt")} endedText={str(s, "endedText", "It's live!")} dark={dark} />
          {str(s, "buttonLabel") && <div className="flex justify-center pt-2"><Btn label={str(s, "buttonLabel")} href={str(s, "buttonHref")} variant={bg === "accent" ? "primary" : "accent"} dark={dark} /></div>}
        </div>
      </div>
    </section>
  );
}

function Newsletter({ s, id }: { s: S; id: string }) {
  const bg = str(s, "background", "soft");
  const dark = isDark(bg);
  return (
    <section className={cn("py-16", BG[bg])}>
      <div className="container-x max-w-2xl space-y-4 text-center">
        {str(s, "heading") && <h2 className="h-display text-3xl sm:text-4xl"><Accent text={str(s, "heading")} /></h2>}
        {str(s, "text") && <p className={dark ? "text-white/75" : "text-muted"}>{str(s, "text")}</p>}
        <div className="relative pt-2"><NewsletterForm collect={str(s, "collect", "email")} buttonLabel={str(s, "buttonLabel", "Join")} successText={str(s, "successText", "You're on the list!")} source={`section:${id}`} dark={dark} /></div>
      </div>
    </section>
  );
}

function Logos({ s }: { s: S }) {
  const items = list(s, "items").filter((it) => str(it, "imageUrl"));
  return (
    <section className="container-x py-12">
      {str(s, "heading") && <p className="mb-6 text-center text-xs font-semibold uppercase tracking-widest text-muted">{str(s, "heading")}</p>}
      {items.length ? (
        <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-6">
          {items.map((it, i) => {
            const img = <Media src={str(it, "imageUrl")} alt={str(it, "name")} className={cn("h-8 w-auto max-w-[140px] object-contain sm:h-10", s.grayscale !== false && "opacity-60 grayscale transition hover:opacity-100 hover:grayscale-0")} />;
            return str(it, "href") ? <a key={i} href={str(it, "href")} target="_blank" rel="noreferrer">{img}</a> : <span key={i}>{img}</span>;
          })}
        </div>
      ) : <p className="text-center text-sm text-muted">Add logos in the designer.</p>}
    </section>
  );
}

function OrderTracking({ s }: { s: S }) {
  const bg = str(s, "background", "primary");
  const dark = isDark(bg);
  return (
    <section className="container-x py-8">
      <div className={cn("card grid gap-8 p-8 md:grid-cols-2 md:items-center md:p-12", BG[bg] || "bg-paper")}>
        <div>
          <h2 className="h-display text-3xl sm:text-4xl"><Accent text={str(s, "heading", "Track your order")} accentClass={bg === "accent" ? "text-ink" : "text-flame"} /></h2>
          {str(s, "text") && <p className={cn("mt-3", dark ? "text-white/75" : "text-muted")}>{str(s, "text")}</p>}
        </div>
        <TrackForm compact dark={dark} />
      </div>
    </section>
  );
}


// ----------------------------------------------------------------- contact
function waLink(n: string) {
  const d = n.replace(/\D/g, "");
  if (d.length < 9) return null;
  return `https://wa.me/${d.startsWith("0") ? "233" + d.slice(1) : d}`;
}

function ContactSection({ s }: { s: S }) {
  const whatsapp = str(s, "whatsapp"), phone = str(s, "phone"), email = str(s, "email"), hours = str(s, "hours");
  const wa = waLink(whatsapp);
  const cards = [
    whatsapp || phone ? { icon: MessageCircle, title: "WhatsApp & phone", text: "Fastest for sizing, orders and delivery questions.",
      lines: [whatsapp && { label: whatsapp, href: wa }, phone && phone !== whatsapp && { label: phone, href: `tel:${phone.replace(/[^\d+]/g, "")}` }] } : null,
    email ? { icon: Mail, title: "Email", text: "For orders, returns, refunds and business enquiries.", lines: [{ label: email, href: `mailto:${email}` }] } : null,
    hours ? { icon: Clock, title: "Opening hours", text: str(s, "hoursNote", "We reply to messages within these hours."), lines: [{ label: hours, href: null }] } : null,
  ].filter(Boolean) as { icon: LucideIcon; title: string; text: string; lines: ({ label: string; href: string | null } | false | "")[] }[];
  return (
    <section className="container-x py-14">
      <div className="max-w-2xl">
        {str(s, "eyebrow") && <p className="eyebrow mb-2">{str(s, "eyebrow")}</p>}
        {str(s, "heading") && <h1 className="h-display text-4xl sm:text-5xl"><Accent text={str(s, "heading")} /></h1>}
        {str(s, "text") && <p className="mt-4 text-muted">{str(s, "text")}</p>}
      </div>
      <div className="mt-10 grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="space-y-4">
          {cards.map((c) => (
            <div key={c.title} className="card flex gap-4 bg-paper p-5">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-flame/10 text-flame"><c.icon className="size-5" aria-hidden /></span>
              <div className="min-w-0">
                <p className="font-semibold">{c.title}</p>
                <p className="mt-0.5 text-sm text-muted">{c.text}</p>
                {c.lines.filter(Boolean).map((l) => l && (
                  <p key={l.label} className="mt-2 break-words font-semibold">{l.href ? <a href={l.href} className="underline decoration-flame/40 underline-offset-4 hover:decoration-flame" target={l.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{l.label}</a> : l.label}</p>
                ))}
              </div>
            </div>
          ))}
          {str(s, "note") && <div className="rounded-2xl border border-line p-5 text-sm text-muted"><Prose text={str(s, "note")} /></div>}
        </div>
        {s.showForm !== false && (
          <div className="card border border-line p-6 sm:p-8">
            <h2 className="font-display text-2xl font-bold">{str(s, "formHeading", "Send us a message")}</h2>
            {str(s, "formText") && <p className="mt-1 text-sm text-muted">{str(s, "formText")}</p>}
            <div className="mt-6"><ContactForm buttonLabel={str(s, "buttonLabel", "Send message")} successText={str(s, "successText", "Thanks! We'll get back to you soon.")} /></div>
          </div>
        )}
      </div>
    </section>
  );
}

// ----------------------------------------------------------------- delivery rates (live from delivery zones)
async function DeliveryRates({ s }: { s: S }) {
  const [zones, settings] = await Promise.all([getDeliveryZones(), getStoreSettings()]);
  return (
    <section className="py-10">
      <div className="container-x max-w-3xl">
        {str(s, "heading") && <h2 className="h-display mb-4 text-2xl sm:text-3xl"><Accent text={str(s, "heading")} /></h2>}
        {str(s, "text") && <div className="mb-6"><Prose text={str(s, "text")} muted /></div>}
        <div className="overflow-x-auto rounded-2xl border border-line">
          <table className="w-full min-w-[480px] text-left text-sm">
            <thead className="bg-paper"><tr><th className="px-4 py-3 font-semibold">Area</th><th className="px-4 py-3 font-semibold">Delivery fee</th><th className="px-4 py-3 font-semibold">Usually arrives</th></tr></thead>
            <tbody className="divide-y divide-line">
              {zones.map((z) => (
                <tr key={z.id}>
                  <td className="px-4 py-3"><span className="font-semibold">{z.name}</span>{z.description && <span className="block text-xs text-muted">{z.description}</span>}</td>
                  <td className="px-4 py-3">{formatGHS(z.fee_pesewas)}</td>
                  <td className="px-4 py-3">{z.eta_min_days === z.eta_max_days ? z.eta_min_days : `${z.eta_min_days}–${z.eta_max_days}`} working days</td>
                </tr>
              ))}
              {!zones.length && <tr><td colSpan={3} className="px-4 py-6 text-center text-muted">Delivery prices are shown at checkout.</td></tr>}
            </tbody>
          </table>
        </div>
        <ul className="mt-4 space-y-1 text-sm text-muted">
          {settings.free_delivery_threshold_pesewas != null && <li>Free delivery on orders over <b className="text-ink">{formatGHS(settings.free_delivery_threshold_pesewas)}</b>.</li>}
          {settings.pickup_enabled && <li>Prefer to collect? Choose <b className="text-ink">pickup</b> at checkout: it&apos;s free.</li>}
          {settings.cod_enabled && <li>Pay on delivery is available{settings.cod_max_pesewas != null ? <> for orders up to <b className="text-ink">{formatGHS(settings.cod_max_pesewas)}</b></> : null}.</li>}
        </ul>
      </div>
    </section>
  );
}

// ----------------------------------------------------------------- departments (home page chooser)
const DEPT_H: Record<string, string> = { medium: "min-h-[360px] md:min-h-[480px]", large: "min-h-[420px] md:min-h-[620px]", full: "min-h-[50svh] md:min-h-[calc(100svh-7rem)]" };

function Departments({ s }: { s: S }) {
  const overlay = Math.min(num(s, "overlay", 35), 85) / 100;
  const sides: { key: Dept; label: string; text: string; image: string }[] = [
    { key: "women", label: str(s, "womenLabel", "Women"), text: str(s, "womenText"), image: str(s, "womenImage") },
    { key: "men", label: str(s, "menLabel", "Men"), text: str(s, "menText"), image: str(s, "menImage") },
  ];
  return (
    <section className="bg-ink">
      {str(s, "heading") && <h2 className="h-display py-6 text-center text-2xl text-white sm:text-3xl"><Accent text={str(s, "heading")} /></h2>}
      <div className="grid gap-1 md:grid-cols-2">
        {sides.map((d, i) => (
          <Link key={d.key} href={`/${d.key}`} aria-label={`Shop ${DEPT_LABEL[d.key]}`}
            className={cn("group relative flex items-end overflow-hidden bg-ink text-white", DEPT_H[str(s, "height", "large")] ?? DEPT_H.large)}>
            {d.image ? <Media src={d.image} alt="" className="absolute inset-0 size-full object-cover transition duration-700 group-hover:scale-105" priority={i === 0} />
              : <div className={cn("absolute inset-0", i === 0 ? "bg-flame/80" : "bg-ink-soft")} />}
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" style={{ opacity: 0.6 + overlay }} />
            <div className="relative w-full p-8 sm:p-12">
              <p className="h-display text-5xl sm:text-7xl">{d.label}</p>
              {d.text && <p className="mt-2 max-w-sm text-white/80">{d.text}</p>}
              <span className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-bold text-ink transition group-hover:bg-flame group-hover:text-white">
                Shop {d.label.toLowerCase()} <ArrowRight className="size-4" /></span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}

// ----------------------------------------------------------------- style wrapper
const PAD: Record<string, string> = { none: "0", s: "1rem", m: "2.5rem", l: "4rem", xl: "6rem" };

function Styled({ sec, edit, children }: { sec: Section; edit?: boolean; children: React.ReactNode }) {
  const st = ((sec.settings ?? {}) as { _style?: SectionStyle })._style ?? {};
  const hex = (v?: string) => (v && /^#[0-9a-f]{6}$/i.test(v) ? v : undefined);
  const style: React.CSSProperties = {
    backgroundColor: hex(st.bgColor), color: hex(st.textColor),
    paddingTop: st.padTop ? PAD[st.padTop] : undefined, paddingBottom: st.padBottom ? PAD[st.padBottom] : undefined,
  };
  const anchor = st.anchor?.toLowerCase().replace(/[^a-z0-9-]/g, "-").slice(0, 40) || undefined;
  const content = st.animate === "fade" || st.animate === "rise" ? <Reveal kind={st.animate}>{children}</Reveal> : children;
  return (
    <div id={anchor} data-section-id={edit ? sec.id : undefined} data-section-type={edit ? sec.type : undefined}
      className={cn("scroll-mt-24", st.hideMobile && (edit ? "max-md:opacity-30" : "max-md:hidden"), st.hideDesktop && (edit ? "md:opacity-30" : "md:hidden"),
        (st.padTop || st.padBottom) && "[&>section]:!py-0 [&>div>section]:!py-0", hex(st.textColor) && "[&_.text-muted]:!text-current [&_.text-muted]:opacity-75")}
      style={style}>
      {content}
    </div>
  );
}

// ----------------------------------------------------------------- renderer
export async function SectionRenderer({ sections, edit = false, dept: d = null }: { sections: Section[]; edit?: boolean; dept?: Dept | null }) {
  deptStore().dept = d;
  return (
    <>
      {sections.map((sec, i) => {
        const s = (sec.settings ?? {}) as S;
        const key = sec.id || `${sec.type}-${i}`;
        const body = (() => {
          switch (sec.type) {
            case "hero": return <Hero s={s} first={i === 0} />;
            case "features": return <Features s={s} />;
            case "product_grid": return <ProductGrid s={s} />;
            case "collections": return <Collections s={s} />;
            case "image_text": return <ImageText s={s} />;
            case "banner": return <Banner s={s} />;
            case "rich_text": return <RichText s={s} />;
            case "video": return <VideoSection s={s} />;
            case "testimonials": return <Testimonials s={s} />;
            case "faq": return <Faq s={s} />;
            case "spacer": return <Spacer s={s} />;
            case "product_carousel": return <ProductCarousel s={s} />;
            case "collection_tabs": return <CollectionTabs s={s} />;
            case "featured_product": return <FeaturedProduct s={s} />;
            case "gallery": return <Gallery s={s} />;
            case "columns": return <Columns s={s} />;
            case "countdown": return <CountdownSection s={s} />;
            case "newsletter": return <Newsletter s={s} id={sec.id} />;
            case "logos": return <Logos s={s} />;
            case "order_tracking": return <OrderTracking s={s} />;
            case "departments": return <Departments s={s} />;
            case "contact": return <ContactSection s={s} />;
            case "delivery_rates": return <DeliveryRates s={s} />;
            default: return null;
          }
        })();
        return body ? <Styled key={key} sec={sec} edit={edit}>{body}</Styled> : null;
      })}
    </>
  );
}
