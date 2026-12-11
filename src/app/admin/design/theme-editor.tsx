"use client";
import { useMemo, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, Plus, RotateCcw, ShoppingBag, Trash2 } from "lucide-react";
import { FONTS, type FontKey, type NavLink, type TextKey, type Theme } from "@/lib/site-types";
import { MEDIA_GUIDE } from "@/lib/site-sections";
import { saveTheme } from "./actions";
import { ColorInput, field, Label, MediaInput, Panel, SaveBar, Segmented, Toggle } from "./ui";
import { LinkSuggestions, MenusTab, NavEditor, type LinkSuggestion } from "./menu-editor";
import { cn } from "@/lib/utils";

const TABS = [
  { key: "brand", label: "Logo & colours" },
  { key: "type", label: "Fonts & sizes" },
  { key: "style", label: "Buttons & corners" },
  { key: "menus", label: "Menus" },
  { key: "header", label: "Header & footer" },
  { key: "text", label: "Store text" },
  { key: "seo", label: "SEO, contact & social" },
] as const;
type Tab = (typeof TABS)[number]["key"];

const PALETTES: { name: string; colors: Theme["colors"] }[] = [
  { name: "KOTARE Kingfisher", colors: { primary: "#0B1F2A", accent: "#0A5C8A", highlight: "#FF6A00", soft: "#F5F1EA", background: "#FFFFFF", text: "#0B1F2A" } },
  { name: "Black & orange", colors: { primary: "#0B0B0B", accent: "#FF6A00", highlight: "#FF6A00", soft: "#F4F4F4", background: "#FFFFFF", text: "#0B0B0B" } },
  { name: "Kente gold", colors: { primary: "#1A1A1A", accent: "#D9A400", highlight: "#D9A400", soft: "#F7F3E8", background: "#FFFFFF", text: "#1A1A1A" } },
  { name: "Forest", colors: { primary: "#14301F", accent: "#D97B29", highlight: "#D97B29", soft: "#EEF2EC", background: "#FFFFFF", text: "#14301F" } },
  { name: "Navy & coral", colors: { primary: "#14213D", accent: "#FF6B5B", highlight: "#FF6B5B", soft: "#EEF1F6", background: "#FFFFFF", text: "#14213D" } },
  { name: "Royal", colors: { primary: "#24135F", accent: "#F2B807", highlight: "#F2B807", soft: "#F1EEF9", background: "#FFFFFF", text: "#1D1240" } },
  { name: "Sand", colors: { primary: "#3B2F2A", accent: "#C46A3A", highlight: "#C46A3A", soft: "#F3EDE6", background: "#FFFCF8", text: "#3B2F2A" } },
  { name: "Mono", colors: { primary: "#111111", accent: "#111111", highlight: "#111111", soft: "#F2F2F2", background: "#FFFFFF", text: "#111111" } },
];

const PAIRINGS: { name: string; heading: FontKey; body: FontKey }[] = [
  { name: "Bold street", heading: "archivo", body: "inter" },
  { name: "Clean modern", heading: "plus-jakarta-sans", body: "dm-sans" },
  { name: "Luxury", heading: "playfair-display", body: "manrope" },
  { name: "Poster", heading: "bebas-neue", body: "inter" },
  { name: "Friendly", heading: "outfit", body: "poppins" },
  { name: "Editorial", heading: "fraunces", body: "inter" },
];

const TEXT_LABELS: { key: TextKey; label: string; help?: string }[] = [
  { key: "addToBag", label: "Add to bag button" },
  { key: "checkoutButton", label: "Checkout button (bag)" },
  { key: "emptyBag", label: "Empty bag message" },
  { key: "inStock", label: "In stock message" },
  { key: "lowStock", label: "Low stock message", help: "{n} is replaced by the number left." },
  { key: "soldOut", label: "Sold out label" },
  { key: "deliveryLine", label: "Delivery line (product page)" },
  { key: "paymentLine", label: "Payment line (product page)" },
  { key: "videoNote", label: "Video note (product page)" },
  { key: "completeTheLook", label: "“Complete the look” heading" },
  { key: "shopAllTitle", label: "Shop page title" },
];

