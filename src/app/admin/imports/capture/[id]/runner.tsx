"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Loader2, XCircle } from "lucide-react";
import { processCapture } from "../../actions";
import type { ImportResult } from "@/lib/importer/create";

export function CaptureRunner({ id }: { id: string }) {
  const [r, setR] = useState<ImportResult | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    processCapture(id).then(setR).catch(() => setR({ ok: false, error: "Something went wrong. Try the button again." }));
  }, [id]);

  return (
    <div className="mx-auto max-w-lg py-16">
      <div className="rounded-2xl border border-line bg-white p-8 text-center">
        {!r ? (
          <>
            <Loader2 className="mx-auto size-10 animate-spin text-flame" />
            <h1 className="mt-4 font-display text-2xl font-bold">Importing the product…</h1>
            <p className="mt-2 text-sm text-muted">Copying photos, reading colours and sizes, translating and pricing. This takes 10 to 30 seconds.</p>
          </>
        ) : r.ok ? (
          <>
            <CheckCircle2 className="mx-auto size-10 text-green-600" />
            <h1 className="mt-4 font-display text-2xl font-bold">Draft ready</h1>
            <p className="mt-1 font-semibold">{r.title}</p>
            {r.notes.length > 0 && <ul className="mx-auto mt-4 max-w-sm list-disc space-y-1 pl-5 text-left text-sm text-muted">{r.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
            <div className="mt-6 flex flex-wrap justify-center gap-3">
              <Link href={`/admin/products/${r.productId}`} className="btn-primary">Review & edit</Link>
              <Link href="/admin/imports" className="btn-outline">All imports</Link>
            </div>
            <p className="mt-4 text-xs text-muted">It&apos;s a draft, so customers can&apos;t see it until you publish it.</p>
          </>
        ) : (
          <>
            <XCircle className="mx-auto size-10 text-red-600" />
            <h1 className="mt-4 font-display text-2xl font-bold">Couldn&apos;t import</h1>
            <p className="mt-2 text-sm text-muted">{r.error}</p>
            <Link href="/admin/imports" className="btn-outline mt-6">Back to imports</Link>
          </>
        )}
      </div>
    </div>
  );
}
