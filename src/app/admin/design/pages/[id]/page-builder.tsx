"use client";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown, ArrowLeft, ArrowUp, Clock, Columns2, Columns3, Copy, ExternalLink, Eye, EyeOff, GalleryHorizontal, Grid3x3, GripVertical,
  HelpCircle, Image as ImageIcon, Images, Layers, LayoutTemplate, Loader2, Mail, Megaphone, Monitor, PanelsTopLeft, Plus, Quote, Redo2,
  Search, Settings2, Smartphone, Sparkles, Star, Tablet, Timer, Trash2, Truck, Type, Undo2, Video, X,
  type LucideIcon,
} from "lucide-react";
import type { Section, SectionType, SitePage } from "@/lib/site-types";
import {
  ADVANCED_FIELDS, SECTION_BY_TYPE, SECTION_DEFS, STYLE_FIELDS, WIDGET_GROUPS, newSection, type Field, type SectionStyle,
} from "@/lib/site-sections";
import { discardDraft, publishPage, saveDraft, savePageSettings, unpublishPage } from "../../actions";
import { ColorInput, field as inputCls, Label, MediaInput, Panel, Segmented, Toggle } from "../../ui";
import { cn } from "@/lib/utils";

type Opt = { slug: string; name: string };
type Status = "saved" | "saving" | "unsaved" | "error";
type Device = "desktop" | "tablet" | "mobile";

const ICONS: Record<string, LucideIcon> = {
  "layout-template": LayoutTemplate, sparkles: Sparkles, grid: Grid3x3, layers: Layers, "image-text": PanelsTopLeft, megaphone: Megaphone,
  type: Type, video: Video, quote: Quote, help: HelpCircle, spacer: ArrowDown, carousel: GalleryHorizontal, tabs: PanelsTopLeft,
  star: Star, gallery: Images, columns: Columns3, timer: Timer, mail: Mail, logos: ImageIcon, truck: Truck, split: Columns2,
};
const DEVICE_W: Record<Device, string> = { desktop: "100%", tablet: "820px", mobile: "390px" };

function summary(s: Section) {
  const st = s.settings as Record<string, unknown>;
  const text = [st.heading, st.title, st.eyebrow, st.text].find((v) => typeof v === "string" && v.trim()) as string | undefined;
  return text ? text.replace(/\*/g, "").slice(0, 44) : SECTION_BY_TYPE[s.type]?.description ?? "";
}

