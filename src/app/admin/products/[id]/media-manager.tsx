"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ArrowLeft, ArrowRight, Film, Loader2, Trash2, Upload } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { addMedia, deleteMedia, updateMedia } from "../../actions";
import type { ProductMedia } from "@/lib/types";

const VIEWS = ["front", "back", "side", "detail", "fabric", "model", "demo"];

export function MediaManager({ productId, media }: { productId: string; media: ProductMedia[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setError(null);
    const supabase = createClient();
    for (const file of Array.from(files)) {
      const isVideo = file.type.startsWith("video/");
      if (file.size > 50 * 1024 * 1024) { setError(`${file.name} is over 50 MB. Compress it first (e.g. 1080p, H.264).`); continue; }
      setUploading(file.name);
      const ext = file.name.split(".").pop()?.toLowerCase() ?? (isVideo ? "mp4" : "jpg");
      const path = `${productId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const { error: upErr } = await supabase.storage.from("product-media").upload(path, file, { cacheControl: "31536000", contentType: file.type });
      if (upErr) { setError(upErr.message); continue; }
      const { data } = supabase.storage.from("product-media").getPublicUrl(path);
      const res = await addMedia({ productId, url: data.publicUrl, kind: isVideo ? "video" : "image", view: isVideo ? "demo" : undefined });
      if (res?.error) setError(res.error);
    }
    setUploading(null);
    if (inputRef.current) inputRef.current.value = "";
    router.refresh();
  }

  const move = (m: ProductMedia, dir: -1 | 1) => {
    const idx = media.findIndex((x) => x.id === m.id);
    const other = media[idx + dir];
    if (!other) return;
    startTransition(async () => {
      await updateMedia({ id: m.id, productId, sort_order: other.sort_order });
      await updateMedia({ id: other.id, productId, sort_order: m.sort_order === other.sort_order ? m.sort_order + dir : m.sort_order });
      router.refresh();
    });
  };

  const images = media.filter((m) => m.kind === "image");
  const hasVideo = media.some((m) => m.kind === "video");

  return (
    <div className="card p-5">
      {!hasVideo && (
        <p className="mb-4 rounded-lg bg-flame/10 p-3 text-xs text-flame-dark">
          <Film className="mr-1 inline size-3.5" /> No product video yet. Every listing should have a 15–45 second video of the actual garment.
        </p>
      )}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-6">
        {media.map((m, i) => (
          <div key={m.id} className="group relative">
            <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-paper">
              {m.kind === "video"
                ? <video src={m.url} poster={m.poster_url ?? undefined} muted className="size-full object-cover" />
                : <Image src={m.url} alt={m.alt ?? ""} fill sizes="160px" className="object-cover" />}
              {m.kind === "video" && <span className="absolute left-1.5 top-1.5 badge bg-ink text-white">Video</span>}
              {i === 0 && <span className="absolute right-1.5 top-1.5 badge bg-white text-ink">Main</span>}
            </div>
            <div className="mt-1.5 flex items-center justify-between gap-1">
              <select defaultValue={m.view ?? ""} className="w-full rounded border border-line bg-white px-1 py-0.5 text-xs"
                onChange={(e) => startTransition(async () => { await updateMedia({ id: m.id, productId, view: e.target.value || null }); })}>
                <option value="">view…</option>{VIEWS.map((v) => <option key={v}>{v}</option>)}
              </select>
            </div>
            <div className="mt-1 flex justify-between">
              <button onClick={() => move(m, -1)} disabled={i === 0} className="p-1 disabled:opacity-20" aria-label="Move left"><ArrowLeft className="size-3.5" /></button>
              {m.kind === "video" && images.length > 0 && (
                <select defaultValue={m.poster_url ?? ""} className="w-16 rounded border border-line text-[10px]" title="Thumbnail"
                  onChange={(e) => startTransition(async () => { await updateMedia({ id: m.id, productId, poster_url: e.target.value || null }); router.refresh(); })}>
                  <option value="">thumb</option>{images.map((im, n) => <option key={im.id} value={im.url}>photo {n + 1}</option>)}
                </select>
              )}
              <button onClick={() => { if (confirm("Delete this file?")) startTransition(async () => { await deleteMedia({ id: m.id, productId }); router.refresh(); }); }}
                className="p-1 text-red-600" aria-label="Delete"><Trash2 className="size-3.5" /></button>
              <button onClick={() => move(m, 1)} disabled={i === media.length - 1} className="p-1 disabled:opacity-20" aria-label="Move right"><ArrowRight className="size-3.5" /></button>
            </div>
          </div>
        ))}
        <button onClick={() => inputRef.current?.click()} disabled={!!uploading}
          className="flex aspect-[4/5] flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-line text-xs text-muted hover:border-ink hover:text-ink">
          {uploading ? <><Loader2 className="size-5 animate-spin" /><span className="px-2 text-center">Uploading {uploading}</span></> : <><Upload className="size-5" />Add photos / videos</>}
        </button>
      </div>
      <input ref={inputRef} type="file" multiple accept="image/jpeg,image/png,image/webp,image/avif,video/mp4,video/webm,video/quicktime" className="hidden" onChange={(e) => upload(e.target.files)} />
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      <p className="mt-3 text-xs text-muted">Photos: 4:5 portrait, at least 1200px tall, front · back · side · fabric close-up. Videos: MP4, under 50 MB. The first item is the main image.</p>
    </div>
  );
}
