"use client";
import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, Copy, Loader2 } from "lucide-react";
import { PROMO_STORAGE_KEY } from "@/lib/discounts";
import { formatGHS } from "@/lib/money";
import { requestStudentCode, verifyStudentCode, type StudentCode } from "./actions";

export function StudentForm({ percent }: { percent: number }) {
  const [step, setStep] = useState<"email" | "code" | "done">("email");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [school, setSchool] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [result, setResult] = useState<StudentCode | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, start] = useTransition();

  const send = (website = "") => start(async () => {
    setError(null); setInfo(null);
    const r = await requestStudentCode(email, website);
    if (!r.ok) { setError(r.error); return; }
    setSchool(r.institution); setStep("code"); setCode("");
    setInfo(`We sent a 6-digit code to ${email.trim().toLowerCase()}.`);
  });

  if (step === "done" && result) {
    const until = result.endsAt ? new Date(result.endsAt).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null;
    return (
      <div className="text-center">
        <span className="mx-auto grid size-12 place-items-center rounded-full bg-flame/10 text-flame"><Check className="size-6" /></span>
        <h2 className="mt-4 font-display text-2xl font-bold">You&apos;re verified!</h2>
        <p className="mt-1 text-sm text-muted">Here&apos;s your personal student code. We&apos;ve emailed it to you too.</p>
        <button type="button" onClick={() => { navigator.clipboard?.writeText(result.code); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
          className="mx-auto mt-5 flex items-center gap-3 rounded-xl bg-ink px-6 py-4 font-mono text-2xl font-bold tracking-widest text-white">
          {result.code}{copied ? <Check className="size-5 text-flame" /> : <Copy className="size-5 text-white/60" />}
        </button>
        <p className="mt-3 font-semibold text-flame">{result.percent}% off</p>
        <p className="mt-1 text-xs text-muted">
          {[result.maxUses && `Up to ${result.maxUses} orders`, result.minSubtotal && `orders over ${formatGHS(result.minSubtotal)}`, until && `valid until ${until}`].filter(Boolean).join(" · ")}
        </p>
        <Link href={`/shop?promo=${encodeURIComponent(result.code)}`} className="btn-accent mt-6 w-full justify-center"
          onClick={() => { try { localStorage.setItem(PROMO_STORAGE_KEY, result.code); } catch { /* ignore */ } }}>Shop with my discount</Link>
        <p className="mt-3 text-xs text-muted">It&apos;s added at checkout automatically on this device.</p>
      </div>
    );
  }

  return (
    <div>
      <h2 className="font-display text-2xl font-bold">{step === "email" ? `Get ${percent}% off` : "Check your inbox"}</h2>
      <p className="mt-1 text-sm text-muted">{step === "email" ? "Use the email your university gave you." : info}</p>
      {step === "email" ? (
        <form className="mt-5 space-y-4" onSubmit={(e) => { e.preventDefault(); send(String(new FormData(e.currentTarget).get("website") ?? "")); }}>
          <div><label className="label" htmlFor="st-name">Your name</label>
            <input id="st-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoComplete="name" placeholder="Ama Mensah" /></div>
          <div><label className="label" htmlFor="st-email">Student email</label>
            <input id="st-email" type="email" required className="input" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200}
              autoComplete="email" inputMode="email" placeholder="yourname@st.ug.edu.gh" /></div>
          <input name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
          <button className="btn-primary w-full justify-center" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Send my code</button>
          <p className="text-xs text-muted">We only use your student email to confirm you&apos;re a student and send your code. See our <Link className="underline" href="/pages/privacy-policy">privacy policy</Link>.</p>
        </form>
      ) : (
        <form className="mt-5 space-y-4" onSubmit={(e) => {
          e.preventDefault();
          start(async () => {
            setError(null);
            const r = await verifyStudentCode(email, code, name);
            if (!r.ok) { setError(r.error); return; }
            setResult(r.result); setStep("done");
          });
        }}>
          {school && <p className="text-sm"><span className="badge bg-paper text-ink">{school}</span></p>}
          <div><label className="label" htmlFor="st-code">6-digit code</label>
            <input id="st-code" className="input text-center font-mono text-2xl tracking-[0.5em]" value={code} required autoFocus
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="••••••" /></div>
          {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700" role="alert">{error}</p>}
          <button className="btn-primary w-full justify-center" disabled={busy || code.length !== 6}>{busy && <Loader2 className="size-4 animate-spin" />}Confirm</button>
          <div className="flex justify-between text-sm">
            <button type="button" className="text-muted underline" onClick={() => { setStep("email"); setError(null); }}>Change email</button>
            <button type="button" className="text-muted underline" disabled={busy} onClick={() => send()}>Send a new code</button>
          </div>
          <p className="text-xs text-muted">Can&apos;t see it? Check your spam or junk folder. The code works for 15 minutes.</p>
        </form>
      )}
    </div>
  );
}