export function ThemeEditor({ initial, defaults, linkSuggestions = [] }: { initial: Theme; defaults: Theme; linkSuggestions?: LinkSuggestion[] }) {
  const [saved, setSaved] = useState(initial);
  const [t, setT] = useState(initial);
  const [tab, setTab] = useState<Tab>("brand");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const dirty = useMemo(() => JSON.stringify(t) !== JSON.stringify(saved), [t, saved]);

  const set = <K extends keyof Theme>(k: K, v: Theme[K]) => { setMsg(null); setT((p) => ({ ...p, [k]: v })); };
  const patch = <K extends "brand" | "colors" | "typography" | "buttons" | "announcement" | "footer" | "contact" | "social" | "text" | "seo">(k: K, v: Partial<Theme[K]>) =>
    { setMsg(null); setT((p) => ({ ...p, [k]: { ...(p[k] as object), ...v } })); };

  function save() {
    setErr(null);
    start(async () => {
      const res = await saveTheme(t);
      if (res.error) setErr(res.error);
      else { setSaved(t); setMsg("Saved — your store is updated."); }
    });
  }

  return (
    <div>
      <LinkSuggestions id="menu-link-suggestions" items={linkSuggestions} />
      <SaveBar dirty={dirty} saving={pending} onSave={save} onReset={() => setT(saved)} message={msg} error={err} saveLabel="Save & publish" />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_440px]">
        <div className="min-w-0">
          <div className="mb-4 flex gap-1 overflow-x-auto rounded-xl border border-line bg-white p-1">
            {TABS.map((x) => (
              <button key={x.key} onClick={() => setTab(x.key)}
                className={cn("whitespace-nowrap rounded-lg px-3 py-2 text-sm transition", tab === x.key ? "bg-ink font-semibold text-white" : "text-muted hover:text-ink")}>
                {x.label}
              </button>
            ))}
          </div>

          {tab === "brand" && (
            <div className="space-y-4">
              <Panel title="Logo" description="Upload your logo, or leave it empty to show the store name as text.">
                <div><Label>Store name</Label><input className={field} value={t.brand.name} onChange={(e) => patch("brand", { name: e.target.value })} /></div>
                <MediaInput kind="image" label="Logo" value={t.brand.logoUrl ?? ""} onChange={(v) => patch("brand", { logoUrl: v || null })} recommended={MEDIA_GUIDE.logo} maxWidth={800} />
                <MediaInput kind="image" label="Logo for dark backgrounds (footer, admin bar)" value={t.brand.logoDarkUrl ?? ""} onChange={(v) => patch("brand", { logoDarkUrl: v || null })} recommended={MEDIA_GUIDE.logo} maxWidth={800} />
                <p className="-mt-2 text-xs text-muted">Leave empty to show the main logo in white.</p>
                <div>
                  <Label>Logo height · {t.brand.logoHeight}px</Label>
                  <input type="range" min={16} max={80} value={t.brand.logoHeight} onChange={(e) => patch("brand", { logoHeight: Number(e.target.value) })} className="w-full accent-ink" />
                </div>
                <MediaInput kind="image" label="Favicon (browser tab icon)" value={t.brand.faviconUrl ?? ""} onChange={(v) => patch("brand", { faviconUrl: v || null })} recommended={MEDIA_GUIDE.favicon} maxWidth={512} />
              </Panel>
              <Panel title="Colours" description="Pick a ready-made palette or set each colour.">
                <div className="flex flex-wrap gap-2">
                  {PALETTES.map((p) => (
                    <button key={p.name} type="button" onClick={() => set("colors", p.colors)}
                      className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium hover:border-ink",
                        JSON.stringify(p.colors) === JSON.stringify(t.colors) ? "border-ink" : "border-line")}>
                      <span className="flex"><span className="size-3.5 rounded-full" style={{ background: p.colors.primary }} /><span className="-ml-1 size-3.5 rounded-full ring-2 ring-white" style={{ background: p.colors.accent }} /><span className="-ml-1 size-3.5 rounded-full ring-2 ring-white" style={{ background: p.colors.highlight }} /></span>
                      {p.name}
                    </button>
                  ))}
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <ColorInput label="Primary" help="Header bar, dark sections, main buttons" value={t.colors.primary} onChange={(v) => patch("colors", { primary: v })} />
                  <ColorInput label="Accent" help="Links, highlighted words, second buttons, order progress" value={t.colors.accent} onChange={(v) => patch("colors", { accent: v })} />
                  <ColorInput label="Highlight" help="Small eye-catchers only: Sale badges, cart count, Save % tags" value={t.colors.highlight} onChange={(v) => patch("colors", { highlight: v })} />
                  <ColorInput label="Soft background" help="Light panels and cards" value={t.colors.soft} onChange={(v) => patch("colors", { soft: v })} />
                  <ColorInput label="Page background" value={t.colors.background} onChange={(v) => patch("colors", { background: v })} />
                  <ColorInput label="Text" value={t.colors.text} onChange={(v) => patch("colors", { text: v })} />
                </div>
              </Panel>
            </div>
          )}

          {tab === "type" && (
            <div className="space-y-4">
              <Panel title="Font pairings" description="Quick starting points — you can change each font below.">
                <div className="grid gap-2 sm:grid-cols-3">
                  {PAIRINGS.map((p) => (
                    <button key={p.name} type="button" onClick={() => patch("typography", { headingFont: p.heading, bodyFont: p.body })}
                      className={cn("rounded-lg border p-3 text-left hover:border-ink",
                        t.typography.headingFont === p.heading && t.typography.bodyFont === p.body ? "border-ink" : "border-line")}>
                      <p className="text-lg font-bold leading-tight" style={{ fontFamily: FONTS[p.heading].family }}>{p.name}</p>
                      <p className="text-xs text-muted" style={{ fontFamily: FONTS[p.body].family }}>{FONTS[p.heading].label} + {FONTS[p.body].label}</p>
                    </button>
                  ))}
                </div>
              </Panel>
              <Panel title="Fonts">
                <FontPicker label="Headings" value={t.typography.headingFont} onChange={(v) => patch("typography", { headingFont: v })} />
                <FontPicker label="Body text" value={t.typography.bodyFont} onChange={(v) => patch("typography", { bodyFont: v })} body />
              </Panel>
              <Panel title="Sizes & style">
                <div>
                  <Label help="Scales all text across the store. 16 px is standard.">Base text size · {t.typography.baseSize}px</Label>
                  <input type="range" min={14} max={19} step={1} value={t.typography.baseSize} onChange={(e) => patch("typography", { baseSize: Number(e.target.value) })} className="w-full accent-ink" />
                </div>
                <div>
                  <Label>Heading size · {Math.round(t.typography.headingScale * 100)}%</Label>
                  <input type="range" min={0.8} max={1.3} step={0.05} value={t.typography.headingScale} onChange={(e) => patch("typography", { headingScale: Number(e.target.value) })} className="w-full accent-ink" />
                </div>
                <div>
                  <Label>Heading weight</Label>
                  <Segmented value={String(t.typography.headingWeight)} onChange={(v) => patch("typography", { headingWeight: Number(v) })}
                    options={[["500", "Medium"], ["600", "Semibold"], ["700", "Bold"], ["800", "Extra bold"], ["900", "Black"]].map(([value, label]) => ({ value, label }))} />
                </div>
                <div>
                  <Label>Heading letter spacing</Label>
                  <Segmented value={t.typography.letterSpacing} onChange={(v) => patch("typography", { letterSpacing: v })}
                    options={[{ value: "tight", label: "Tight" }, { value: "normal", label: "Normal" }, { value: "wide", label: "Wide" }]} />
                </div>
                <Toggle label="UPPERCASE headings" checked={t.typography.headingUppercase} onChange={(v) => patch("typography", { headingUppercase: v })} />
              </Panel>
            </div>
          )}

          {tab === "style" && (
            <Panel title="Buttons & corners">
              <div><Label>Button shape</Label>
                <Segmented value={t.buttons.shape} onChange={(v) => patch("buttons", { shape: v })}
                  options={[{ value: "pill", label: "Pill" }, { value: "rounded", label: "Rounded" }, { value: "square", label: "Square" }]} /></div>
              <div><Label>Button style</Label>
                <Segmented value={t.buttons.style} onChange={(v) => patch("buttons", { style: v })}
                  options={[{ value: "solid", label: "Solid" }, { value: "outline", label: "Outline" }]} /></div>
              <div><Label help="Applies to cards, images and panels.">Corner style</Label>
                <Segmented value={t.corners} onChange={(v) => set("corners", v)}
                  options={[{ value: "square", label: "Sharp" }, { value: "rounded", label: "Rounded" }, { value: "soft", label: "Extra round" }]} /></div>
            </Panel>
          )}

          {tab === "menus" && (
            <MenusTab menus={t.menus} defaults={defaults.menus} onChange={(m) => set("menus", m)} listId="menu-link-suggestions" />
          )}

          {tab === "header" && (
            <div className="space-y-4">
              <Panel title="Announcement bar" description="The thin strip at the very top of every page.">
                <Toggle label="Show announcement bar" checked={t.announcement.enabled} onChange={(v) => patch("announcement", { enabled: v })} />
                <div><Label>Message</Label><input className={field} value={t.announcement.text} onChange={(e) => patch("announcement", { text: e.target.value })} /></div>
                <div><Label help="Optional — makes the message clickable.">Link</Label><input className={field} placeholder="/shop" value={t.announcement.href} onChange={(e) => patch("announcement", { href: e.target.value })} /></div>
              </Panel>
              <Panel title="Menu links" description="Shown in the header next to the Women / Men tabs (and in the mobile menu). Give an item dropdown links to show a small menu when someone hovers it. The Women and Men dropdowns are edited in the Menus tab.">
                <NavEditor nav={t.nav} onChange={(nav) => set("nav", nav)} listId="menu-link-suggestions" />
              </Panel>
              <Panel title="Footer">
                <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" checked={t.footer.showSignup !== false} onChange={(e) => patch("footer", { showSignup: e.target.checked })} />Show email signup above the footer</label>
                {t.footer.showSignup !== false && <div className="grid gap-3 sm:grid-cols-2">
                  <div><Label>Signup heading</Label><input className={field} value={t.footer.signupTitle} onChange={(e) => patch("footer", { signupTitle: e.target.value })} /></div>
                  <div><Label>Signup text</Label><input className={field} value={t.footer.signupText} onChange={(e) => patch("footer", { signupText: e.target.value })} /></div>
                </div>}
                <div><Label>Tagline</Label><textarea rows={2} className={field} value={t.footer.tagline} onChange={(e) => patch("footer", { tagline: e.target.value })} /></div>
                {t.footer.columns.map((col, ci) => (
                  <div key={ci} className="rounded-lg border border-line p-3">
                    <div className="mb-3 flex items-center gap-2">
                      <input className={cn(field, "font-semibold")} value={col.title} placeholder="Column title"
                        onChange={(e) => patch("footer", { columns: t.footer.columns.map((c, i) => (i === ci ? { ...c, title: e.target.value } : c)) })} />
                      <button type="button" aria-label="Remove column" onClick={() => patch("footer", { columns: t.footer.columns.filter((_, i) => i !== ci) })} className="p-2 text-muted hover:text-flame"><Trash2 className="size-4" /></button>
                    </div>
                    <LinkList links={col.links} max={12}
                      onChange={(links) => patch("footer", { columns: t.footer.columns.map((c, i) => (i === ci ? { ...c, links } : c)) })} />
                  </div>
                ))}
                {t.footer.columns.length < 4 && (
                  <button type="button" onClick={() => patch("footer", { columns: [...t.footer.columns, { title: "New column", links: [] }] })} className="btn-outline btn-sm"><Plus className="size-3.5" />Add column</button>
                )}
                <div><Label>Bottom line</Label><input className={field} value={t.footer.bottomText} onChange={(e) => patch("footer", { bottomText: e.target.value })} /></div>
              </Panel>
            </div>
          )}

          {tab === "text" && (
            <Panel title="Store text" description="Words used on product pages, the bag and the shop. Page content (headings, banners) is edited in Pages.">
              {TEXT_LABELS.map(({ key, label, help }) => (
                <div key={key}>
                  <Label help={help}>{label}</Label>
                  <div className="flex gap-2">
                    <input className={field} value={t.text[key]} onChange={(e) => patch("text", { [key]: e.target.value } as Partial<Theme["text"]>)} />
                    {t.text[key] !== defaults.text[key] && (
                      <button type="button" title="Reset to default" onClick={() => patch("text", { [key]: defaults.text[key] } as Partial<Theme["text"]>)} className="px-2 text-muted hover:text-ink"><RotateCcw className="size-4" /></button>
                    )}
                  </div>
                </div>
              ))}
            </Panel>
          )}

          {tab === "seo" && (
            <div className="space-y-4">
              <Panel title="Search engines" description="How your store appears on Google and when links are shared on WhatsApp.">
                <div><Label>Site title</Label><input className={field} maxLength={120} value={t.seo.title} onChange={(e) => patch("seo", { title: e.target.value })} /></div>
                <div><Label help={`${t.seo.description.length}/160 characters recommended`}>Description</Label>
                  <textarea rows={3} className={field} maxLength={320} value={t.seo.description} onChange={(e) => patch("seo", { description: e.target.value })} /></div>
                <div className="rounded-lg bg-paper p-3">
                  <p className="truncate text-[15px] text-[#1a0dab]">{t.seo.title}</p>
                  <p className="text-xs text-[#006621]">yourstore.com</p>
                  <p className="line-clamp-2 text-xs text-muted">{t.seo.description}</p>
                </div>
              </Panel>
              <Panel title="Contact details" description="Used on the Contact page, FAQs and policies wherever {{email}}, {{phone}}, {{whatsapp}}, {{hours}} or {{location}} appears. Change them here once.">
                <div className="grid gap-3 sm:grid-cols-2">
                  {(Object.keys(t.contact) as (keyof Theme["contact"])[]).map((k) => (
                    <div key={k}><Label>{{ email: "Email", phone: "Phone", whatsapp: "WhatsApp number", hours: "Opening hours", location: "Location (leave empty if none)" }[k]}</Label>
                      <input className={field} value={t.contact[k]} placeholder={{ email: "hello@yourbrand.com", phone: "+233 24 123 4567", whatsapp: "+233 24 123 4567", hours: "Monday to Saturday, 9am – 6pm", location: "Shop address" }[k]} onChange={(e) => patch("contact", { [k]: e.target.value } as Partial<Theme["contact"]>)} /></div>
                  ))}
                </div>
              </Panel>
              <Panel title="Social links" description="Shown in the footer. Use a handle (@kotare) or a full link. WhatsApp: number with country code.">
                <div className="grid gap-3 sm:grid-cols-2">
                  {(Object.keys(t.social) as (keyof Theme["social"])[]).map((k) => (
                    <div key={k}><Label>{{ instagram: "Instagram", tiktok: "TikTok", facebook: "Facebook", x: "X (Twitter)", youtube: "YouTube", whatsapp: "WhatsApp" }[k]}</Label>
                      <input className={field} value={t.social[k]} placeholder={k === "whatsapp" ? "233241234567" : "@kotare"} onChange={(e) => patch("social", { [k]: e.target.value } as Partial<Theme["social"]>)} /></div>
                  ))}
                </div>
              </Panel>
            </div>
          )}

          <div className="mt-6">
            <button type="button" onClick={() => { if (confirm("Reset every design setting to the original KOTARE look? You can still discard before saving.")) setT(defaults); }}
              className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink"><RotateCcw className="size-3.5" />Reset all design settings to default</button>
          </div>
        </div>

        <div className="xl:sticky xl:top-20 xl:self-start">
          <p className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted">Live preview</p>
          <ThemePreview t={t} />
        </div>
      </div>
    </div>
  );
}

