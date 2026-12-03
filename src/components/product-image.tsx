import Image from "next/image";
import { cn } from "@/lib/utils";

/** Product photo with a branded fallback when no photo has been uploaded yet. */
export function ProductImage({
  src, alt, className, sizes = "(min-width: 1024px) 25vw, 50vw", priority, swatch,
}: { src?: string | null; alt: string; className?: string; sizes?: string; priority?: boolean; swatch?: string | null }) {
  if (src) {
    return (
      <div className={cn(className?.includes("absolute") ? "" : "relative", "overflow-hidden bg-paper", className)}>
        <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className="object-cover" />
      </div>
    );
  }
  const initials = alt.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return (
    <div className={cn("@container relative flex items-center justify-center overflow-hidden bg-paper", className)} aria-label={alt} role="img">
      <div className="absolute inset-x-0 bottom-0 h-1/3" style={{ background: swatch ? `${swatch}14` : undefined }} />
      <span className="font-display text-lg font-black text-ink/10 @[160px]:text-5xl">{initials}</span>
      <span className="absolute bottom-3 left-3 hidden text-[10px] @[160px]:block font-semibold uppercase tracking-widest text-ink/30">Photo coming soon</span>
    </div>
  );
}
