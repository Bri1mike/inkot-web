"use client";
import { useState } from "react";
import { Check, Copy } from "lucide-react";

export function ShareCode({ code, link, amount }: { code: string; link: string; amount: string }) {
  const [copied, setCopied] = useState(false);
  const text = `I shop at KOTARE. Use my code ${code} for ${amount} off your first order: ${link}`;
  return (
    <div className="mt-4 space-y-3">
      <div className="flex items-center justify-between gap-2 rounded-xl bg-white px-4 py-3">
        <span className="font-mono text-lg font-bold tracking-wider">{code}</span>
        <button type="button" className="btn-outline btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* ignore */ } }}>
          {copied ? <><Check className="size-4" />Copied</> : <><Copy className="size-4" />Copy link</>}
        </button>
      </div>
      <a className="btn w-full bg-[#25D366] text-white hover:brightness-95" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(text)}`}>Share on WhatsApp</a>
    </div>
  );
}