function FontPicker({ label, value, onChange, body }: { label: string; value: FontKey; onChange: (v: FontKey) => void; body?: boolean }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {(Object.keys(FONTS) as FontKey[]).filter((k) => !body || k !== "bebas-neue").map((k) => (
          <button key={k} type="button" onClick={() => onChange(k)}
            className={cn("rounded-lg border px-3 py-2 text-left hover:border-ink", value === k ? "border-ink bg-paper" : "border-line")}>
            <span className="block text-base leading-tight" style={{ fontFamily: FONTS[k].family }}>{FONTS[k].label}</span>
            <span className="block text-[11px] text-muted">{FONTS[k].category}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

function LinkList({ links, onChange, withBadge, max }: { links: NavLink[]; onChange: (l: NavLink[]) => void; withBadge?: boolean; max: number }) {
  const move = (i: number, d: number) => { const n = [...links]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n); };
  return (
    <div className="space-y-2">
      {links.map((l, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <input className={cn(field, "sm:w-40")} placeholder="Label" value={l.label} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          <input className={field} placeholder="/shop" value={l.href} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, href: e.target.value } : x)))} />
          {withBadge && <input className={cn(field, "sm:w-24")} placeholder="Badge" value={l.badge ?? ""} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, badge: e.target.value || undefined } : x)))} />}
          <div className="flex shrink-0">
            <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="p-1.5 text-muted hover:text-ink disabled:opacity-30"><ArrowUp className="size-4" /></button>
            <button type="button" aria-label="Move down" disabled={i === links.length - 1} onClick={() => move(i, 1)} className="p-1.5 text-muted hover:text-ink disabled:opacity-30"><ArrowDown className="size-4" /></button>
            <button type="button" aria-label="Remove" onClick={() => onChange(links.filter((_, j) => j !== i))} className="p-1.5 text-muted hover:text-flame"><Trash2 className="size-4" /></button>
          </div>
        </div>
      ))}
      {links.length < max && <button type="button" onClick={() => onChange([...links, { label: "", href: "" }])} className="btn-outline btn-sm"><Plus className="size-3.5" />Add link</button>}
    </div>
  );
}

