"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { subscribeNewsletter } from "./newsletter-action";

/** Tabs that switch between server-rendered panels. */
export function Tabs({ labels, panels, dark }: { labels: string[]; panels: React.ReactNode[]; dark?: boolean }) {
  const [i, setI] = useState(0);
  return (
    <div>
      <div role="tablist" className="mb-8 flex gap-2 overflow-x-auto pb-1">
        {labels.map((l, k) => (
          <button key={k} role="tab" aria-selected={i === k} onClick={() => setI(k)}
            className={cn("whitespace-nowrap rounded-full border px-5 py-2 text-sm font-semibold transition",
              i === k ? (dark ? "border-white bg-white text-ink" : "border-ink bg-ink text-white") : (dark ? "border-white/30 text-white" : "border-line hover:border-ink"))}>{l}</button>
        ))}
      </div>
      {panels.map((p, k) => <div key={k} role="tabpanel" hidden={i !== k}>{p}</div>)}
    </div>
  );
}

/** Horizontal scroller with arrow buttons on larger screens. */
export function Carousel({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const go = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <div className="relative">
      <div ref={ref} className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto scroll-smooth px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {children}
      </div>
      <button aria-label="Previous" onClick={() => go(-1)} className="absolute -left-4 top-1/3 hidden size-10 items-center justify-center rounded-full bg-white shadow-md hover:bg-paper md:flex"><ChevronLeft className="size-5" /></button>
      <button aria-label="Next" onClick={() => go(1)} className="absolute -right-4 top-1/3 hidden size-10 items-center justify-center rounded-full bg-white shadow-md hover:bg-paper md:flex"><ChevronRight className="size-5" /></button>
    </div>
  );
}

function parts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

export function Countdown({ endsAt, endedText, dark }: { endsAt: string; endedText: string; dark?: boolean }) {
  const end = Date.parse(endsAt);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  if (!end) return <p className="text-sm opacity-70">Set an end date in the designer.</p>;
  if (now !== null && now >= end) return <p className="text-2xl font-bold">{endedText}</p>;
  const p = parts(end - (now ?? end));
  return (
    <div className="flex justify-center gap-3 sm:gap-4">
      {([["d", "Days"], ["h", "Hours"], ["m", "Mins"], ["s", "Secs"]] as const).map(([k, l]) => (
        <div key={k} className={cn("w-16 rounded-xl py-3 sm:w-20", dark ? "bg-white/10" : "bg-white")}>
          <p className="h-display text-3xl tabular-nums sm:text-4xl" suppressHydrationWarning>{now === null ? "--" : String(p[k]).padStart(2, "0")}</p>
          <p className="text-[11px] uppercase tracking-widest opacity-70">{l}</p>
        </div>
      ))}
    </div>
  );
}

export function NewsletterForm({ collect, buttonLabel, successText, source, dark }: { collect: string; buttonLabel: string; successText: string; source: string; dark?: boolean }) {
  const [value, setValue] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (done) return <div role="status"><p className="text-lg font-semibold">{successText}</p>{done !== successText && <p className="mt-1 text-sm opacity-80">{done}</p>}</div>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); setError(null); start(async () => { const r = await subscribeNewsletter(value, source); if (r.ok) setDone(r.message); else setError(r.error); }); }}
      className="mx-auto flex max-w-md flex-col gap-2 sm:flex-row">
      <input required value={value} onChange={(e) => setValue(e.target.value)} type={collect === "email" ? "email" : collect === "phone" ? "tel" : "text"}
        placeholder={collect === "email" ? "Your email" : collect === "phone" ? "WhatsApp number" : "Email or WhatsApp number"}
        className="input flex-1 text-ink" aria-label="Your contact" />
      <button disabled={pending} className={dark ? "btn bg-white text-ink" : "btn-accent"}>{pending && <Loader2 className="size-4 animate-spin" />}{buttonLabel || "Join"}</button>
      {error && <p className="w-full text-sm text-danger sm:absolute sm:mt-12" role="alert">{error}</p>}
    </form>
  );
}

/** Fade/rise sections in as they scroll into view. */
export function Reveal({ kind, children }: { kind: "fade" | "rise"; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (!("IntersectionObserver" in window)) { setShown(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setShown(true); io.disconnect(); } }, { rootMargin: "0px 0px -10% 0px" });
    io.observe(el); return () => io.disconnect();
  }, []);
  return <div ref={ref} className={cn("transition duration-700 ease-out motion-reduce:transition-none", !shown && (kind === "rise" ? "translate-y-8 opacity-0" : "opacity-0"))}>{children}</div>;
}
