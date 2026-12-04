"use client";
import { cn } from "@/lib/utils";

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="space-y-3 rounded-2xl border border-line bg-white p-4"><h2 className="text-sm font-bold">{title}</h2>{children}</section>;
}
export function Field({ label, value, onChange, type = "text" }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return (
    <label className="block text-sm"><span className="mb-1 block font-medium">{label}</span>
      <input type={type} inputMode={type === "number" ? "decimal" : type === "tel" ? "tel" : undefined} value={value} onChange={(e) => onChange(e.target.value)}
        className="w-full rounded-xl border border-line bg-white p-3 text-base focus:border-ink focus:outline-none" /></label>
  );
}
export function Chips<T extends string>({ value, options, onChange }: { value: string; options: readonly (readonly [T, string])[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map(([v, l]) => (
        <button key={v} type="button" onClick={() => onChange(v)}
          className={cn("rounded-full border px-4 py-2 text-sm font-medium", value === v ? "border-ink bg-ink text-white" : "border-line bg-white")}>{l}</button>
      ))}
    </div>
  );
}