/** Miniature storefront using the unsaved theme, so changes are visible instantly. */
function ThemePreview({ t }: { t: Theme }) {
  const h = FONTS[t.typography.headingFont]?.family ?? FONTS.archivo.family;
  const b = FONTS[t.typography.bodyFont]?.family ?? FONTS.inter.family;
  const btnR = { pill: "9999px", rounded: "10px", square: "0px" }[t.buttons.shape];
  const cardR = { square: "0px", rounded: "12px", soft: "22px" }[t.corners];
  const track = { tight: "-0.025em", normal: "0", wide: "0.04em" }[t.typography.letterSpacing];
  const heading: React.CSSProperties = { fontFamily: h, fontWeight: t.typography.headingWeight, letterSpacing: track, textTransform: t.typography.headingUppercase ? "uppercase" : "none" };
  const solid = t.buttons.style === "solid";
  const btn = (color: string): React.CSSProperties => solid
    ? { background: color, color: "#fff", borderRadius: btnR } : { boxShadow: `inset 0 0 0 2px ${color}`, color, borderRadius: btnR };
  const fs = (px: number) => `${(px * t.typography.baseSize) / 16}px`;
  return (
    <div className="overflow-hidden rounded-xl border border-line shadow-sm" style={{ background: t.colors.background, color: t.colors.text, fontFamily: b, fontSize: fs(13) }}>
      {t.announcement.enabled && t.announcement.text && (
        <div className="truncate px-3 py-1 text-center" style={{ background: t.colors.primary, color: "#fff", fontSize: fs(10) }}>{t.announcement.text}</div>
      )}
      <div className="flex items-center justify-between border-b px-4 py-3" style={{ borderColor: "rgba(0,0,0,.08)" }}>
        {t.brand.logoUrl
          // eslint-disable-next-line @next/next/no-img-element
          ? <img src={t.brand.logoUrl} alt="" style={{ height: Math.min(t.brand.logoHeight, 40) }} />
          : <span style={{ ...heading, fontWeight: 900, fontSize: fs(18) }}>{t.brand.name}</span>}
        <div className="flex items-center gap-3" style={{ fontSize: fs(11) }}>
          {t.nav.slice(0, 3).map((n, i) => <span key={i}>{n.label}</span>)}
          <ShoppingBag className="size-4" />
        </div>
      </div>
      <div className="relative overflow-hidden px-5 py-8" style={{ background: t.colors.primary, color: "#fff" }}>
        <div className="absolute -right-10 -top-10 size-40 rounded-full blur-2xl" style={{ background: t.colors.accent, opacity: 0.3 }} />
        <p className="relative font-semibold uppercase" style={{ color: t.colors.accent, fontSize: fs(9), letterSpacing: "0.2em" }}>New season</p>
        <p className="relative mt-2 leading-none" style={{ ...heading, fontSize: `${30 * t.typography.headingScale * (t.typography.baseSize / 16)}px` }}>
          Style within <span style={{ color: t.colors.accent }}>reach.</span></p>
        <p className="relative mt-2 opacity-70" style={{ fontSize: fs(11) }}>Contemporary fashion at honest prices.</p>
        <div className="relative mt-4 flex gap-2">
          <span className="px-4 py-2 font-semibold" style={{ ...btn(t.colors.accent), fontSize: fs(11) }}>Shop now</span>
          <span className="px-4 py-2 font-semibold" style={{ borderRadius: btnR, boxShadow: "inset 0 0 0 1px rgba(255,255,255,.3)", fontSize: fs(11) }}>Learn more</span>
        </div>
      </div>
      <div className="p-4">
        <p style={{ ...heading, fontSize: `${17 * t.typography.headingScale * (t.typography.baseSize / 16)}px` }}>Picked for this week</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {["Oversized tee", "Cargo pants", "Hoodie"].map((n, i) => (
            <div key={n}>
              <div className="aspect-[4/5]" style={{ background: t.colors.soft, borderRadius: cardR }} />
              <p className="mt-1 truncate font-medium" style={{ fontSize: fs(10) }}>{n}</p>
              <p style={{ fontSize: fs(10), opacity: 0.6 }}>GH₵ {[180, 260, 320][i]}.00</p>
            </div>
          ))}
        </div>
        <div className="mt-4 p-4" style={{ background: t.colors.soft, borderRadius: cardR }}>
          <p style={{ ...heading, fontSize: fs(14) }}>Your imagination. Your style.</p>
          <span className="mt-2 inline-block px-3 py-1.5 font-semibold" style={{ ...btn(t.colors.primary), fontSize: fs(10) }}>{t.text.addToBag}</span>
        </div>
      </div>
      <div className="px-4 py-3" style={{ background: t.colors.primary, color: "rgba(255,255,255,.6)", fontSize: fs(9) }}>{t.footer.bottomText}</div>
    </div>
  );
}
