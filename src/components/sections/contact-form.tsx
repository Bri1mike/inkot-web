"use client";
import { useState, useTransition } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import { sendContactMessage } from "./contact-action";

const TOPICS = ["Order or delivery", "Sizing or product question", "Return or exchange", "Payment", "Business or partnership", "Something else"];

export function ContactForm({ buttonLabel, successText }: { buttonLabel: string; successText: string }) {
  const [f, setF] = useState({ name: "", email: "", phone: "", orderNumber: "", topic: TOPICS[0], message: "", website: "" });
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF({ ...f, [k]: e.target.value });

  if (done) {
    return (
      <div className="flex flex-col items-center gap-3 py-10 text-center" role="status">
        <CheckCircle2 className="size-10 text-flame" aria-hidden />
        <p className="text-lg font-semibold">{successText}</p>
      </div>
    );
  }
  return (
    <form className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => { e.preventDefault(); setError(null); start(async () => { const r = await sendContactMessage(f); if (r.ok) setDone(true); else setError(r.error); }); }}>
      <div><label htmlFor="c-name" className="label">Your name</label>
        <input id="c-name" required autoComplete="name" className="input" value={f.name} onChange={set("name")} /></div>
      <div><label htmlFor="c-email" className="label">Email address</label>
        <input id="c-email" required type="email" autoComplete="email" className="input" value={f.email} onChange={set("email")} /></div>
      <div><label htmlFor="c-phone" className="label">Phone or WhatsApp <span className="font-normal text-muted">(optional)</span></label>
        <input id="c-phone" type="tel" autoComplete="tel" className="input" placeholder="024 123 4567" value={f.phone} onChange={set("phone")} /></div>
      <div><label htmlFor="c-order" className="label">Order number <span className="font-normal text-muted">(if you have one)</span></label>
        <input id="c-order" className="input" placeholder="KOT-100123" value={f.orderNumber} onChange={set("orderNumber")} /></div>
      <div className="sm:col-span-2"><label htmlFor="c-topic" className="label">What is it about?</label>
        <select id="c-topic" className="input" value={f.topic} onChange={set("topic")}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></div>
      <div className="sm:col-span-2"><label htmlFor="c-msg" className="label">Message</label>
        <textarea id="c-msg" required rows={5} className="input min-h-32" value={f.message} onChange={set("message")} /></div>
      <div className="hidden" aria-hidden><label htmlFor="c-web">Website</label><input id="c-web" tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} /></div>
      {error && <p className="rounded-xl bg-danger/10 p-3 text-sm text-danger sm:col-span-2" role="alert">{error}</p>}
      <div className="sm:col-span-2">
        <button disabled={pending} className="btn-primary w-full sm:w-auto">{pending && <Loader2 className="size-4 animate-spin" />}{buttonLabel || "Send message"}</button>
      </div>
    </form>
  );
}
