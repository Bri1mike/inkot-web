"use client";
import { useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronDown, Plus, RotateCcw, Trash2 } from "lucide-react";
import type { MegaMenu, MenuColumn, MenuLink, NavLink, Theme } from "@/lib/site-types";
import { MEDIA_GUIDE } from "@/lib/site-sections";
import { field, Label, MediaInput, Panel, Toggle } from "./ui";
import { cn } from "@/lib/utils";

export type LinkSuggestion = { href: string; label: string };

/** Datalist of ready-made links (categories per department, collections, pages) used by every link box. */
export function LinkSuggestions({ id, items }: { id: string; items: LinkSuggestion[] }) {
  return <datalist id={id}>{items.map((s) => <option key={s.href} value={s.href} label={s.label} />)}</datalist>;
}

function move<T>(arr: T[], i: number, d: number): T[] { const n = [...arr]; const [x] = n.splice(i, 1); n.splice(i + d, 0, x); return n; }

function Links({ links, onChange, max, listId }: { links: MenuLink[]; onChange: (l: MenuLink[]) => void; max: number; listId: string }) {
  return (
    <div className="space-y-2">
      {links.map((l, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <input className={cn(field, "sm:w-44")} placeholder="Label" value={l.label} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          <input className={cn(field, "font-mono text-xs")} list={listId} placeholder="/shop?dept=men&category=shirts" value={l.href} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, href: e.target.value } : x)))} />
          <input className={cn(field, "sm:w-20")} placeholder="Badge" value={l.badge ?? ""} onChange={(e) => onChange(links.map((x, j) => (j === i ? { ...x, badge: e.target.value || undefined } : x)))} />
          <div className="flex shrink-0">
            <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => onChange(move(links, i, -1))} className="p-1.5 text-muted hover:text-ink disabled:opacity-30"><ArrowUp className="size-4" /></button>
            <button type="button" aria-label="Move down" disabled={i === links.length - 1} onClick={() => onChange(move(links, i, 1))} className="p-1.5 text-muted hover:text-ink disabled:opacity-30"><ArrowDown className="size-4" /></button>
            <button type="button" aria-label="Remove link" onClick={() => onChange(links.filter((_, j) => j !== i))} className="p-1.5 text-muted hover:text-flame"><Trash2 className="size-4" /></button>
          </div>
        </div>
      ))}
      {links.length < max && <button type="button" onClick={() => onChange([...links, { label: "", href: "" }])} className="btn-outline btn-sm"><Plus className="size-3.5" />Add link</button>}
    </div>
  );
}

function ColumnEditor({ col, index, total, onChange, onMove, onRemove, listId }: {
  col: MenuColumn; index: number; total: number; onChange: (c: MenuColumn) => void; onMove: (d: number) => void; onRemove: () => void; listId: string;
}) {
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="mb-3 flex flex-wrap items-center gap-2 sm:flex-nowrap">
        <input className={cn(field, "font-semibold sm:w-44")} placeholder="Column heading" value={col.title} onChange={(e) => onChange({ ...col, title: e.target.value })} />
        <input className={cn(field, "font-mono text-xs")} list={listId} placeholder="Heading link (optional)" value={col.href ?? ""} onChange={(e) => onChange({ ...col, href: e.target.value || undefined })} />
        <div className="flex shrink-0">
          <button type="button" aria-label="Move column left" disabled={index === 0} onClick={() => onMove(-1)} className="p-1.5 text-muted hover:text-ink disabled:opacity-30"><ArrowLeft className="size-4" /></button>
          <button type="button" aria-label="Move column right" disabled={index === total - 1} onClick={() => onMove(1)} className="p-1.5 text-muted hover:text-ink disabled:opacity-30"><ArrowRight className="size-4" /></button>
          <button type="button" aria-label="Remove column" onClick={onRemove} className="p-1.5 text-muted hover:text-flame"><Trash2 className="size-4" /></button>
        </div>
      </div>
      <Links links={col.links} max={12} listId={listId} onChange={(links) => onChange({ ...col, links })} />
    </div>
  );
}

