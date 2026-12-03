"use client";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown, ArrowLeft, ArrowUp, ChevronRight, Copy, Eye, EyeOff, ExternalLink, GripVertical, Loader2, Monitor,
  Plus, RefreshCw, Settings2, Smartphone, Trash2, X,
} from "lucide-react";
import type { Section, SectionType, SitePage } from "@/lib/site-types";
import { SECTION_BY_TYPE, SECTION_DEFS, newSection, type Field } from "@/lib/site-sections";
import { discardDraft, publishPage, saveDraft, savePageSettings, unpublishPage } from "../../actions";
import { field as inputCls, Label, MediaInput, Panel, Segmented, Toggle } from "../../ui";
import { cn } from "@/lib/utils";

type Opt = { slug: string; name: string };
type Status = "saved" | "saving" | "unsaved" | "error";

function summary(s: Section) {
  const st = s.settings as Record<string, unknown>;
  const text = [st.heading, st.title, st.eyebrow, st.text].find((v) => typeof v === "string" && v.trim()) as string | undefined;
  return text ? text.replace(/\*/g, "").slice(0, 48) : SECTION_BY_TYPE[s.type]?.description ?? "";
}

export function PageBuilder({ page, initialSections, hasDraft, collections, categories }: {
  page: SitePage; initialSections: Section[]; hasDraft: boolean; collections: Opt[]; categories: Opt[];
}) {
  const router = useRouter();
  const [sections, setSections] = useState<Section[]>(initialSections);
  const [selected, setSelected] = useState<string | null>(null);
  const [panel, setPanel] = useState<"sections" | "add" | "settings">("sections");
  const [status, setStatus] = useState<Status>("saved");
  const [draftExists, setDraftExists] = useState(hasDraft);
  const [device, setDevice] = useState<"desktop" | "mobile">("desktop");
  const [previewKey, setPreviewKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [publishing, startPublish] = useTransition();
  const [meta, setMeta] = useState({
    title: page.title, slug: page.slug, seo_title: page.seo_title ?? "", seo_description: page.seo_description ?? "",
    hide_header: page.hide_header, hide_footer: page.hide_footer,
  });
  const [isLive, setIsLive] = useState(page.status === "published");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef(sections);
  const dragFrom = useRef<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const isHome = page.kind === "home";

  // Autosave the draft shortly after each change, then refresh the preview.
  const flush = useCallback(async () => {
    setStatus("saving");
    const res = await saveDraft(page.id, latest.current);
    if (res.error) { setStatus("error"); setError(res.error); return false; }
    setStatus("saved"); setDraftExists(true); setError(null); setPreviewKey((k) => k + 1);
    return true;
  }, [page.id]);

  const update = (next: Section[] | ((p: Section[]) => Section[])) => {
    setSections((prev) => {
      const val = typeof next === "function" ? next(prev) : next;
      latest.current = val;
      return val;
    });
    setStatus("unsaved"); setNotice(null);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 900);
  };

  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (status === "unsaved" || status === "saving") { e.preventDefault(); } };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [status]);

  const sel = sections.find((s) => s.id === selected) ?? null;
  const setSetting = (id: string, key: string, value: unknown) =>
    update((p) => p.map((s) => (s.id === id ? { ...s, settings: { ...s.settings, [key]: value } } : s)));
  const move = (from: number, to: number) => {
    if (to < 0 || to >= sections.length || from === to) return;
    update((p) => { const n = [...p]; const [x] = n.splice(from, 1); n.splice(to, 0, x); return n; });
  };
  const add = (type: SectionType) => {
    const s = newSection(type);
    const at = sel ? sections.findIndex((x) => x.id === sel.id) + 1 : sections.length;
    update((p) => [...p.slice(0, at), s, ...p.slice(at)]);
    setSelected(s.id); setPanel("sections");
  };

  function publish() {
    if (timer.current) clearTimeout(timer.current);
    setError(null);
    startPublish(async () => {
      const res = await publishPage(page.id, latest.current);
      if (res.error) { setError(res.error); return; }
      setStatus("saved"); setDraftExists(false); setIsLive(true);
      setNotice("Published — visitors now see this version."); setPreviewKey((k) => k + 1);
    });
  }

  async function discard() {
    if (!confirm("Throw away your unpublished changes and go back to the live version?")) return;
    if (timer.current) clearTimeout(timer.current);
    const res = await discardDraft(page.id);
    if (res.error) return setError(res.error);
    setDraftExists(false);
    router.refresh();
    setSections(page.sections ?? []); latest.current = page.sections ?? []; setStatus("saved"); setPreviewKey((k) => k + 1);
  }

  const publicUrl = isHome ? "/" : `/pages/${meta.slug}`;

  return (
    <div className="-m-4 flex min-h-[calc(100vh-0px)] flex-col sm:-m-6 lg:-m-8">
      {/* toolbar */}
      <div className="sticky top-0 z-30 flex flex-wrap items-center gap-3 border-b border-line bg-white px-4 py-2.5">
        <Link href="/admin/design/pages" className="flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" />Pages</Link>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{meta.title}</p>
          <p className="font-mono text-[11px] text-muted">{publicUrl}</p>
        </div>
        <span className={cn("badge", isLive ? "bg-olive/10 text-olive" : "bg-ink/5 text-muted")}>{isLive ? "Live" : "Not published"}</span>
        <span className="text-xs text-muted">
          {status === "saving" ? "Saving draft…" : status === "unsaved" ? "Unsaved…" : status === "error" ? <span className="text-flame">Not saved</span>
            : draftExists ? "Draft saved · not published yet" : "Up to date"}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <Segmented value={device} onChange={setDevice} options={[{ value: "desktop", label: "Desktop" }, { value: "mobile", label: "Mobile" }]} />
          <a href={`/preview/${meta.slug}`} target="_blank" className="btn-outline btn-sm" title="Open the draft in a new tab"><ExternalLink className="size-3.5" />Preview</a>
          {draftExists && <button onClick={discard} className="btn-outline btn-sm">Discard changes</button>}
          <button onClick={publish} disabled={publishing || status === "saving"} className="btn-accent btn-sm">
            {publishing && <Loader2 className="size-3.5 animate-spin" />}{isLive ? "Publish changes" : "Publish page"}
          </button>
        </div>
        {(error || notice) && <p className={cn("w-full text-xs", error ? "text-flame" : "text-olive")}>{error ?? notice}</p>}
      </div>

      <div className="grid flex-1 lg:grid-cols-[380px_1fr]">
        {/* left panel */}
        <aside className="border-r border-line bg-white lg:h-[calc(100vh-57px)] lg:overflow-y-auto">
          {panel === "add" ? (
            <div className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Add a section</h2>
                <button onClick={() => setPanel("sections")} aria-label="Close"><X className="size-4" /></button>
              </div>
              <div className="space-y-2">
                {SECTION_DEFS.map((d) => (
                  <button key={d.type} onClick={() => add(d.type)} className="w-full rounded-lg border border-line p-3 text-left hover:border-ink">
                    <span className="block text-sm font-semibold">{d.label}</span>
                    <span className="text-xs text-muted">{d.description}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : panel === "settings" ? (
            <div className="space-y-4 p-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Page settings</h2>
                <button onClick={() => setPanel("sections")} aria-label="Close"><X className="size-4" /></button>
              </div>
              <PageSettings page={page} meta={meta} setMeta={setMeta} isHome={isHome} isLive={isLive}
                onSaved={(slug) => { setMeta((m) => ({ ...m, slug })); setPreviewKey((k) => k + 1); }}
                onUnpublished={() => setIsLive(false)} />
            </div>
          ) : sel ? (
            <div className="p-4">
              <button onClick={() => setSelected(null)} className="mb-3 flex items-center gap-1 text-xs text-muted hover:text-ink"><ArrowLeft className="size-3.5" />All sections</button>
              <h2 className="text-base font-bold">{SECTION_BY_TYPE[sel.type].label}</h2>
              <p className="mb-4 text-xs text-muted">{SECTION_BY_TYPE[sel.type].description}</p>
              <SectionForm section={sel} onChange={(k, v) => setSetting(sel.id, k, v)} collections={collections} categories={categories} />
            </div>
          ) : (
            <div className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Sections</h2>
                <button onClick={() => setPanel("settings")} className="flex items-center gap-1 text-xs text-muted hover:text-ink"><Settings2 className="size-3.5" />Page settings</button>
              </div>
              <p className="mb-3 text-xs text-muted">Drag to reorder. Click a section to edit it.</p>
              <ul className="space-y-1.5">
                {sections.map((s, i) => (
                  <li key={s.id} draggable
                    onDragStart={(e) => { dragFrom.current = i; e.dataTransfer.effectAllowed = "move"; }}
                    onDragOver={(e) => { e.preventDefault(); setDragOver(i); }}
                    onDragLeave={() => setDragOver((d) => (d === i ? null : d))}
                    onDrop={(e) => { e.preventDefault(); if (dragFrom.current !== null) move(dragFrom.current, i); dragFrom.current = null; setDragOver(null); }}
                    onDragEnd={() => { dragFrom.current = null; setDragOver(null); }}
                    className={cn("group flex items-center gap-1 rounded-lg border bg-white pr-1 transition",
                      dragOver === i ? "border-flame" : "border-line hover:border-ink/40", !s.enabled && "opacity-50")}>
                    <span className="cursor-grab px-1.5 py-3 text-muted active:cursor-grabbing"><GripVertical className="size-4" /></span>
                    <button onClick={() => setSelected(s.id)} className="min-w-0 flex-1 py-2 text-left">
                      <span className="block text-sm font-medium">{SECTION_BY_TYPE[s.type]?.label ?? s.type}</span>
                      <span className="block truncate text-xs text-muted">{summary(s)}</span>
                    </button>
                    <div className="flex opacity-60 group-hover:opacity-100">
                      <IconBtn label="Move up" disabled={i === 0} onClick={() => move(i, i - 1)}><ArrowUp className="size-3.5" /></IconBtn>
                      <IconBtn label="Move down" disabled={i === sections.length - 1} onClick={() => move(i, i + 1)}><ArrowDown className="size-3.5" /></IconBtn>
                      <IconBtn label={s.enabled ? "Hide" : "Show"} onClick={() => update((p) => p.map((x) => (x.id === s.id ? { ...x, enabled: !x.enabled } : x)))}>
                        {s.enabled ? <Eye className="size-3.5" /> : <EyeOff className="size-3.5" />}</IconBtn>
                      <IconBtn label="Duplicate" onClick={() => update((p) => { const c = { ...structuredClone(s), id: newSection(s.type).id }; return [...p.slice(0, i + 1), c, ...p.slice(i + 1)]; })}><Copy className="size-3.5" /></IconBtn>
                      <IconBtn label="Delete" danger onClick={() => { if (confirm(`Delete this ${SECTION_BY_TYPE[s.type]?.label ?? "section"}?`)) update((p) => p.filter((x) => x.id !== s.id)); }}><Trash2 className="size-3.5" /></IconBtn>
                    </div>
                    <ChevronRight className="size-4 shrink-0 text-muted" />
                  </li>
                ))}
              </ul>
              <button onClick={() => setPanel("add")} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-ink/30 py-3 text-sm font-medium hover:border-ink">
                <Plus className="size-4" />Add section</button>
            </div>
          )}
        </aside>

        {/* live preview */}
        <div className="flex flex-col bg-paper p-4 lg:h-[calc(100vh-57px)]">
          <div className="mb-2 flex items-center justify-between text-xs text-muted">
            <span className="flex items-center gap-1.5">{device === "desktop" ? <Monitor className="size-3.5" /> : <Smartphone className="size-3.5" />}Live preview of your draft</span>
            <button onClick={() => setPreviewKey((k) => k + 1)} className="flex items-center gap-1 hover:text-ink"><RefreshCw className="size-3" />Refresh</button>
          </div>
          <div className={cn("relative mx-auto w-full flex-1 overflow-hidden rounded-xl border border-line bg-white shadow-sm transition-all",
            device === "mobile" ? "max-w-[390px]" : "")} style={{ minHeight: 560 }}>
            {status === "saving" && <div className="absolute right-3 top-3 z-10 rounded-full bg-ink/80 px-2 py-1 text-[10px] text-white">Updating…</div>}
            <iframe key={previewKey} src={`/preview/${meta.slug}?embed=1`} title="Page preview" className="absolute inset-0 size-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

function IconBtn({ children, label, onClick, disabled, danger }: { children: React.ReactNode; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={(e) => { e.stopPropagation(); onClick(); }}
      className={cn("rounded p-1.5 text-muted disabled:opacity-25", danger ? "hover:text-flame" : "hover:bg-paper hover:text-ink")}>{children}</button>
  );
}

// ----------------------------------------------------------------- forms
function SectionForm({ section, onChange, collections, categories }: {
  section: Section; onChange: (key: string, value: unknown) => void; collections: Opt[]; categories: Opt[];
}) {
  const def = SECTION_BY_TYPE[section.type];
  const s = section.settings;
  return (
    <div className="space-y-4">
      {def.fields.filter((f) => !def.showIf?.[f.key] || def.showIf[f.key](s)).map((f) => (
        <FieldInput key={f.key} f={f} value={s[f.key]} onChange={(v) => onChange(f.key, v)} collections={collections} categories={categories} />
      ))}
    </div>
  );
}

function FieldInput({ f, value, onChange, collections, categories }: {
  f: Field; value: unknown; onChange: (v: unknown) => void; collections: Opt[]; categories: Opt[];
}) {
  const str = typeof value === "string" ? value : "";
  switch (f.type) {
    case "text":
    case "link":
      return <div><Label help={f.help}>{f.label}</Label><input className={inputCls} value={str} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} /></div>;
    case "textarea":
      return <div><Label help={f.help}>{f.label}</Label><textarea rows={4} className={inputCls} value={str} onChange={(e) => onChange(e.target.value)} /></div>;
    case "select":
      return (
        <div><Label help={f.help}>{f.label}</Label>
          {f.options.length <= 4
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
      return <Toggle label={f.label} help={f.help} checked={value !== false} onChange={onChange} />;
    case "image":
    case "video":
      return <MediaInput kind={f.type} label={f.label} help={f.help} recommended={f.recommended} value={str} onChange={onChange} />;
    case "collection":
    case "category": {
      const opts = f.type === "collection" ? collections : categories;
      return (
        <div><Label help={f.help}>{f.label}</Label>
          <select className={inputCls} value={str} onChange={(e) => onChange(e.target.value)}>
            <option value="">Choose…</option>{opts.map((o) => <option key={o.slug} value={o.slug}>{o.name}</option>)}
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
                  <ChevronRight className="size-3.5 transition group-open:rotate-90" />
                  <span className="flex-1 truncate font-medium">{(Object.values(it).find((v) => typeof v === "string" && v && v.length > 2) as string) || `${f.itemLabel} ${i + 1}`}</span>
                  <IconBtn label="Move up" disabled={i === 0} onClick={() => moveItem(i, -1)}><ArrowUp className="size-3.5" /></IconBtn>
                  <IconBtn label="Move down" disabled={i === items.length - 1} onClick={() => moveItem(i, 1)}><ArrowDown className="size-3.5" /></IconBtn>
                  <IconBtn label="Remove" danger onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 className="size-3.5" /></IconBtn>
                </summary>
                <div className="space-y-3 border-t border-line p-3">
                  {f.fields.map((sub) => (
                    <FieldInput key={sub.key} f={sub} value={it[sub.key]} onChange={(v) => setItem(i, sub.key, v)} collections={collections} categories={categories} />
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

function PageSettings({ page, meta, setMeta, isHome, isLive, onSaved, onUnpublished }: {
  page: SitePage; isHome: boolean; isLive: boolean;
  meta: { title: string; slug: string; seo_title: string; seo_description: string; hide_header: boolean; hide_footer: boolean };
  setMeta: React.Dispatch<React.SetStateAction<{ title: string; slug: string; seo_title: string; seo_description: string; hide_header: boolean; hide_footer: boolean }>>;
  onSaved: (slug: string) => void; onUnpublished: () => void;
}) {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const set = (k: keyof typeof meta, v: string | boolean) => { setMsg(null); setMeta((m) => ({ ...m, [k]: v })); };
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
