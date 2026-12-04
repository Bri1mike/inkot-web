"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ImagePlus, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { Collection } from "@/lib/types";
import { saveCollection } from "./actions";

export function CollectionRow({ collection, productCount, nextSort = 0 }: { collection: Collection | null; productCount: number; nextSort?: number }) {
  const router = useRouter();
  const [name, setName] = useState(collection?.name ?? "");
  const [description, setDescription] = useState(collection?.description ?? "");
  const [image, setImage] = useState<string | null>(collection?.image_url ?? null);
  const [active, setActive] = useState(collection?.is_active ?? true);
  const [gender, setGender] = useState<"women" | "men" | "all">(collection?.gender ?? "all");
  const [busy, setBusy] = useState<"" | "upload" | "save">("");
  const [msg, setMsg] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const dirty = !collection || name !== collection.name || description !== (collection.description ?? "") || image !== collection.image_url || active !== collection.is_active || gender !== (collection.gender ?? "all");

  async function upload(f: File) {
    setBusy("upload"); setMsg(null);
    const sb = createClient();
    const path = `collections/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${(f.name.split(".").pop() ?? "jpg").toLowerCase()}`;
    const { error } = await sb.storage.from("product-media").upload(path, f, { cacheControl: "31536000", contentType: f.type });
    if (error) setMsg(error.message);
    else setImage(sb.storage.from("product-media").getPublicUrl(path).data.publicUrl);
    setBusy("");
  }

  async function save() {
    setBusy("save"); setMsg(null);
    const res = await saveCollection({ id: collection?.id, name, description, image_url: image, is_active: active, gender, sort_order: collection?.sort_order ?? nextSort });
    setBusy("");
    if (!res.ok) { setMsg(res.error ?? "Could not save"); return; }
    if (!collection) { setName(""); setDescription(""); setImage(null); }
    setMsg("Saved");
    router.refresh();
  }

  return (
    <div className={cn("card flex flex-col gap-4 p-4 sm:flex-row", !active && "opacity-70")}>
      <button type="button" onClick={() => file.current?.click()}
        className="relative flex h-32 w-full shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-dashed border-line bg-paper text-xs text-muted hover:border-ink sm:w-48">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image ? <img src={image} alt="" className="absolute inset-0 size-full object-cover" /> : null}
        <span className={cn("relative flex items-center gap-1.5 rounded-full px-3 py-1", image && "bg-white/90 text-ink opacity-0 transition hover:opacity-100")}>
          {busy === "upload" ? <Loader2 className="size-4 animate-spin" /> : <ImagePlus className="size-4" />}{image ? "Change image" : "Add image"}
        </span>
      </button>
      <input ref={file} type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
      <div className="flex-1 space-y-2">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={collection ? "" : "New collection name"} className="input py-2 font-semibold" />
        <input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Short description" className="input py-2" />
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
          <div className="flex items-center gap-4">
            <label className="flex items-center gap-2"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Visible in shop</label>
            <select value={gender} onChange={(e) => setGender(e.target.value as typeof gender)} className="rounded-lg border border-line bg-white px-2 py-1 text-xs" aria-label="Department">
              <option value="all">Women &amp; Men</option><option value="women">Women only</option><option value="men">Men only</option>
            </select>
            {collection && <Link href={`/shop?collection=${collection.slug}`} target="_blank" className="text-xs underline">{productCount} products ↗</Link>}
          </div>
          <div className="flex items-center gap-2">
            {msg && <span className={cn("text-xs", msg === "Saved" ? "text-olive" : "text-red-600")}>{msg}</span>}
            <button onClick={save} disabled={!dirty || busy !== "" || !name.trim()} className="btn-primary btn-sm">
              {busy === "save" && <Loader2 className="size-3.5 animate-spin" />}{collection ? "Save" : "Add collection"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