function MegaMenuEditor({ menu, onChange, onReset, listId }: { menu: MegaMenu; onChange: (m: MegaMenu) => void; onReset: () => void; listId: string }) {
  const cols = menu.columns;
  const setCols = (columns: MenuColumn[]) => onChange({ ...menu, columns });
  return (
    <div className="space-y-3">
      {cols.map((c, i) => (
        <ColumnEditor key={i} col={c} index={i} total={cols.length} listId={listId}
          onChange={(nc) => setCols(cols.map((x, j) => (j === i ? nc : x)))}
          onMove={(d) => setCols(move(cols, i, d))}
          onRemove={() => setCols(cols.filter((_, j) => j !== i))} />
      ))}
      <div className="flex flex-wrap gap-2">
        {cols.length < 5 && <button type="button" onClick={() => setCols([...cols, { title: "New column", links: [] }])} className="btn-outline btn-sm"><Plus className="size-3.5" />Add column</button>}
        <button type="button" onClick={onReset} className="btn-outline btn-sm"><RotateCcw className="size-3.5" />Reset to the suggested menu</button>
      </div>
      <div className="rounded-lg border border-line p-3">
        <Toggle label="Show a promo card on the right" checked={menu.promo.enabled} onChange={(enabled) => onChange({ ...menu, promo: { ...menu.promo, enabled } })} />
        {menu.promo.enabled && (
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div><Label>Title</Label><input className={field} value={menu.promo.title} onChange={(e) => onChange({ ...menu, promo: { ...menu.promo, title: e.target.value } })} /></div>
            <div><Label>Link</Label><input className={cn(field, "font-mono text-xs")} list={listId} value={menu.promo.href} onChange={(e) => onChange({ ...menu, promo: { ...menu.promo, href: e.target.value } })} /></div>
            <div className="sm:col-span-2"><Label>Short text</Label><input className={field} value={menu.promo.text} onChange={(e) => onChange({ ...menu, promo: { ...menu.promo, text: e.target.value } })} /></div>
            <div className="sm:col-span-2">
              <MediaInput kind="image" label="Image (optional)" value={menu.promo.imageUrl ?? ""} onChange={(v) => onChange({ ...menu, promo: { ...menu.promo, imageUrl: v || null } })} recommended={MEDIA_GUIDE.square} maxWidth={1200} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/** Top menu links, each with an optional small dropdown. */
export function NavEditor({ nav, onChange, listId }: { nav: NavLink[]; onChange: (n: NavLink[]) => void; listId: string }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="space-y-2">
      {nav.map((l, i) => (
        <div key={i} className="rounded-lg border border-line p-2">
          <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
            <input className={cn(field, "sm:w-40")} placeholder="Label" value={l.label} onChange={(e) => onChange(nav.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
            <input className={cn(field, "font-mono text-xs")} list={listId} placeholder="/shop" value={l.href} onChange={(e) => onChange(nav.map((x, j) => (j === i ? { ...x, href: e.target.value } : x)))} />
            <input className={cn(field, "sm:w-24")} placeholder="Badge" value={l.badge ?? ""} onChange={(e) => onChange(nav.map((x, j) => (j === i ? { ...x, badge: e.target.value || undefined } : x)))} />
            <div className="flex shrink-0">
              <button type="button" onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i}
                className="flex items-center gap-1 whitespace-nowrap px-2 py-1.5 text-xs font-semibold text-muted hover:text-ink">
                Dropdown{l.children?.length ? ` (${l.children.length})` : ""}<ChevronDown className={cn("size-3.5 transition", open === i && "rotate-180")} />
              </button>
              <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => onChange(move(nav, i, -1))} className="p-1.5 text-muted hover:text-ink disabled:opacity-30"><ArrowUp className="size-4" /></button>
              <button type="button" aria-label="Move down" disabled={i === nav.length - 1} onClick={() => onChange(move(nav, i, 1))} className="p-1.5 text-muted hover:text-ink disabled:opacity-30"><ArrowDown className="size-4" /></button>
              <button type="button" aria-label="Remove" onClick={() => onChange(nav.filter((_, j) => j !== i))} className="p-1.5 text-muted hover:text-flame"><Trash2 className="size-4" /></button>
            </div>
          </div>
          {open === i && (
            <div className="mt-3 border-l-2 border-line pl-3">
              <p className="mb-2 text-xs text-muted">Links shown when someone hovers “{l.label || "this item"}”. Leave empty for no dropdown.</p>
              <Links links={l.children ?? []} max={12} listId={listId} onChange={(children) => onChange(nav.map((x, j) => (j === i ? { ...x, children: children.length ? children : undefined } : x)))} />
            </div>
          )}
        </div>
      ))}
      {nav.length < 10 && <button type="button" onClick={() => onChange([...nav, { label: "", href: "" }])} className="btn-outline btn-sm"><Plus className="size-3.5" />Add menu item</button>}
    </div>
  );
}

export function MenusTab({ menus, defaults, onChange, listId }: { menus: Theme["menus"]; defaults: Theme["menus"]; onChange: (m: Theme["menus"]) => void; listId: string }) {
  const [dept, setDept] = useState<"women" | "men">("women");
  return (
    <div className="space-y-4">
      <Panel title="Women & Men dropdowns" description="These open when someone hovers Women or Men in the header (and appear as expandable lists in the mobile menu). Each column has a heading and links. Start typing in a link box to pick a category or collection.">
        <Toggle label="Hide links to categories with nothing in stock" help="Keeps the menu tidy while you're still adding products. Links come back automatically when a category has products for that department."
          checked={menus.hideEmpty} onChange={(hideEmpty) => onChange({ ...menus, hideEmpty })} />
        <div className="flex gap-1 rounded-lg bg-paper p-1">
          {(["women", "men"] as const).map((d) => (
            <button key={d} type="button" onClick={() => setDept(d)} className={cn("flex-1 rounded-md px-3 py-1.5 text-sm font-semibold", dept === d ? "bg-white shadow-sm" : "text-muted")}>
              {d === "women" ? "Women" : "Men"} ({menus[d].columns.length} columns)
            </button>
          ))}
        </div>
        <MegaMenuEditor key={dept} menu={menus[dept]} listId={listId}
          onChange={(m) => onChange({ ...menus, [dept]: m })}
          onReset={() => onChange({ ...menus, [dept]: defaults[dept] })} />
      </Panel>
    </div>
  );
}
