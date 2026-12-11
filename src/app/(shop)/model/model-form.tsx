"use client";
import { useRef, useState, useTransition } from "react";
import Link from "next/link";
import { Camera, Check, Loader2, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { applyToModel } from "./actions";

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

const maxDob = (() => { const d = new Date(); d.setFullYear(d.getFullYear() - 18); return d.toISOString().slice(0, 10); })();

function Choice({ name, options, defaultValue }: { name: string; options: [string, string][]; defaultValue?: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([v, l]) => (
        <label key={v} className="cursor-pointer">
          <input type="radio" name={name} value={v} defaultChecked={v === defaultValue} required className="peer sr-only" />
          <span className="block rounded-full border border-line px-4 py-2 text-sm peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-flame">{l}</span>
        </label>
      ))}
    </div>
  );
}

export function ModelForm() {
  const [photos, setPhotos] = useState<{ file: File; url: string }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [busy, start] = useTransition();
  const fileRef = useRef<HTMLInputElement>(null);

  if (done) {
    return (
      <div className="card p-8 text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-flame/10 text-flame"><Check className="size-6" /></span>
        <h3 className="mt-4 font-display text-2xl font-bold">Application received!</h3>
        <p className="mx-auto mt-2 max-w-md text-muted">Thank you for applying. We&apos;ve sent a confirmation to your email. Our team reviews every application and will contact you by email or WhatsApp when there&apos;s a shoot that fits.</p>
        <Link href="/shop" className="btn-outline mt-6">Browse KOTARE</Link>
      </div>
    );
  }

  return (
    <form className="card space-y-6 p-5 sm:p-8" noValidate={false}
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        fd.delete("photos"); photos.forEach((p) => fd.append("photos", p.file));
        if (photos.length < 2) { setError("Please add at least 2 photos: one close-up of your face and one full-length photo."); return; }
        if (photos.reduce((a, p) => a + p.file.size, 0) > 4 * 1024 * 1024) { setError("Your photos are too large together. Remove one or choose smaller photos."); return; }
        start(async () => {
          setError(null);
          const r = await applyToModel(fd);
          if (r.ok) { setDone(true); window.scrollTo({ top: document.getElementById("apply")?.offsetTop ?? 0, behavior: "smooth" }); }
          else setError(r.error);
        });
      }}>
      <fieldset className="space-y-4">
        <legend className="font-display text-lg font-bold">About you</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="m-name">Full name</label><input id="m-name" name="full_name" required maxLength={120} className="input" autoComplete="name" /></div>
          <div><label className="label" htmlFor="m-dob">Date of birth</label><input id="m-dob" name="dob" type="date" required max={maxDob} min="1940-01-01" className="input" /></div>
          <div><label className="label" htmlFor="m-phone">Phone / WhatsApp</label><input id="m-phone" name="phone" type="tel" required maxLength={30} className="input" autoComplete="tel" placeholder="024 000 0000" /></div>
          <div><label className="label" htmlFor="m-email">Email</label><input id="m-email" name="email" type="email" required maxLength={200} className="input" autoComplete="email" /></div>
          <div className="sm:col-span-2"><label className="label" htmlFor="m-city">Where do you live?</label><input id="m-city" name="city" required maxLength={80} className="input" placeholder="e.g. East Legon, Accra" /></div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className="font-display text-lg font-bold">Modelling</legend>
        <div><p className="label">I&apos;d like to model</p><Choice name="model_for" options={[["women", "Womenswear"], ["men", "Menswear"], ["both", "Both"]]} /></div>
        <div><p className="label">Experience</p><Choice name="experience" defaultValue="none" options={[["none", "None yet"], ["some", "A little"], ["professional", "Professional"]]} /></div>
        <div className="grid gap-4 sm:grid-cols-3">
          <div><label className="label" htmlFor="m-height">Height (cm)</label><input id="m-height" name="height_cm" type="number" min={120} max={230} inputMode="numeric" className="input" placeholder="172" /></div>
          <div><label className="label" htmlFor="m-top">Top size</label><input id="m-top" name="top_size" maxLength={10} className="input" placeholder="M" /></div>
          <div><label className="label" htmlFor="m-bottom">Bottom / waist size</label><input id="m-bottom" name="bottom_size" maxLength={10} className="input" placeholder="32 or M" /></div>
          <div><label className="label" htmlFor="m-ig">Instagram (optional)</label><input id="m-ig" name="instagram" maxLength={120} className="input" placeholder="@yourname" /></div>
          <div><label className="label" htmlFor="m-tt">TikTok (optional)</label><input id="m-tt" name="tiktok" maxLength={120} className="input" placeholder="@yourname" /></div>
          <div><label className="label" htmlFor="m-avail">When are you free?</label><input id="m-avail" name="availability" maxLength={300} className="input" placeholder="Weekends, evenings" /></div>
        </div>
        <div><label className="label" htmlFor="m-about">Tell us about yourself (optional)</label>
          <textarea id="m-about" name="about" maxLength={1000} rows={3} className="input" placeholder="Your style, why you'd like to model for KOTARE, anything we should know." /></div>
      </fieldset>

      <fieldset>
        <legend className="font-display text-lg font-bold">Your photos</legend>
        <p className="mt-1 text-sm text-muted">Add 2 to 4 recent photos: <b>one close-up of your face</b> and <b>one full-length photo</b>. Natural, no heavy filters. Phone photos are perfect.</p>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {photos.map((p, i) => (
            <div key={p.url} className="relative aspect-[3/4] overflow-hidden rounded-xl bg-paper">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.url} alt={`Photo ${i + 1}`} className="size-full object-cover" />
              <button type="button" aria-label="Remove photo" onClick={() => { URL.revokeObjectURL(p.url); setPhotos(photos.filter((_, j) => j !== i)); }}
                className="absolute right-2 top-2 grid size-7 place-items-center rounded-full bg-black/60 text-white"><X className="size-4" /></button>
            </div>
          ))}
          {photos.length < 4 && (
            <button type="button" onClick={() => fileRef.current?.click()}
              className={cn("grid aspect-[3/4] place-items-center rounded-xl border-2 border-dashed border-line text-sm text-muted hover:border-ink")}>
              <span className="flex flex-col items-center gap-2"><Camera className="size-6" />Add photo</span>
            </button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden"
          onChange={async (e) => {
            const picked = Array.from(e.target.files ?? []).slice(0, 4 - photos.length);
            e.target.value = "";
            const shrunk = await Promise.all(picked.map(shrink));
            setPhotos((cur) => [...cur, ...shrunk.map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, 4));
          }} />
      </fieldset>

      <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <label className="flex items-start gap-3 text-sm">
        <input type="checkbox" name="consent" required className="mt-0.5 size-4" />
        <span>I&apos;m 18 or older and I agree that KOTARE may contact me about modelling and photo shoots. My photos are only seen by the KOTARE team and are deleted if I ask, or within 12 months if I&apos;m not selected. See our <Link className="underline" href="/pages/privacy-policy">privacy policy</Link>.</span>
      </label>
      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
      <button className="btn-accent w-full justify-center sm:w-auto" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}{busy ? "Sending…" : "Send my application"}</button>
      <p className="text-xs text-muted">Applying doesn&apos;t guarantee a booking. Before any shoot we&apos;ll agree the details with you, including how your photos will be used.</p>
    </form>
  );
}