export function PageBuilder({ page, initialSections, hasDraft, collections, categories, products }: {
  page: SitePage; initialSections: Section[]; hasDraft: boolean; collections: Opt[]; categories: Opt[]; products: Opt[];
}) {
  const router = useRouter();
  const [sections, setSections] = useState<Section[]>(initialSections);
  const [selected, setSelected] = useState<string | null>(null);
  const [tab, setTab] = useState<"widgets" | "navigator" | "page">(initialSections.length ? "navigator" : "widgets");
  const [editTab, setEditTab] = useState<"content" | "style" | "advanced">("content");
  const [status, setStatus] = useState<Status>("saved");
  const [draftExists, setDraftExists] = useState(hasDraft);
  const [device, setDevice] = useState<Device>("desktop");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [publishing, startPublish] = useTransition();
  const [meta, setMeta] = useState({
    title: page.title, slug: page.slug, seo_title: page.seo_title ?? "", seo_description: page.seo_description ?? "",
    hide_header: page.hide_header, hide_footer: page.hide_footer,
  });
  const [isLive, setIsLive] = useState(page.status === "published");
  const [widgetQuery, setWidgetQuery] = useState("");
  const [dragging, setDragging] = useState(false);
  const isHome = page.kind === "home" || page.kind === "department";

  // Two iframes: the next version loads hidden, then swaps in — no white flash on each change.
  const [frames, setFrames] = useState<{ a: number; b: number; active: "a" | "b" }>({ a: 1, b: 0, active: "a" });
  const frameRefs = { a: useRef<HTMLIFrameElement>(null), b: useRef<HTMLIFrameElement>(null) };
  const reloadCanvas = useCallback(() => setFrames((f) => (f.active === "a" ? { ...f, b: f.b + 1 } : { ...f, a: f.a + 1 })), []);

  const latest = useRef(sections);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const history = useRef<{ past: Section[][]; future: Section[][]; lastPush: number }>({ past: [], future: [], lastPush: 0 });
  const [, forceHist] = useState(0);
  const dragFrom = useRef<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);

  const flush = useCallback(async () => {
    setStatus("saving");
    const res = await saveDraft(page.id, latest.current);
    if (res.error) { setStatus("error"); setError(res.error); return false; }
    setStatus("saved"); setDraftExists(true); setError(null); reloadCanvas();
    return true;
  }, [page.id, reloadCanvas]);

  /** Every change goes through here: history, autosave, canvas refresh. */
  const update = useCallback((next: Section[] | ((p: Section[]) => Section[]), opts: { coalesce?: boolean } = {}) => {
    const prev = latest.current;
    const val = typeof next === "function" ? next(prev) : next;
    const h = history.current;
    const now = Date.now();
    if (!opts.coalesce || now - h.lastPush > 1200) { h.past.push(prev); if (h.past.length > 60) h.past.shift(); h.lastPush = now; }
    h.future = [];
    latest.current = val;
    setSections(val);
    setStatus("unsaved"); setNotice(null); forceHist((n) => n + 1);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, opts.coalesce ? 900 : 300);
  }, [flush]);

  const undo = useCallback(() => {
    const h = history.current; const prev = h.past.pop(); if (!prev) return;
    h.future.push(latest.current); latest.current = prev; setSections(prev); setStatus("unsaved"); forceHist((n) => n + 1);
    if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(flush, 300);
  }, [flush]);
  const redo = useCallback(() => {
    const h = history.current; const nxt = h.future.pop(); if (!nxt) return;
    h.past.push(latest.current); latest.current = nxt; setSections(nxt); setStatus("unsaved"); forceHist((n) => n + 1);
    if (timer.current) clearTimeout(timer.current); timer.current = setTimeout(flush, 300);
  }, [flush]);

  const sel = sections.find((s) => s.id === selected) ?? null;
  const select = useCallback((id: string | null, scroll = false) => {
    setSelected(id); if (id) setEditTab("content");
    for (const r of [frameRefs.a, frameRefs.b]) r.current?.contentWindow?.postMessage({ source: "inkot-builder", type: "selected", id, scroll }, window.location.origin);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const insert = useCallback((type: SectionType, beforeId: string | null | undefined) => {
    const s = newSection(type);
    update((p) => {
      const at = beforeId ? p.findIndex((x) => x.id === beforeId) : beforeId === null ? p.length
        : (selected ? p.findIndex((x) => x.id === selected) + 1 : p.length);
      const i = at < 0 ? p.length : at;
      return [...p.slice(0, i), s, ...p.slice(i)];
    });
    setTimeout(() => select(s.id, true), 1200);
    setSelected(s.id); setEditTab("content");
  }, [update, selected, select]);

  const duplicate = useCallback((id: string) => update((p) => {
    const i = p.findIndex((x) => x.id === id); if (i < 0) return p;
    const c = { ...structuredClone(p[i]), id: newSection(p[i].type).id };
    return [...p.slice(0, i + 1), c, ...p.slice(i + 1)];
  }), [update]);
  const remove = useCallback((id: string) => {
    update((p) => p.filter((x) => x.id !== id));
    if (selected === id) setSelected(null);
  }, [update, selected]);
  const moveBy = useCallback((id: string, d: number) => update((p) => {
    const i = p.findIndex((x) => x.id === id); const j = i + d;
    if (i < 0 || j < 0 || j >= p.length) return p;
    const n = [...p]; const [x] = n.splice(i, 1); n.splice(j, 0, x); return n;
  }), [update]);

  // Messages from the canvas (inside the iframe).
  useEffect(() => {
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.source !== "inkot-canvas") return;
      const d = e.data;
      if (d.type === "ready") { for (const r of [frameRefs.a, frameRefs.b]) r.current?.contentWindow?.postMessage({ source: "inkot-builder", type: "selected", id: selected }, window.location.origin); }
      if (d.type === "select") { select(d.id); setTab("navigator"); }
      if (d.type === "drop" && d.widget in SECTION_BY_TYPE) insert(d.widget as SectionType, d.beforeId ?? null);
      if (d.type === "move") update((p) => {
        const from = p.findIndex((x) => x.id === d.id); if (from < 0) return p;
        const n = [...p]; const [x] = n.splice(from, 1);
        const to = d.beforeId ? n.findIndex((y) => y.id === d.beforeId) : n.length;
        n.splice(to < 0 ? n.length : to, 0, x); return n;
      });
      if (d.type === "action") {
        if (d.action === "up") moveBy(d.id, -1);
        if (d.action === "down") moveBy(d.id, 1);
        if (d.action === "duplicate") duplicate(d.id);
        if (d.action === "delete" && confirm("Delete this section?")) remove(d.id);
        if (d.action === "edit") select(d.id);
      }
      if (d.type === "key") {
        if (d.key === "undo") undo();
        if (d.key === "redo") redo();
        if (d.key === "delete" && selected && confirm("Delete the selected section?")) remove(selected);
      }
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, insert, update, select, moveBy, duplicate, remove, undo, redo]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest("input, textarea, select, [contenteditable]");
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z" && !typing) { e.preventDefault(); if (e.shiftKey) redo(); else undo(); }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "y" && !typing) { e.preventDefault(); redo(); }
      if (e.key === "Escape" && !typing) select(null);
    };
    const warn = (e: BeforeUnloadEvent) => { if (status === "unsaved" || status === "saving") e.preventDefault(); };
    window.addEventListener("keydown", onKey); window.addEventListener("beforeunload", warn);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("beforeunload", warn); };
  }, [undo, redo, select, status]);

  // Tell the canvas when a widget drag starts/ends so it can show drop lines.
  const tellDrag = (active: boolean) => {
    setDragging(active);
    for (const r of [frameRefs.a, frameRefs.b]) r.current?.contentWindow?.postMessage({ source: "inkot-builder", type: "drag", active }, window.location.origin);
  };

  const setSetting = (key: string, value: unknown) => sel && update((p) => p.map((s) => (s.id === sel.id ? { ...s, settings: { ...s.settings, [key]: value } } : s)), { coalesce: true });
  const setStyle = (key: string, value: unknown) => sel && update((p) => p.map((s) => (s.id === sel.id
    ? { ...s, settings: { ...s.settings, _style: { ...((s.settings._style as SectionStyle) ?? {}), [key]: value } } } : s)), { coalesce: true });

  function publish() {
    if (timer.current) clearTimeout(timer.current);
    setError(null);
    startPublish(async () => {
      const res = await publishPage(page.id, latest.current);
      if (res.error) { setError(res.error); return; }
      setStatus("saved"); setDraftExists(false); setIsLive(true);
      setNotice("Published — visitors now see this version."); reloadCanvas();
    });
  }

  async function discard() {
    if (!confirm("Throw away your unpublished changes and go back to the live version?")) return;
    if (timer.current) clearTimeout(timer.current);
    const res = await discardDraft(page.id);
    if (res.error) return setError(res.error);
    setDraftExists(false); router.refresh();
    latest.current = page.sections ?? []; setSections(latest.current); setStatus("saved"); reloadCanvas();
    history.current = { past: [], future: [], lastPush: 0 };
  }

  const publicUrl = page.kind === "home" ? "/" : page.kind === "department" ? `/${meta.slug}` : `/pages/${meta.slug}`;
  const widgets = useMemo(() => SECTION_DEFS.filter((d) => !widgetQuery || `${d.label} ${d.description}`.toLowerCase().includes(widgetQuery.toLowerCase())), [widgetQuery]);
  const h = history.current;

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-white">
      {/* top bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-line bg-ink px-3 py-2 text-white">
        <Link href="/admin/design/pages" className="flex items-center gap-1 rounded px-2 py-1 text-sm text-white/70 hover:bg-white/10 hover:text-white"><ArrowLeft className="size-4" />Pages</Link>
        <div className="min-w-0 border-l border-white/15 pl-3">
          <p className="truncate text-sm font-semibold">{meta.title}</p>
          <p className="font-mono text-[11px] text-white/50">{publicUrl} · {isLive ? "Live" : "Not published"}</p>
        </div>
        <div className="ml-2 flex items-center">
          <TopBtn label="Undo (Ctrl+Z)" disabled={!h.past.length} onClick={undo}><Undo2 className="size-4" /></TopBtn>
          <TopBtn label="Redo (Ctrl+Shift+Z)" disabled={!h.future.length} onClick={redo}><Redo2 className="size-4" /></TopBtn>
        </div>
        <span className="text-xs text-white/60">
          {status === "saving" ? "Saving…" : status === "unsaved" ? "Unsaved…" : status === "error" ? <span className="text-flame">Not saved</span>
            : draftExists ? "Draft saved" : "Up to date"}
        </span>
        <div className="mx-auto flex rounded-lg bg-white/10 p-0.5">
          {([["desktop", Monitor], ["tablet", Tablet], ["mobile", Smartphone]] as const).map(([d, I]) => (
            <button key={d} title={d[0].toUpperCase() + d.slice(1)} onClick={() => setDevice(d)}
              className={cn("rounded-md px-3 py-1.5", device === d ? "bg-white text-ink" : "text-white/70 hover:text-white")}><I className="size-4" /></button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <a href={`/preview/${meta.slug}`} target="_blank" className="flex items-center gap-1 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold hover:bg-white/10"><ExternalLink className="size-3.5" />Preview</a>
          {draftExists && <button onClick={discard} className="rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold hover:bg-white/10">Discard</button>}
          <button onClick={publish} disabled={publishing || status === "saving"} className="flex items-center gap-1.5 rounded-lg bg-flame px-4 py-1.5 text-xs font-bold hover:bg-flame-dark disabled:opacity-60">
            {publishing && <Loader2 className="size-3.5 animate-spin" />}{isLive ? "Publish changes" : "Publish"}
          </button>
        </div>
        {(error || notice) && <p className={cn("w-full text-xs", error ? "text-flame" : "text-green-300")}>{error ?? notice}</p>}
      </div>

      <div className="flex min-h-0 flex-1">
        {/* panel */}
        <aside className="flex w-[340px] shrink-0 flex-col border-r border-line bg-white max-lg:w-[300px]">
          {sel ? (
            <>
              <div className="flex items-center gap-2 border-b border-line px-3 py-2.5">
                <button onClick={() => select(null)} className="rounded p-1 hover:bg-paper" aria-label="Back"><ArrowLeft className="size-4" /></button>
                <p className="flex-1 truncate text-sm font-bold">Edit {SECTION_BY_TYPE[sel.type]?.label}</p>
                <IconBtn label="Duplicate" onClick={() => duplicate(sel.id)}><Copy className="size-4" /></IconBtn>
                <IconBtn label="Delete" danger onClick={() => { if (confirm("Delete this section?")) remove(sel.id); }}><Trash2 className="size-4" /></IconBtn>
              </div>
              <div className="grid grid-cols-3 border-b border-line text-xs font-semibold">
                {(["content", "style", "advanced"] as const).map((t) => (
                  <button key={t} onClick={() => setEditTab(t)} className={cn("py-2.5 capitalize", editTab === t ? "border-b-2 border-flame text-ink" : "text-muted hover:text-ink")}>{t}</button>
                ))}
              </div>
              <div className="flex-1 space-y-4 overflow-y-auto p-4">
                {editTab === "content" && <SectionForm section={sel} onChange={setSetting} collections={collections} categories={categories} products={products} />}
                {editTab === "style" && (
                  <>
                    {STYLE_FIELDS.map((f) => (
                      <FieldInput key={f.key} f={f} value={((sel.settings._style as SectionStyle) ?? {})[f.key as keyof SectionStyle]} onChange={(v) => setStyle(f.key, v)}
                        collections={collections} categories={categories} products={products} />
                    ))}
                    <p className="text-xs text-muted">Colours and fonts for the whole site are in Website design → Theme.</p>
                  </>
                )}
                {editTab === "advanced" && (
                  <>
                    <Toggle label="Show this section" checked={sel.enabled} onChange={(v) => update((p) => p.map((s) => (s.id === sel.id ? { ...s, enabled: v } : s)))} />
                    {ADVANCED_FIELDS.map((f) => (
                      <FieldInput key={f.key} f={f} value={((sel.settings._style as SectionStyle) ?? {})[f.key as keyof SectionStyle]} onChange={(v) => setStyle(f.key, v)}
                        collections={collections} categories={categories} products={products} />
                    ))}
                  </>
                )}
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-3 border-b border-line text-xs font-semibold">
                {([["widgets", "Widgets", Plus], ["navigator", "Navigator", Layers], ["page", "Page", Settings2]] as const).map(([k, l, I]) => (
                  <button key={k} onClick={() => setTab(k)} className={cn("flex items-center justify-center gap-1.5 py-3", tab === k ? "border-b-2 border-flame text-ink" : "text-muted hover:text-ink")}><I className="size-3.5" />{l}</button>
                ))}
              </div>
              <div className="flex-1 overflow-y-auto">
                {tab === "widgets" && (
                  <div className="space-y-5 p-4">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
                      <input value={widgetQuery} onChange={(e) => setWidgetQuery(e.target.value)} placeholder="Search widgets" className={cn(inputCls, "pl-9")} />
                    </div>
                    <p className="text-xs text-muted">Drag a widget onto the page, or click to add it {selected ? "below the selected section" : "at the end"}.</p>
                    {WIDGET_GROUPS.map((g) => {
                      const items = widgets.filter((d) => d.group === g);
                      if (!items.length) return null;
                      return (
                        <div key={g}>
                          <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-muted">{g}</p>
                          <div className="grid grid-cols-2 gap-2">
                            {items.map((d) => {
                              const I = ICONS[d.icon ?? ""] ?? Sparkles;
                              return (
                                <button key={d.type} draggable title={d.description}
                                  onDragStart={(e) => { e.dataTransfer.setData("text/x-inkot-widget", d.type); e.dataTransfer.effectAllowed = "copy"; tellDrag(true); }}
                                  onDragEnd={() => tellDrag(false)}
                                  onClick={() => insert(d.type, undefined)}
                                  className="group flex aspect-[4/3] cursor-grab flex-col items-center justify-center gap-2 rounded-lg border border-line p-2 text-center transition hover:border-flame hover:shadow-sm active:cursor-grabbing">
                                  <I className="size-6 text-ink/70 group-hover:text-flame" />
                                  <span className="text-xs font-medium leading-tight">{d.label}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {tab === "navigator" && (
                  <div className="p-3">
                    <p className="mb-2 px-1 text-xs text-muted">Drag to reorder. Click to edit. You can also drag sections directly on the page.</p>
                    <ul className="space-y-1">
                      {sections.map((s, i) => {
                        const I = ICONS[SECTION_BY_TYPE[s.type]?.icon ?? ""] ?? Sparkles;
                        return (
                          <li key={s.id} draggable
                            onDragStart={(e) => { dragFrom.current = i; e.dataTransfer.effectAllowed = "move"; }}
                            onDragOver={(e) => { e.preventDefault(); setDragOver(i); }}
                            onDragLeave={() => setDragOver((d) => (d === i ? null : d))}
                            onDrop={(e) => { e.preventDefault(); const f = dragFrom.current; if (f !== null && f !== i) update((p) => { const n = [...p]; const [x] = n.splice(f, 1); n.splice(i, 0, x); return n; }); dragFrom.current = null; setDragOver(null); }}
                            onDragEnd={() => { dragFrom.current = null; setDragOver(null); }}
                            className={cn("group flex items-center gap-1 rounded-lg border bg-white pr-1 transition",
                              dragOver === i ? "border-flame" : "border-transparent hover:border-line", !s.enabled && "opacity-50")}>
                            <span className="cursor-grab px-1 py-2.5 text-muted active:cursor-grabbing"><GripVertical className="size-4" /></span>
                            <I className="size-4 shrink-0 text-muted" />
                            <button onClick={() => select(s.id, true)} className="min-w-0 flex-1 py-1.5 pl-1 text-left">
                              <span className="block text-sm font-medium">{SECTION_BY_TYPE[s.type]?.label ?? s.type}</span>
                              <span className="block truncate text-[11px] text-muted">{summary(s)}</span>
                            </button>
                            <div className="flex opacity-0 group-hover:opacity-100">
                              <IconBtn label="Move up" disabled={i === 0} onClick={() => moveBy(s.id, -1)}><ArrowUp className="size-3.5" /></IconBtn>
                              <IconBtn label="Move down" disabled={i === sections.length - 1} onClick={() => moveBy(s.id, 1)}><ArrowDown className="size-3.5" /></IconBtn>
                              <IconBtn label={s.enabled ? "Hide" : "Show"} onClick={() => update((p) => p.map((x) => (x.id === s.id ? { ...x, enabled: !x.enabled } : x)))}>
                                {s.enabled ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}</IconBtn>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                    {sections.length === 0 && <p className="p-4 text-center text-sm text-muted">No sections yet.</p>}
                    <button onClick={() => setTab("widgets")} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-ink/30 py-3 text-sm font-medium hover:border-ink"><Plus className="size-4" />Add widget</button>
                  </div>
                )}
                {tab === "page" && (
                  <div className="space-y-4 p-4">
                    <PageSettings page={page} meta={meta} setMeta={setMeta} isHome={isHome} isLive={isLive}
                      onSaved={(slug) => { setMeta((m) => ({ ...m, slug })); reloadCanvas(); }}
                      onUnpublished={() => setIsLive(false)} />
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2 border-t border-line px-4 py-2 text-[11px] text-muted"><Clock className="size-3" />Changes save as a draft. Publish to go live.</div>
            </>
          )}
        </aside>

        {/* canvas */}
        <div className="relative flex min-w-0 flex-1 flex-col bg-[#e9e9eb]">
          <div className={cn("relative mx-auto h-full w-full transition-[max-width] duration-300", device !== "desktop" && "py-4")} style={{ maxWidth: DEVICE_W[device] }}>
            <div className={cn("relative h-full overflow-hidden bg-white", device !== "desktop" && "rounded-2xl shadow-xl ring-1 ring-black/10")}>
              {(["a", "b"] as const).map((k) => frames[k] > 0 && (
                <iframe key={`${k}-${frames[k]}`} ref={frameRefs[k]} src={`/preview/${meta.slug}?embed=1&edit=1&v=${frames[k]}`} title="Page canvas"
                  onLoad={() => setFrames((f) => (f.active === k ? f : { ...f, active: k }))}
                  className={cn("absolute inset-0 size-full", frames.active === k ? "z-10" : "pointer-events-none z-0 opacity-0")} />
              ))}
              {dragging && <div className="pointer-events-none absolute inset-0 z-20 ring-4 ring-inset ring-flame/40" />}
            </div>
          </div>
          {status === "saving" && <div className="absolute right-4 top-4 z-30 rounded-full bg-ink/80 px-2.5 py-1 text-[11px] text-white">Updating…</div>}
        </div>
      </div>
    </div>
  );
}

function TopBtn({ children, label, onClick, disabled }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return <button title={label} aria-label={label} disabled={disabled} onClick={onClick} className="rounded p-1.5 text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-30">{children}</button>;
}

function IconBtn({ children, label, onClick, disabled, danger }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={cn("rounded p-1.5 text-muted disabled:opacity-25", danger ? "hover:text-flame" : "hover:bg-paper hover:text-ink")}>{children}</button>
  );
}

// ----------------------------------------------------------------- forms
function SectionForm({ section, onChange, collections, categories, products }: {
  section: Section; onChange: (key: string, value: unknown) => void; collections: Opt[]; categories: Opt[]; products: Opt[];
}) {
  const def = SECTION_BY_TYPE[section.type];
  const s = section.settings;
  if (!def) return <p className="text-sm text-muted">Unknown section.</p>;
  return (
    <div className="space-y-4">
      {def.fields.filter((f) => !def.showIf?.[f.key] || def.showIf[f.key](s)).map((f) => (
        <FieldInput key={f.key} f={f} value={s[f.key]} onChange={(v) => onChange(f.key, v)} collections={collections} categories={categories} products={products} />
      ))}
    </div>
  );
}

/** Ghana is on GMT all year, so the stored ISO time is the same as local time. */
const toLocalInput = (iso: string) => (iso ? iso.slice(0, 16) : "");

function FieldInput({ f, value, onChange, collections, categories, products }: {
  f: Field; value: unknown; onChange: (v: unknown) => void; collections: Opt[]; categories: Opt[]; products: Opt[];
}) {
  const str = typeof value === "string" ? value : "";
  switch (f.type) {
    case "text":
    case "link":
      return <div><Label help={f.help}>{f.label}</Label><input className={inputCls} value={str} placeholder={"placeholder" in f ? f.placeholder : undefined} onChange={(e) => onChange(e.target.value)} /></div>;
    case "textarea":
      return <div><Label help={f.help}>{f.label}</Label><textarea rows={4} className={inputCls} value={str} onChange={(e) => onChange(e.target.value)} /></div>;
    case "select":
      return (
        <div><Label help={f.help}>{f.label}</Label>
          {f.options.length <= 4
            ? <Segmented value={str || f.options[0].value} options={f.options} onChange={onChange} />
            : f.options.length <= 6 && f.options.every((o) => o.label.length <= 8)
              ? <Segmented value={str || f.options[0].value} options={f.options} onChange={onChange} />
              : <select className={inputCls} value={str} onChange={(e) => onChange(e.target.value)}>{f.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>}
        </div>
      );
    case "range": {
      const n = typeof value === "number" ? value : Number(value) || f.min;
      return (
        <div><Label help={f.help}>{f.label} · {n}{f.unit ?? ""}</Label>
          <input type="range" min={f.min} max={f.max} step={f.step ?? 1} value={n} onChange={(e) => onChange(Number(e.target.value))} className="w-full accent-ink" /></div>
      );
    }
    case "toggle":
      return <Toggle label={f.label} help={f.help} checked={f.key.startsWith("hide") ? value === true : value !== false} onChange={onChange} />;
    case "image":
    case "video":
      return <MediaInput kind={f.type} label={f.label} help={f.help} recommended={f.recommended} value={str} onChange={onChange} />;
    case "color":
      return (
        <div>
          <ColorInput label={f.label} help={f.help} value={str} onChange={onChange} />
          {str && <button type="button" onClick={() => onChange("")} className="mt-1 text-xs text-muted underline">Clear colour</button>}
        </div>
      );
    case "datetime":
      return (
        <div><Label help={f.help}>{f.label}</Label>
          <input type="datetime-local" className={inputCls} value={toLocalInput(str)} onChange={(e) => onChange(e.target.value ? `${e.target.value}:00Z` : "")} /></div>
      );
    case "collection":
    case "category":
    case "product": {
      const opts = f.type === "collection" ? collections : f.type === "category" ? categories : products;
      return (
        <div><Label help={f.help}>{f.label}</Label>
          <select className={inputCls} value={str} onChange={(e) => onChange(e.target.value)}>
            <option value="">{f.type === "product" ? "First featured product" : "Choose…"}</option>{opts.map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}
          </select></div>
      );
    }
    case "list": {
      const items = Array.isArray(value) ? (value as Record<string, unknown>[]) : [];
      const setItem = (i: number, k: string, v: unknown) => onChange(items.map((it, j) => (j === i ? { ...it, [k]: v } : it)));
      const moveItem = (i: number, d: number) => { const n = [...items]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); onChange(n); };
      return (
        <div>
          <Label help={f.help}>{f.label}</Label>
          <div className="space-y-2">
            {items.map((it, i) => (
              <details key={i} className="group rounded-lg border border-line" open={items.length <= 2}>
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2 text-sm">
                  <span className="flex-1 truncate font-medium">{(Object.values(it).find((v) => typeof v === "string" && v && v.length > 2 && !v.startsWith("/") && !v.startsWith("http")) as string) || `${f.itemLabel} ${i + 1}`}</span>
                  <IconBtn label="Move up" disabled={i === 0} onClick={() => moveItem(i, -1)}><ArrowUp className="size-3.5" /></IconBtn>
                  <IconBtn label="Move down" disabled={i === items.length - 1} onClick={() => moveItem(i, 1)}><ArrowDown className="size-3.5" /></IconBtn>
                  <IconBtn label="Remove" danger onClick={() => onChange(items.filter((_, j) => j !== i))}><X className="size-3.5" /></IconBtn>
                </summary>
                <div className="space-y-3 border-t border-line p-3">
                  {f.fields.map((sub) => (
                    <FieldInput key={sub.key} f={sub} value={it[sub.key]} onChange={(v) => setItem(i, sub.key, v)} collections={collections} categories={categories} products={products} />
                  ))}
                </div>
              </details>
            ))}
          </div>
          {(!f.max || items.length < f.max) && (
            <button type="button" onClick={() => onChange([...items, Object.fromEntries(f.fields.map((x) => [x.key, x.type === "select" ? x.options[0].value : ""]))])}
              className="btn-outline btn-sm mt-2"><Plus className="size-3.5" />Add {f.itemLabel.toLowerCase()}</button>
          )}
        </div>
      );
    }
  }
}

type Meta = { title: string; slug: string; seo_title: string; seo_description: string; hide_header: boolean; hide_footer: boolean };

function PageSettings({ page, meta, setMeta, isHome, isLive, onSaved, onUnpublished }: {
  page: SitePage; isHome: boolean; isLive: boolean; meta: Meta;
  setMeta: React.Dispatch<React.SetStateAction<Meta>>; onSaved: (slug: string) => void; onUnpublished: () => void;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const set = (k: keyof Meta, v: string | boolean) => { setMsg(null); setMeta((m) => ({ ...m, [k]: v })); };
  return (
    <>
      <Panel>
        <div><Label>Page name</Label><input className={inputCls} value={meta.title} onChange={(e) => set("title", e.target.value)} /></div>
        {!isHome && (
          <div><Label help="Changing this breaks old links to the page.">Web address</Label>
            <div className="flex items-center rounded-lg border border-line bg-paper pl-3 text-sm text-muted">/pages/
              <input className="w-full rounded-r-lg border-0 bg-white px-2 py-2 text-ink focus:outline-none" value={meta.slug}
                onChange={(e) => set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))} /></div></div>
        )}
      </Panel>
      {!isHome && (
        <Panel title="Landing page options" description="Hide the shop menu and footer to keep visitors focused on one offer.">
          <Toggle label="Hide header" checked={meta.hide_header} onChange={(v) => set("hide_header", v)} />
          <Toggle label="Hide footer" checked={meta.hide_footer} onChange={(v) => set("hide_footer", v)} />
        </Panel>
      )}
      <Panel title="Search & sharing" description={isHome ? "Leave empty to use the store-wide title and description." : undefined}>
        <div><Label>SEO title</Label><input className={inputCls} value={meta.seo_title} placeholder={meta.title} onChange={(e) => set("seo_title", e.target.value)} /></div>
        <div><Label>SEO description</Label><textarea rows={3} className={inputCls} value={meta.seo_description} onChange={(e) => set("seo_description", e.target.value)} /></div>
      </Panel>
      {msg && <p className="text-xs text-muted">{msg}</p>}
      <button disabled={pending} className="btn-primary btn-sm w-full"
        onClick={() => start(async () => { const r = await savePageSettings(page.id, meta); if (r.error) setMsg(r.error); else { setMsg("Page settings saved."); onSaved(r.slug ?? meta.slug); } })}>
        {pending && <Loader2 className="size-3.5 animate-spin" />}Save page settings</button>
      {!isHome && isLive && (
        <button className="btn-outline btn-sm w-full" onClick={() => start(async () => { const r = await unpublishPage(page.id); if (r.error) setMsg(r.error); else { onUnpublished(); setMsg("Page taken offline. It is kept as a draft."); } })}>
          Unpublish (take offline)</button>
      )}
    </>
  );
}
