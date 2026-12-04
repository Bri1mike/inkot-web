import { cn } from "@/lib/utils";

export interface Brand { name: string; logoUrl: string | null; logoDarkUrl?: string | null; logoHeight: number }
const DEFAULT_BRAND: Brand = { name: "KOTARE", logoUrl: "/brand/kotare-logo.svg", logoDarkUrl: "/brand/kotare-logo-white.svg", logoHeight: 28 };

/** Uploaded logo if there is one, otherwise a typographic wordmark. */
export function Logo({ className, inverted = false, brand = DEFAULT_BRAND }: { className?: string; inverted?: boolean; brand?: Brand }) {
  if (inverted && brand.logoDarkUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={brand.logoDarkUrl} alt={brand.name} style={{ height: brand.logoHeight, width: "auto" }}
        className={cn("block max-w-[200px] object-contain", className)} />
    );
  }
  if (brand.logoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={brand.logoUrl} alt={brand.name} style={{ height: brand.logoHeight, width: "auto" }}
        className={cn("block max-w-[200px] object-contain", inverted && "brightness-0 invert", className)} />
    );
  }
  const name = brand.name || "KOTARE";
  const tone = inverted ? "text-white" : "text-ink";
  if (name.toUpperCase() === "KOTARE") {
    return (
      <span className={cn("inline-flex items-baseline font-display text-2xl font-black tracking-tight", className)}>
        <span className={tone}>K</span><span className="text-flame">O</span><span className={tone}>TARE</span>
      </span>
    );
  }
  return <span className={cn("font-display text-2xl font-black tracking-tight", tone, className)}>{name}</span>;
}
