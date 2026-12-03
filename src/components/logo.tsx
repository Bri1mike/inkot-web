import { cn } from "@/lib/utils";

/**
 * Placeholder wordmark. Replace with the final INKOT logo (reaching hand in
 * the upper arm of the K) by dropping an SVG into /public and swapping this.
 */
export function Logo({ className, inverted = false }: { className?: string; inverted?: boolean }) {
  return (
    <span className={cn("inline-flex items-baseline font-display text-2xl font-black tracking-tight", className)}>
      <span className={inverted ? "text-white" : "text-ink"}>INK</span>
      <span className="text-flame">O</span>
      <span className={inverted ? "text-white" : "text-ink"}>T</span>
    </span>
  );
}
