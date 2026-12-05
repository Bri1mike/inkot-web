"use client";
import { useEffect, useRef, useState } from "react";
import { Ruler, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";

type Fit = "snug" | "regular" | "relaxed";
type Body = "women" | "men";
interface Answers { height: number; weight: number; usual: string; fit: Fit; body: Body }
interface SizeRow { size: string; m: Record<string, number> }

const KEY = "kotare.fit.v1";
const ORDER = ["XXS", "XS", "S", "M", "L", "XL", "XXL", "2XL", "3XL", "4XL"];

/** Rough body measurements from height and weight (cm), tuned for adults. */
function estimate(a: Answers) {
  const chest = a.body === "men" ? 0.62 * a.weight + 0.15 * a.height + 25 : 0.6 * a.weight + 0.12 * a.height + 33;
  const waist = a.body === "men" ? 0.6 * a.weight + 0.13 * a.height + 15 : 0.55 * a.weight + 0.1 * a.height + 20;
  const hip = a.body === "men" ? 0.5 * a.weight + 0.2 * a.height + 25 : 0.6 * a.weight + 0.2 * a.height + 25;
  return { chest, waist, hip };
}
const EASE = { chest: { snug: 4, regular: 10, relaxed: 15 }, waist: { snug: 0, regular: 2, relaxed: 6 }, hip: { snug: 2, regular: 6, relaxed: 12 } };

export function recommend(sizes: SizeRow[], a: Answers, reviewFit: "small" | "true" | "large" | null) {
  const body = estimate(a);
  const key = sizes.some((s) => s.m.chest_cm) ? "chest" : sizes.some((s) => s.m.waist_cm) ? "waist" : sizes.some((s) => s.m.hip_cm) ? "hip" : null;
  if (!key) return null;
  const need = body[key] + EASE[key][a.fit];
  const rows = sizes.filter((s) => s.m[`${key}_cm`]);
  let idx = rows.findIndex((s) => s.m[`${key}_cm`] * 2 >= need - 2); // 2 cm tolerance
  if (idx < 0) idx = rows.length - 1;
  // Lean towards the size they usually wear, at most one step.
  const usualIdx = rows.findIndex((s) => s.size === a.usual);
  if (usualIdx >= 0 && Math.abs(usualIdx - idx) >= 2) idx += usualIdx > idx ? 1 : -1;
  // Reviewers say it runs small/large: adjust when it's close.
  const margin = rows[idx].m[`${key}_cm`] * 2 - need;
  if (reviewFit === "small" && margin < 3 && idx < rows.length - 1) idx += 1;
  if (reviewFit === "large" && idx > 0 && rows[idx - 1].m[`${key}_cm`] * 2 >= need - 3) idx -= 1;
  const pick = rows[idx];
  const label = { chest: "chest", waist: "waist", hip: "hips" }[key];
  return { size: pick.size, key, label, body: Math.round(body[key]), garment: Math.round(pick.m[`${key}_cm`] * 2), roomy: Math.round(pick.m[`${key}_cm`] * 2 - body[key]) };
}

export function FitFinder({ sizes, gender, reviewFit, onPick }: {
  sizes: SizeRow[]; gender: "women" | "men" | "unisex"; reviewFit: "small" | "true" | "large" | null; onPick: (size: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const sortedSizes = [...new Set(sizes.map((s) => s.size))].sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y));
  const [a, setA] = useState<Answers>({ height: 170, weight: 70, usual: sortedSizes[Math.floor(sortedSizes.length / 2)] ?? "", fit: "regular", body: gender === "women" ? "women" : "men" });
  const [result, setResult] = useState<ReturnType<typeof recommend>>(null);
  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem(KEY) ?? "null"); if (saved) setA((cur) => ({ ...cur, ...saved, body: gender === "unisex" ? saved.body ?? cur.body : gender })); } catch { /* ignore */ }
  }, [gender]);
  if (!sizes.some((s) => s.m.chest_cm || s.m.waist_cm || s.m.hip_cm)) return null;

  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => setA({ ...a, [k]: v });
  return (
    <>
      <button type="button" onClick={() => { setResult(null); ref.current?.showModal(); }} className="flex items-center gap-1 text-xs font-semibold text-flame underline underline-offset-4">
        <Sparkles className="size-3" aria-hidden />Find my size
      </button>
      <dialog ref={ref} className="m-auto w-[min(94vw,440px)] rounded-2xl p-0 backdrop:bg-ink/50" aria-labelledby="ff-title">
        <form method="dialog" className="space-y-5 p-6" onSubmit={(e) => {
          e.preventDefault();
          try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* ignore */ }
          setResult(recommend(sizes, a, reviewFit));
        }}>
          <div className="flex items-start justify-between">
            <h2 id="ff-title" className="flex items-center gap-2 font-display text-xl font-bold"><Ruler className="size-5 text-flame" aria-hidden />Find my size</h2>
            <button type="button" aria-label="Close" onClick={() => ref.current?.close()} className="p-1"><X className="size-5" /></button>
          </div>
          {result ? (
            <div className="space-y-4" role="status">
              <div className="rounded-2xl bg-paper p-5 text-center">
                <p className="text-sm text-muted">We recommend</p>
                <p className="mt-1 font-display text-5xl font-bold">{result.size}</p>
              </div>
              <p className="text-sm text-muted">Size {result.size} measures about <b className="text-ink">{result.garment} cm</b> around the {result.label}. We estimate yours at about {result.body} cm, so you&apos;ll have roughly {result.roomy} cm of room for a {a.fit} fit.{reviewFit === "small" ? " Reviewers say this piece runs small, so we've allowed for that." : reviewFit === "large" ? " Reviewers say this piece runs large, so we've allowed for that." : ""}</p>
              <div className="flex gap-2">
                <button type="button" className="btn-primary flex-1" onClick={() => { onPick(result.size); ref.current?.close(); }}>Choose size {result.size}</button>
                <button type="button" className="btn-outline" onClick={() => setResult(null)}>Change answers</button>
              </div>
              <p className="text-xs text-muted">An estimate from height and weight. Still unsure? Compare the garment measurements with a piece you own, or message us on WhatsApp.</p>
            </div>
          ) : (
            <>
              {gender === "unisex" && (
                <fieldset>
                  <legend className="label">Fit me as</legend>
                  <div className="flex gap-2">{(["women", "men"] as const).map((b) => (
                    <button key={b} type="button" aria-pressed={a.body === b} onClick={() => set("body", b)}
                      className={cn("flex-1 rounded-xl border py-2.5 text-sm font-semibold", a.body === b ? "border-ink bg-ink text-white" : "border-line")}>{b === "women" ? "Women's" : "Men's"}</button>))}</div>
                </fieldset>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div><label className="label" htmlFor="ff-h">Height (cm)</label><input id="ff-h" type="number" min={130} max={220} required className="input" value={a.height} onChange={(e) => set("height", Number(e.target.value))} /></div>
                <div><label className="label" htmlFor="ff-w">Weight (kg)</label><input id="ff-w" type="number" min={35} max={200} required className="input" value={a.weight} onChange={(e) => set("weight", Number(e.target.value))} /></div>
              </div>
              <div>
                <label className="label" htmlFor="ff-u">Size you usually wear</label>
                <select id="ff-u" className="input" value={a.usual} onChange={(e) => set("usual", e.target.value)}>
                  <option value="">Not sure</option>{sortedSizes.map((s) => <option key={s}>{s}</option>)}
                </select>
              </div>
              <fieldset>
                <legend className="label">How do you like it to fit?</legend>
                <div className="grid grid-cols-3 gap-2">{([["snug", "Snug"], ["regular", "Regular"], ["relaxed", "Relaxed"]] as const).map(([v, l]) => (
                  <button key={v} type="button" aria-pressed={a.fit === v} onClick={() => set("fit", v)}
                    className={cn("rounded-xl border py-2.5 text-sm font-semibold", a.fit === v ? "border-ink bg-ink text-white" : "border-line")}>{l}</button>))}</div>
              </fieldset>
              <button className="btn-primary w-full">Show my size</button>
            </>
          )}
        </form>
      </dialog>
    </>
  );
}
