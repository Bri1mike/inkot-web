import Link from "next/link";
import { SlidersHorizontal, X } from "lucide-react";
import { cn } from "@/lib/utils";

const SIZE_ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL"];
export function sortSizes(sizes: string[]) {
  return [...sizes].sort((a, b) => {
    const ia = SIZE_ORDER.indexOf(a.toUpperCase()), ib = SIZE_ORDER.indexOf(b.toUpperCase());
    if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    const na = parseFloat(a), nb = parseFloat(b);
    return !isNaN(na) && !isNaN(nb) ? na - nb : a.localeCompare(b);
  });
}

export interface FilterState { sizes: string[]; colors: string[]; min?: number; max?: number }

/** Size, colour and price filters as a plain GET form, so they work without JavaScript and links are shareable. */
export function ShopFilters({ sizes, colors, state, keep, clearHref, priceRange }: {
  sizes: string[]; colors: { name: string; hex: string | null }[]; state: FilterState;
  keep: Record<string, string | undefined>; clearHref: string; priceRange: [number, number];
}) {
  const active = state.sizes.length + state.colors.length + (state.min != null ? 1 : 0) + (state.max != null ? 1 : 0);
  return (
    <details className="group relative" open={false}>
      <summary className={cn("btn btn-sm cursor-pointer list-none border [&::-webkit-details-marker]:hidden", active ? "border-ink bg-ink text-white" : "border-line")}>
        <SlidersHorizontal className="size-4" />Filter{active ? ` (${active})` : ""}
      </summary>
      <form method="get" className="absolute right-0 z-30 mt-2 w-[min(92vw,360px)] space-y-5 rounded-2xl border border-line bg-white p-5 shadow-xl">
        {Object.entries(keep).map(([k, v]) => v ? <input key={k} type="hidden" name={k} value={v} /> : null)}
        {sizes.length > 0 && (
          <fieldset>
            <legend className="label">Size (in stock)</legend>
            <div className="flex flex-wrap gap-2">
              {sizes.map((s) => (
                <label key={s} className="cursor-pointer">
                  <input type="checkbox" name="size" value={s} defaultChecked={state.sizes.includes(s)} className="peer sr-only" />
                  <span className="block min-w-11 rounded-lg border border-line px-3 py-2 text-center text-sm font-semibold peer-checked:border-ink peer-checked:bg-ink peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-flame">{s}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {colors.length > 0 && (
          <fieldset>
            <legend className="label">Colour</legend>
            <div className="flex flex-wrap gap-2">
              {colors.map((c) => (
                <label key={c.name} className="cursor-pointer">
                  <input type="checkbox" name="color" value={c.name} defaultChecked={state.colors.includes(c.name)} className="peer sr-only" />
                  <span className="flex items-center gap-2 rounded-full border border-line py-1.5 pl-1.5 pr-3 text-sm peer-checked:border-ink peer-checked:bg-paper peer-checked:font-semibold peer-focus-visible:ring-2 peer-focus-visible:ring-flame">
                    <span className="size-5 rounded-full border border-ink/10" style={{ background: c.hex ?? "#ddd" }} aria-hidden />{c.name}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <fieldset>
          <legend className="label">Price (GH₵)</legend>
          <div className="flex items-center gap-2">
            <label className="sr-only" htmlFor="f-min">Minimum price</label>
            <input id="f-min" name="min" type="number" min={0} step={1} placeholder={String(priceRange[0])} defaultValue={state.min} className="input" />
            <span className="text-muted">to</span>
            <label className="sr-only" htmlFor="f-max">Maximum price</label>
            <input id="f-max" name="max" type="number" min={0} step={1} placeholder={String(priceRange[1])} defaultValue={state.max} className="input" />
          </div>
        </fieldset>
        <div className="flex gap-2">
          <button className="btn-primary flex-1">Show results</button>
          {active > 0 && <Link href={clearHref} className="btn-outline"><X className="size-4" />Clear</Link>}
        </div>
      </form>
    </details>
  );
}
