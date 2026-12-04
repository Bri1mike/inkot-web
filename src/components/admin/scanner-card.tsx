"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import QRCode from "qrcode";
import { ScanLine } from "lucide-react";

/** Desktop: QR to open the scanner on a phone. Phone: a big button. */
export function ScannerCard({ canSell }: { canSell: boolean }) {
  const [svg, setSvg] = useState("");
  useEffect(() => {
    QRCode.toString(`${window.location.origin}/scan`, { type: "svg", margin: 0 }).then(setSvg).catch(() => {});
  }, []);
  return (
    <div className="card mb-6 flex items-center gap-5 p-5">
      <div className="hidden size-24 shrink-0 sm:block" dangerouslySetInnerHTML={{ __html: svg }} />
      <div className="flex-1">
        <p className="font-semibold">Phone scanner</p>
        <p className="text-sm text-muted">
          <span className="hidden sm:inline">Scan this code with your phone camera to open the scanner. </span>
          {canSell ? "Record shop and WhatsApp sales, pack orders by scanning each item, dispatch, deliver and take returns." : "Pack orders by scanning each item, dispatch, deliver and take returns."}
        </p>
      </div>
      <Link href="/scan" className="btn-primary btn-sm shrink-0"><ScanLine className="size-4" />Open</Link>
    </div>
  );
}
