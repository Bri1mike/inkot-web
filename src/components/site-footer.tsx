import Link from "next/link";
import { Logo } from "./logo";
import type { Theme } from "@/lib/site-types";

const SOCIAL: { key: keyof Theme["social"]; label: string; url: (v: string) => string }[] = [
  { key: "instagram", label: "Instagram", url: (v) => (v.startsWith("http") ? v : `https://instagram.com/${v.replace(/^@/, "")}`) },
  { key: "tiktok", label: "TikTok", url: (v) => (v.startsWith("http") ? v : `https://tiktok.com/@${v.replace(/^@/, "")}`) },
  { key: "facebook", label: "Facebook", url: (v) => (v.startsWith("http") ? v : `https://facebook.com/${v}`) },
  { key: "x", label: "X", url: (v) => (v.startsWith("http") ? v : `https://x.com/${v.replace(/^@/, "")}`) },
  { key: "youtube", label: "YouTube", url: (v) => (v.startsWith("http") ? v : `https://youtube.com/@${v.replace(/^@/, "")}`) },
  { key: "whatsapp", label: "WhatsApp", url: (v) => `https://wa.me/${v.replace(/\D/g, "")}` },
];

export function SiteFooter({ theme }: { theme: Theme }) {
  const socials = SOCIAL.filter((s) => theme.social[s.key]);
  return (
    <footer className="mt-24 bg-ink text-white">
      <div className="container-x grid gap-10 py-16 md:grid-cols-4">
        <div className="space-y-4">
          <Logo inverted brand={theme.brand} />
          <p className="max-w-xs text-sm text-white/60">{theme.footer.tagline}</p>
          {socials.length > 0 && (
            <div className="flex flex-wrap gap-3 text-sm text-white/80">
              {socials.map((s) => <a key={s.key} href={s.url(theme.social[s.key])} target="_blank" rel="noreferrer" className="hover:text-white">{s.label}</a>)}
            </div>
          )}
        </div>
        {theme.footer.columns.slice(0, 3).map((col) => (
          <div key={col.title}>
            <p className="mb-4 text-xs font-semibold uppercase tracking-widest text-white/40">{col.title}</p>
            <ul className="space-y-2 text-sm text-white/80">
              {col.links.map((l) => <li key={l.href + l.label}><Link href={l.href} className="hover:text-white">{l.label}</Link></li>)}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-white/10">
        <div className="container-x flex flex-col justify-between gap-2 py-6 text-xs text-white/40 sm:flex-row">
          <p>© {new Date().getFullYear()} {theme.brand.name}. All rights reserved.</p>
          <p>{theme.footer.bottomText}</p>
        </div>
      </div>
    </footer>
  );
}
