import type { Metadata } from "next";
import Link from "next/link";
import { UnsubscribeButton } from "./unsubscribe-button";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

export default async function UnsubscribePage({ searchParams }: { searchParams: Promise<{ e?: string; t?: string }> }) {
  const { e = "", t = "" } = await searchParams;
  return (
    <div className="container-x max-w-lg py-20 text-center">
      <h1 className="h-display text-3xl">Unsubscribe</h1>
      {e && t ? (
        <>
          <p className="mt-4 text-muted">Stop promotional emails from KOTARE to <b className="text-ink">{e}</b>?</p>
          <div className="mt-8 flex justify-center"><UnsubscribeButton email={e} token={t} /></div>
        </>
      ) : (
        <p className="mt-4 text-muted">Please use the unsubscribe link at the bottom of one of our emails.</p>
      )}
      <p className="mt-10 text-sm text-muted">Changed your mind? <Link href="/" className="underline">Back to the shop</Link></p>
    </div>
  );
}
