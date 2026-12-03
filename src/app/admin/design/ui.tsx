"use client";
import { useRef, useState } from "react";
import { ImageIcon, Info, Loader2, Trash2, Upload, Video } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

export const field = "w-full rounded-lg border border-line bg-white px-3 py-2 text-sm focus:border-ink focus:outline-none";

export function Label({ children, help }: { children: React.ReactNode; help?: string }) {
  return (
    <div className="mb-1.5">
      <span className="block text-[13px] font-medium text-ink/80">{children}</span>
      {help && <span className="block text-xs text-muted">{help}</span>}
    </div>
  );
}

export function Panel({ title, description, children, className }: { title?: string; description?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("rounded-xl border border-line bg-white p-5", className)}>
      {title && <h2 className="text-sm font-semibold">{title}</h2>}
      {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      <div className={cn(title && "mt-4", "space-y-4")}>{children}</div>
    </section>
  );
}

export function Toggle({ checked, onChange, label, help }: { checked: boolean; onChange: (v: boolean) => void; label: string; help?: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4">
      <span><span className="block text-[13px] font-medium text-ink/80">{label}</span>{help && <span className="block text-xs text-muted">{help}</span>}</span>
      <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)}
        className={cn("relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition", checked ? "bg-ink" : "bg-ink/20")}>
        <span className={cn("absolute top-0.5 size-4 rounded-full bg-white transition", checked ? "left-[18px]" : "left-0.5")} />
      </button>
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex flex-wrap rounded-lg border border-line bg-paper p-0.5">
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)}
          className={cn("rounded-md px-3 py-1.5 text-xs font-medium transition", value === o.value ? "bg-white shadow-sm" : "text-muted hover:text-ink")}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function ColorInput({ value, onChange, label, help }: { value: string; onChange: (v: string) => void; label: string; help?: string }) {
  const [draft, setDraft] = useState(value);
  const [prev, setPrev] = useState(value);
  if (prev !== value) { setPrev(value); setDraft(value); }
  return (
    <div>
      <Label help={help}>{label}</Label>
      <div className="flex items-center gap-2">
        <input type="color" value={/^#[0-9a-f]{6}$/i.test(value) ? value : "#000000"} onChange={(e) => onChange(e.target.value)}
          className="size-9 shrink-0 cursor-pointer rounded-lg border border-line bg-white p-0.5" aria-label={label} />
        <input className={cn(field, "font-mono uppercase")} value={draft} maxLength={7}
          onChange={(e) => { setDraft(e.target.value); if (/^#[0-9a-f]{6}$/i.test(e.target.value)) onChange(e.target.value); }} />
      </div>
    </div>
  );
}

/** Pull "2400 × 1200" out of a recommendation string. */
function recommendedSize(rec: string): { w: number; h: number } | null {
  const m = rec.match(/(\d{3,4})\s*[×x]\s*(\d{3,4})/);
  return m ? { w: Number(m[1]), h: Number(m[2]) } : null;
}

async function measure(file: File): Promise<{ w: number; h: number; duration?: number } | null> {
  const url = URL.createObjectURL(file);
  try {
    if (file.type.startsWith("video/")) {
      return await new Promise((res) => {
        const v = document.createElement("video");
        v.preload = "metadata";
        v.onloadedmetadata = () => res({ w: v.videoWidth, h: v.videoHeight, duration: v.duration });
        v.onerror = () => res(null);
        v.src = url;
      });
    }
    const bmp = await createImageBitmap(file);
    return { w: bmp.width, h: bmp.height };
  } catch { return null; } finally { URL.revokeObjectURL(url); }
}

async function shrinkImage(file: File, max: number): Promise<Blob> {
  if (file.type === "image/svg+xml" || file.type === "image/gif") return file;
  try {
    const bmp = await createImageBitmap(file);
    if (bmp.width <= max && file.size < 1.2 * 1024 * 1024) return file;
    const scale = Math.min(1, max / bmp.width);
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const keepAlpha = file.type === "image/png";
    return (await new Promise<Blob | null>((r) => c.toBlob(r, keepAlpha ? "image/png" : "image/webp", 0.86))) ?? file;
  } catch { return file; }
}

/**
 * Upload (or paste a link to) an image or video. Files go to the public
 * product-media bucket under site/. Shows the recommended size and warns when
 * the chosen file is too small or the wrong shape.
 */
export function MediaInput({ kind, value, onChange, label, recommended, help, maxWidth = 2400 }: {
  kind: "image" | "video"; value: string; onChange: (url: string) => void; label: string; recommended: string; help?: string; maxWidth?: number;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  async function upload(file: File) {
    setError(null); setWarning(null);
    const isVideo = file.type.startsWith("video/");
    if (kind === "video" && !isVideo) return setError("Choose a video file (MP4).");
    if (kind === "image" && !file.type.startsWith("image/")) return setError("Choose an image file (JPG, PNG, WebP or SVG).");
    if (isVideo && file.size > 50 * 1024 * 1024) return setError("That video is over 50 MB. Export it at 1080p (H.264) and keep it short.");
    setBusy(true);
    try {
      const dims = await measure(file);
      const rec = recommendedSize(recommended);
      const notes: string[] = [];
      if (dims && rec) {
        if (dims.w < rec.w * 0.6) notes.push(`it is ${dims.w} × ${dims.h} px, smaller than the recommended ${rec.w} × ${rec.h}, so it may look blurry on large screens`);
        const want = rec.w / rec.h, got = dims.w / dims.h;
        if (Math.abs(got - want) / want > 0.15) notes.push("its shape differs from the recommended ratio, so the edges will be cropped");
      }
      if (isVideo && dims?.duration && dims.duration > 45) notes.push(`it runs ${Math.round(dims.duration)} s; short loops (10–30 s) load faster`);
      if (isVideo && file.size > 15 * 1024 * 1024) notes.push(`it is ${(file.size / 1048576).toFixed(0)} MB; under 15 MB loads faster on mobile data`);
      if (notes.length) setWarning(`Uploaded, but ${notes.join("; ")}.`);
      const body = isVideo ? file : await shrinkImage(file, maxWidth);
      const ext = isVideo ? "mp4" : body.type === "image/webp" ? "webp" : body.type === "image/svg+xml" ? "svg" : body.type === "image/png" ? "png" : "jpg";
      const path = `site/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const sb = createClient();
      const { error: upErr } = await sb.storage.from("product-media").upload(path, body, { cacheControl: "31536000", contentType: body.type || file.type });
      if (upErr) throw new Error(upErr.message.includes("row-level") ? "You don't have permission to upload media." : upErr.message);
      onChange(sb.storage.from("product-media").getPublicUrl(path).data.publicUrl);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally { setBusy(false); }
  }

  const Icon = kind === "video" ? Video : ImageIcon;
  return (
    <div>
      <Label help={help}>{label}</Label>
      <div className="rounded-lg border border-dashed border-line bg-paper/60 p-3"
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) upload(f); }}>
        {value ? (
          <div className="flex items-center gap-3">
            <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-md bg-ink/10">
              {kind === "video"
                ? <video src={value} muted className="size-full object-cover" />
                // eslint-disable-next-line @next/next/no-img-element
                : <img src={value} alt="" className="size-full object-contain" />}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs text-muted">{value.split("/").pop()}</p>
              <div className="mt-1 flex gap-3 text-xs font-medium">
                <button type="button" onClick={() => ref.current?.click()} className="underline-offset-2 hover:underline">Replace</button>
                <button type="button" onClick={() => { onChange(""); setWarning(null); }} className="inline-flex items-center gap-1 text-flame hover:underline"><Trash2 className="size-3" />Remove</button>
              </div>
            </div>
          </div>
        ) : (
          <button type="button" onClick={() => ref.current?.click()} disabled={busy}
            className="flex w-full items-center gap-3 text-left text-sm">
            <span className="flex size-10 items-center justify-center rounded-lg bg-white">{busy ? <Loader2 className="size-4 animate-spin" /> : <Icon className="size-4" />}</span>
            <span><span className="flex items-center gap-1 font-medium"><Upload className="size-3.5" />{busy ? "Uploading…" : `Upload ${kind}`}</span>
              <span className="text-xs text-muted">or drop a file here</span></span>
          </button>
        )}
        <p className="mt-2 flex items-start gap-1.5 text-[11px] text-muted"><Info className="mt-px size-3 shrink-0" />Recommended: {recommended}</p>
        <input className={cn(field, "mt-2 py-1.5 text-xs")} placeholder={`…or paste a link to an ${kind === "video" ? ".mp4 video" : "image"}`}
          value={value} onChange={(e) => onChange(e.target.value.trim())} />
      </div>
      {busy && value && <p className="mt-1 text-xs text-muted">Uploading…</p>}
      {warning && <p className="mt-1 text-xs text-amber-700">{warning}</p>}
      {error && <p className="mt-1 text-xs text-flame">{error}</p>}
      <input ref={ref} type="file" hidden accept={kind === "video" ? "video/mp4,video/webm,video/quicktime" : "image/*"}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
    </div>
  );
}

export function SaveBar({ dirty, saving, onSave, onReset, message, error, saveLabel = "Save changes" }: {
  dirty: boolean; saving: boolean; onSave: () => void; onReset?: () => void; message?: string | null; error?: string | null; saveLabel?: string;
}) {
  return (
    <div className="sticky top-0 z-20 -mx-4 mb-6 flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
      <p className={cn("text-sm", error ? "text-flame" : "text-muted")}>{error ?? message ?? (dirty ? "You have unsaved changes" : "All changes saved")}</p>
      <div className="flex gap-2">
        {onReset && dirty && <button type="button" onClick={onReset} className="btn-outline btn-sm">Discard</button>}
        <button type="button" onClick={onSave} disabled={!dirty || saving} className="btn-primary btn-sm disabled:opacity-40">
          {saving && <Loader2 className="size-3.5 animate-spin" />}{saveLabel}
        </button>
      </div>
    </div>
  );
}
