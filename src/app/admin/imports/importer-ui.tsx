"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Check, ClipboardPaste, Loader2, MousePointerClick, RefreshCw, Rocket, Trash2, X } from "lucide-react";
import { deleteImport, importLink, importPasted, publishImported, regenerateButton, saveImportSettings } from "./actions";
import { cn } from "@/lib/utils";

type Line = { url: string; state: "waiting" | "working" | "done" | "error"; message?: string; productId?: string };

export function LinkImporter() {
  const [text, setText] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function run() {
    const urls = [...new Set(text.split(/\s+/).map((x) => x.trim()).filter((x) => /^https?:\/\//.test(x)))].slice(0, 15);
    if (!urls.length) { setLines([{ url: text.trim() || "(empty)", state: "error", message: "Paste at least one full link starting with https://" }]); return; }
    setBusy(true);
    const list: Line[] = urls.map((url) => ({ url, state: "waiting" }));
    setLines([...list]);
    for (let i = 0; i < list.length; i++) {
      list[i] = { ...list[i], state: "working" }; setLines([...list]);
      try {
        const r = await importLink(list[i].url);
        list[i] = r.ok ? { ...list[i], state: "done", message: r.title, productId: r.productId } : { ...list[i], state: "error", message: r.error };
      } catch { list[i] = { ...list[i], state: "error", message: "Something went wrong. Try again." }; }
      setLines([...list]);
    }
    setBusy(false); setText(""); router.refresh();
  }
  return (
    <div className="space-y-3">
      <textarea className="input min-h-28 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} disabled={busy}
        placeholder={"https://shop.example.com/products/linen-shirt\nhttps://www.jumia.com.gh/....html\n(one link per line, up to 15)"} />
      <button className="btn-primary" onClick={run} disabled={busy || !text.trim()}>{busy && <Loader2 className="size-4 animate-spin" />}{busy ? "Importing…" : "Import"}</button>
      {lines.length > 0 && (
        <ul className="space-y-2 text-sm">
          {lines.map((l, i) => (
            <li key={i} className="flex items-start gap-2 rounded-lg bg-paper/60 p-2">
              {l.state === "working" ? <Loader2 className="mt-0.5 size-4 shrink-0 animate-spin" /> : l.state === "done" ? <Check className="mt-0.5 size-4 shrink-0 text-green-700" /> : l.state === "error" ? <X className="mt-0.5 size-4 shrink-0 text-red-700" /> : <span className="mt-1.5 size-2 shrink-0 rounded-full bg-line" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs text-muted">{l.url}</p>
                {l.message && <p className={cn("text-sm", l.state === "error" && "text-red-700")}>{l.message}</p>}
              </div>
              {l.productId && <Link href={`/admin/products/${l.productId}`} className="btn-outline btn-sm shrink-0">Review</Link>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function ButtonCard({ href }: { href: string }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const router = useRouter();
  // React refuses javascript: links in JSX, so the bookmark's code is set directly on the element.
  useEffect(() => { ref.current?.setAttribute("href", href); }, [href]);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <a ref={ref} onClick={(e) => { e.preventDefault(); setMsg("Drag this button to your bookmarks bar. Clicking it here does nothing."); }}
          className="inline-flex cursor-grab items-center gap-2 rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white shadow active:cursor-grabbing" draggable>
          <MousePointerClick className="size-4" />Send to KOTARE
        </a>
        <span className="text-sm text-muted">← drag me to your bookmarks bar</span>
      </div>
      {msg && <p className="text-sm text-spark-ink" role="status">{msg}</p>}
      <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
        <li>On a laptop or desktop (Chrome, Edge or Firefox), show the bookmarks bar: <b>Ctrl + Shift + B</b> (Mac: <b>⌘ + Shift + B</b>).</li>
        <li>Drag the dark <b>Send to KOTARE</b> button onto the bookmarks bar.</li>
        <li>Open a product on AliExpress or 1688 (signed in if needed). Pick nothing, just let the page load fully.</li>
        <li>Click <b>Send to KOTARE</b> in your bookmarks bar. A new tab opens here and builds the draft.</li>
      </ol>
      <button className="inline-flex items-center gap-1.5 text-xs text-muted underline" disabled={busy}
        onClick={() => start(async () => { const r = await regenerateButton(); setMsg(r.error ?? "New button made. Drag it to your bookmarks again and delete the old one."); router.refresh(); })}>
        <RefreshCw className="size-3" />Make a new button (old ones stop working)
      </button>
    </div>
  );
}

export function PasteBox({ open: initialOpen }: { open: boolean }) {
  const [open, setOpen] = useState(initialOpen);
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string; productId?: string } | null>(null);
  const [busy, start] = useTransition();
  const router = useRouter();
  if (!open) return <button className="inline-flex items-center gap-1.5 text-sm text-muted underline" onClick={() => setOpen(true)}><ClipboardPaste className="size-4" />The button said the site blocked it? Paste the copied product here</button>;
  return (
    <section className="rounded-xl border-2 border-dashed border-flame/40 bg-white p-5">
      <h2 className="font-display text-lg font-bold">Paste copied product data</h2>
      <p className="mb-3 mt-1 text-sm text-muted">If a site blocks the button, it copies the product instead. Click in the box and paste (Ctrl + V / ⌘ + V).</p>
      <textarea className="input min-h-24 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder='{"url":"https://…"}' autoFocus={initialOpen} />
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button className="btn-primary" disabled={busy || !text.trim()} onClick={() => start(async () => {
          const r = await importPasted(text);
          setResult(r.ok ? { ok: true, message: `Imported “${r.title}”.`, productId: r.productId } : { ok: false, message: r.error });
          if (r.ok) { setText(""); router.refresh(); }
        })}>{busy && <Loader2 className="size-4 animate-spin" />}Import</button>
        {result && <p className={cn("text-sm", !result.ok && "text-red-700")}>{result.message}</p>}
        {result?.productId && <Link href={`/admin/products/${result.productId}`} className="btn-outline btn-sm">Review & edit</Link>}
      </div>
    </section>
  );
}

export function ImportRowActions({ id, productId }: { id: string; productId: string | null }) {
  const [busy, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const router = useRouter();
  return (
    <div className="flex flex-col items-end gap-1">
      <div className="flex gap-2">
        {productId && (
          <button className="btn-primary btn-sm" disabled={busy} onClick={() => start(async () => { const r = await publishImported(productId); setMsg(r.error ?? "Published!"); router.refresh(); })}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Rocket className="size-4" />}Publish
          </button>
        )}
        {confirm ? (
          <>
            <button className="btn-sm rounded-full bg-red-600 px-3 py-1.5 text-sm font-semibold text-white" disabled={busy}
              onClick={() => start(async () => { await deleteImport(id); router.refresh(); })}>Delete</button>
            <button className="btn-outline btn-sm" onClick={() => setConfirm(false)}>Keep</button>
          </>
        ) : (
          <button className="btn-outline btn-sm" aria-label="Remove import" title={productId ? "Remove this import and its draft" : "Remove from the list"} onClick={() => setConfirm(true)}><Trash2 className="size-4" /></button>
        )}
      </div>
      {confirm && <p className="max-w-56 text-right text-xs text-muted">{productId ? "Deletes the draft product and its copied photos." : "Removes it from this list. A live product is kept."}</p>}
      {msg && <p className={cn("max-w-64 text-right text-xs", msg === "Published!" ? "text-green-700" : "text-red-700")}>{msg}</p>}
    </div>
  );
}

const CURRENCIES = ["USD", "CNY", "EUR", "GBP", "NGN"];

export function SettingsForm({ initial, ratesUpdated }: {
  initial: { markup: number; shipping: number; roundTo: number; liveRates: boolean; rates: Record<string, number>; translate: boolean }; ratesUpdated: string | null;
}) {
  const [f, setF] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, start] = useTransition();
  const example = (() => {
    const rate = f.rates.USD ?? 15;
    const cost = 10 * rate + f.shipping;
    const price = Math.ceil((cost * (1 + f.markup / 100) * 100) / f.roundTo) * f.roundTo / 100;
    return `A US$10 item → GH₵${cost.toFixed(0)} landed → suggested GH₵${price.toFixed(0)}`;
  })();
  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); start(async () => { const r = await saveImportSettings(f); setMsg(r.error ?? "Saved. New imports use these settings."); }); }}>
      <div className="grid gap-4 sm:grid-cols-3">
        <div><label className="label" htmlFor="im-markup">Markup (%)</label><input id="im-markup" type="number" min={0} max={1000} className="input" value={f.markup} onChange={(e) => setF({ ...f, markup: Number(e.target.value) })} /></div>
        <div><label className="label" htmlFor="im-ship">Shipping & duty per item (GH₵)</label><input id="im-ship" type="number" min={0} className="input" value={f.shipping} onChange={(e) => setF({ ...f, shipping: Number(e.target.value) })} /></div>
        <div><label className="label" htmlFor="im-round">Round prices up to</label>
          <select id="im-round" className="input" value={f.roundTo} onChange={(e) => setF({ ...f, roundTo: Number(e.target.value) })}>
            <option value={100}>Nearest GH₵1</option><option value={500}>Nearest GH₵5</option><option value={1000}>Nearest GH₵10</option>
          </select></div>
      </div>
      <p className="text-xs text-muted">{example}</p>
      <div className="space-y-2">
        <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-4" checked={f.liveRates} onChange={(e) => setF({ ...f, liveRates: e.target.checked })} />Use today&apos;s exchange rates automatically</label>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {CURRENCIES.map((c) => (
            <div key={c}><label className="label" htmlFor={`rate-${c}`}>1 {c} = GH₵</label>
              <input id={`rate-${c}`} type="number" step="0.0001" min={0} className="input" disabled={f.liveRates} value={f.rates[c] ?? ""} onChange={(e) => setF({ ...f, rates: { ...f.rates, [c]: Number(e.target.value) } })} /></div>
          ))}
        </div>
        <p className="text-xs text-muted">{f.liveRates ? `Rates refresh every 12 hours${ratesUpdated ? ` (last updated ${new Date(ratesUpdated).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })})` : ""}. Untick to set your own.` : "Your own rates are used for every import."}</p>
      </div>
      <label className="flex items-center gap-2 text-sm font-semibold"><input type="checkbox" className="size-4" checked={f.translate} onChange={(e) => setF({ ...f, translate: e.target.checked })} />Translate and tidy product text with AI (names, descriptions, colours, sizes, category)</label>
      <div className="flex items-center gap-3"><button className="btn-primary" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Save</button>{msg && <p className="text-sm" role="status">{msg}</p>}</div>
    </form>
  );
}
