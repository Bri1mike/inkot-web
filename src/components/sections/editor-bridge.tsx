"use client";
import { useEffect, useRef, useState } from "react";
import { SECTION_BY_TYPE } from "@/lib/site-sections";
import type { SectionType } from "@/lib/site-types";

/**
 * Runs inside the page builder's preview iframe. Outlines sections on hover,
 * selects on click, and handles drag-and-drop (new widgets from the panel or
 * moving sections within the page). Talks to the builder via postMessage.
 */
type Box = { id: string; type: string; top: number; left: number; width: number; height: number };

export function EditorBridge({ slug }: { slug: string }) {
  const [hover, setHover] = useState<Box | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [selBox, setSelBox] = useState<Box | null>(null);
  const [drop, setDrop] = useState<{ index: number; y: number } | null>(null);
  const [dragging, setDragging] = useState<null | "new" | "move">(null);
  const moveFrom = useRef<number | null>(null);
  const key = `inkot-preview-scroll:${slug}`;

  const post = (msg: Record<string, unknown>) => window.parent?.postMessage({ source: "inkot-canvas", ...msg }, window.location.origin);
  const sections = () => Array.from(document.querySelectorAll<HTMLElement>("[data-section-id]"));
  const boxOf = (el: HTMLElement): Box => {
    const r = el.getBoundingClientRect();
    return { id: el.dataset.sectionId!, type: el.dataset.sectionType!, top: r.top, left: r.left, width: r.width, height: r.height };
  };
  const indexAt = (y: number) => {
    const els = sections();
    for (let i = 0; i < els.length; i++) { const r = els[i].getBoundingClientRect(); if (y < r.top + r.height / 2) return { index: i, y: r.top }; }
    const last = els[els.length - 1]?.getBoundingClientRect();
    return { index: els.length, y: last ? last.bottom : 80 };
  };

  useEffect(() => {
    if (window.parent === window) return;
    document.documentElement.classList.add("inkot-editing");
    // Keep the scroll position across live reloads.
    try { const y = Number(sessionStorage.getItem(key)); if (y) window.scrollTo(0, y); } catch {}
    const onScroll = () => { try { sessionStorage.setItem(key, String(window.scrollY)); } catch {} setHover(null); refreshSel(); };
    const refreshSel = () => setSelected((id) => { const el = id ? document.querySelector<HTMLElement>(`[data-section-id="${id}"]`) : null; setSelBox(el ? boxOf(el) : null); return id; });

    const onMove = (e: MouseEvent) => {
      const el = (e.target as HTMLElement).closest<HTMLElement>("[data-section-id]");
      setHover(el ? boxOf(el) : null);
    };
    const onClick = (e: MouseEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("[data-editor-ui]")) return;
      const el = t.closest<HTMLElement>("[data-section-id]");
      // In the editor, clicks select instead of following links or submitting forms.
      if (t.closest("a, button, form, input, select, textarea, summary, label")) e.preventDefault();
      if (el) { post({ type: "select", id: el.dataset.sectionId }); }
    };
    const onSubmit = (e: Event) => e.preventDefault();
    const onMsg = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.data?.source !== "inkot-builder") return;
      const d = e.data;
      if (d.type === "selected") {
        setSelected(d.id);
        const el = d.id ? document.querySelector<HTMLElement>(`[data-section-id="${d.id}"]`) : null;
        setSelBox(el ? boxOf(el) : null);
        if (el && d.scroll) { const r = el.getBoundingClientRect(); if (r.top < 0 || r.top > window.innerHeight - 80) el.scrollIntoView({ behavior: "smooth", block: "start" }); }
      }
      if (d.type === "drag") setDragging(d.active ? "new" : null);
      if (d.type === "drag" && !d.active) setDrop(null);
    };
    const onDragOver = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = moveFrom.current !== null ? "move" : "copy";
      setDrop(indexAt(e.clientY));
    };
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      const at = indexAt(e.clientY).index;
      const els = sections();
      const beforeId = els[at]?.dataset.sectionId ?? null;
      const widget = e.dataTransfer?.getData("text/x-inkot-widget");
      if (moveFrom.current !== null) {
        const id = els[moveFrom.current]?.dataset.sectionId;
        if (id && beforeId !== id && els[moveFrom.current + 1]?.dataset.sectionId !== beforeId) post({ type: "move", id, beforeId });
      } else if (widget) post({ type: "drop", widget, beforeId });
      moveFrom.current = null; setDrop(null); setDragging(null);
    };
    const onDragLeave = (e: DragEvent) => { if (!e.relatedTarget) setDrop(null); };
    const onKey = (e: KeyboardEvent) => {
      if ((e.key === "Delete" || e.key === "Backspace") && !(e.target as HTMLElement).closest("input, textarea")) post({ type: "key", key: "delete" });
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") { e.preventDefault(); post({ type: "key", key: e.shiftKey ? "redo" : "undo" }); }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", refreshSel);
    document.addEventListener("mousemove", onMove);
    document.addEventListener("mouseleave", () => setHover(null));
    document.addEventListener("click", onClick, true);
    document.addEventListener("submit", onSubmit, true);
    document.addEventListener("dragover", onDragOver);
    document.addEventListener("drop", onDrop);
    document.addEventListener("dragleave", onDragLeave);
    document.addEventListener("keydown", onKey);
    window.addEventListener("message", onMsg);
    post({ type: "ready", ids: sections().map((el) => el.dataset.sectionId) });
    const ro = new ResizeObserver(refreshSel); ro.observe(document.body);
    return () => {
      window.removeEventListener("scroll", onScroll); window.removeEventListener("resize", refreshSel);
      document.removeEventListener("mousemove", onMove); document.removeEventListener("click", onClick, true);
      document.removeEventListener("submit", onSubmit, true); document.removeEventListener("dragover", onDragOver);
      document.removeEventListener("drop", onDrop); document.removeEventListener("dragleave", onDragLeave);
      document.removeEventListener("keydown", onKey); window.removeEventListener("message", onMsg); ro.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (typeof window !== "undefined" && window.parent === window) return null;
  const label = (t: string) => SECTION_BY_TYPE[t as SectionType]?.label ?? t;
  const idx = (id: string) => sections().findIndex((el) => el.dataset.sectionId === id);
  const count = typeof document !== "undefined" ? sections().length : 0;

  const Toolbar = ({ b }: { b: Box }) => (
    <div data-editor-ui className="pointer-events-auto absolute -top-7 left-1/2 flex -translate-x-1/2 items-center overflow-hidden rounded-t-md bg-[#ff6a00] text-[11px] font-semibold text-white shadow">
      <span draggable title="Drag to move" className="cursor-grab px-2 py-1 active:cursor-grabbing"
        onDragStart={(e) => { moveFrom.current = idx(b.id); setDragging("move"); e.dataTransfer.setData("text/plain", b.id); e.dataTransfer.effectAllowed = "move"; }}
        onDragEnd={() => { moveFrom.current = null; setDragging(null); setDrop(null); }}>⠿ {label(b.type)}</span>
      {([["up", "↑", "Move up"], ["down", "↓", "Move down"], ["duplicate", "⧉", "Duplicate"], ["edit", "✎", "Edit"], ["delete", "✕", "Delete"]] as const).map(([a, ic, t]) => (
        <button key={a} title={t} onClick={(e) => { e.stopPropagation(); post({ type: "action", action: a, id: b.id }); }} className="border-l border-white/25 px-2 py-1 hover:bg-black/20">{ic}</button>
      ))}
    </div>
  );

  return (
    <div data-editor-ui className="pointer-events-none fixed inset-0 z-[9999]">
      <style>{`.inkot-editing [data-section-id]{cursor:pointer} .inkot-editing a{cursor:pointer}`}</style>
      {hover && hover.id !== selected && !dragging && (
        <div className="absolute border-2 border-dashed border-[#ff6a00]/70" style={{ top: hover.top, left: hover.left, width: hover.width, height: hover.height }}>
          <span className="absolute left-0 top-0 bg-[#ff6a00]/90 px-1.5 py-0.5 text-[10px] font-semibold text-white">{label(hover.type)}</span>
        </div>
      )}
      {selBox && !dragging && (
        <div className="absolute border-2 border-[#ff6a00]" style={{ top: selBox.top, left: selBox.left, width: selBox.width, height: selBox.height }}>
          {selBox.top > 30 ? <Toolbar b={selBox} /> : <div className="absolute left-1/2 top-8 -translate-x-1/2"><Toolbar b={selBox} /></div>}
        </div>
      )}
      {drop && dragging && (
        <div className="absolute inset-x-0" style={{ top: drop.y - 3 }}>
          <div className="mx-4 h-1.5 rounded-full bg-[#ff6a00] shadow-[0_0_0_4px_rgba(255,106,0,.25)]" />
          <span className="absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-[#ff6a00] px-3 py-1 text-xs font-semibold text-white shadow">
            {dragging === "move" ? "Move here" : "Drop here"}</span>
        </div>
      )}
      {count === 0 && (
        <div className="absolute inset-x-8 top-24 flex h-60 items-center justify-center rounded-2xl border-2 border-dashed border-[#ff6a00]/60 bg-[#ff6a00]/5 text-center text-sm font-semibold text-[#ff6a00]">
          Drag a widget from the left panel and drop it here
        </div>
      )}
    </div>
  );
}
