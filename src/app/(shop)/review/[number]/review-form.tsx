"use client";
import { useState, useTransition } from "react";
import { Camera, Check, Loader2, Star, X } from "lucide-react";
import { ProductImage } from "@/components/product-image";
import { cn } from "@/lib/utils";
import { submitReview } from "./actions";

/** Shrinks photos on the phone before upload: faster on mobile data. */
async function shrink(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob: Blob | null = await new Promise((r) => canvas.toBlob(r, "image/jpeg", 0.82));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch { return file; }
}

export function ReviewForm({ order, token, productId, name, variant, image, defaultName, alreadyDone }: {
  order: string; token: string; productId: string; name: string; variant: string | null; image: string | null; defaultName: string; alreadyDone: boolean;
}) {
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [photos, setPhotos] = useState<File[]>([]);
  const [state, setState] = useState<"idle" | "done" | string>(alreadyDone ? "done" : "idle");
  const [busy, start] = useTransition();
  const size = variant?.split(" / ").pop() ?? "";

  if (state === "done") {
    return (
      <div className="card flex items-center gap-4 p-5">
        <ProductImage src={image} alt="" className="h-20 w-16 shrink-0 rounded-lg" sizes="64px" />
        <p className="flex items-center gap-2 font-semibold"><Check className="size-5 text-flame" />Thanks! Your review of {name} is in.</p>
      </div>
    );
  }
  return (
    <form className="card space-y-5 p-5 sm:p-6"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.delete("photos"); photos.forEach((p) => fd.append("photos", p));
        fd.set("rating", String(rating));
        start(async () => { const r = await submitReview(fd); setState(r.ok ? "done" : r.error ?? "Something went wrong."); });
      }}>
      <input type="hidden" name="order" value={order} /><input type="hidden" name="token" value={token} /><input type="hidden" name="product" value={productId} />
      <div className="flex items-center gap-4">
        <ProductImage src={image} alt="" className="h-20 w-16 shrink-0 rounded-lg" sizes="64px" />
        <div><p className="font-semibold">{name}</p>{variant && <p className="text-sm text-muted">{variant}</p>}</div>
      </div>
      <fieldset>
        <legend className="label">Your rating</legend>
        <div className="flex gap-1" onMouseLeave={() => setHover(0)}>
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-label={`${n} star${n > 1 ? "s" : ""}`} aria-pressed={rating === n}
              onMouseEnter={() => setHover(n)} onClick={() => setRating(n)} className="p-1">
              <Star className={cn("size-8", (hover || rating) >= n ? "fill-spark text-spark" : "text-line")} />
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="label">How does it fit?</legend>
        <div className="flex flex-wrap gap-2">
          {([["small", "Runs small"], ["true", "True to size"], ["large", "Runs large"]] as const).map(([v, l]) => (
            <label key={v} className="cursor-pointer">
              <input type="radio" name="fit" value={v} defaultChecked={v === "true"} className="peer sr-only" />
              <span className="block rounded-full border border-line px-4 py-2 text-sm peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-flame">{l}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor={`t-${productId}`}>Title (optional)</label><input id={`t-${productId}`} name="title" maxLength={120} className="input" placeholder="Love the fabric" /></div>
        <div><label className="label" htmlFor={`s-${productId}`}>Size you bought</label><input id={`s-${productId}`} name="size" maxLength={20} className="input" defaultValue={size} /></div>
      </div>
      <div><label className="label" htmlFor={`b-${productId}`}>Your review</label>
        <textarea id={`b-${productId}`} name="body" rows={4} maxLength={2000} className="input" placeholder="How's the quality, the colour, the fit? Would you recommend it?" /></div>
      <div>
        <p className="label">Photos (optional, up to 4)</p>
        <div className="flex flex-wrap gap-2">
          {photos.map((p, i) => (
            <div key={i} className="relative size-20 overflow-hidden rounded-lg bg-paper">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={URL.createObjectURL(p)} alt="" className="size-full object-cover" />
              <button type="button" aria-label="Remove photo" onClick={() => setPhotos(photos.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded-full bg-white/90 p-0.5"><X className="size-3.5" /></button>
            </div>
          ))}
          {photos.length < 4 && (
            <label className="grid size-20 cursor-pointer place-items-center rounded-lg border-2 border-dashed border-line text-muted hover:border-ink">
              <Camera className="size-6" aria-hidden /><span className="sr-only">Add photo</span>
              <input type="file" name="photos" accept="image/jpeg,image/png,image/webp" multiple className="sr-only"
                onChange={async (e) => { const fs = await Promise.all([...(e.target.files ?? [])].slice(0, 4 - photos.length).map(shrink)); setPhotos([...photos, ...fs]); e.target.value = ""; }} />
            </label>
          )}
        </div>
      </div>
      <div><label className="label" htmlFor={`n-${productId}`}>Name shown</label><input id={`n-${productId}`} name="name" maxLength={60} className="input sm:w-64" defaultValue={defaultName} /></div>
      {state !== "idle" && <p className="text-sm text-danger" role="alert">{state}</p>}
      <button className="btn-primary" disabled={busy || rating === 0}>{busy && <Loader2 className="size-4 animate-spin" />}Submit review</button>
    </form>
  );
}
