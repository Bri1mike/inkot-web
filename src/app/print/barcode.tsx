"use client";
import { useEffect, useRef, useState } from "react";
import JsBarcode from "jsbarcode";
import QRCode from "qrcode";

/** Code 128 barcode as crisp SVG (prints sharp on thermal printers). */
export function Barcode({ value, height = 40, width = 1.6, fontSize = 0, className }: { value: string; height?: number; width?: number; fontSize?: number; className?: string }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    try {
      JsBarcode(ref.current, value, { format: "CODE128", height, width, margin: 0, displayValue: fontSize > 0, fontSize, textMargin: 1, background: "transparent" });
    } catch { /* invalid characters */ }
  }, [value, height, width, fontSize]);
  return <svg ref={ref} className={className} />;
}

export function QR({ value, size = 120, className }: { value: string; size?: number; className?: string }) {
  const [svg, setSvg] = useState("");
  useEffect(() => { QRCode.toString(value, { type: "svg", margin: 0, errorCorrectionLevel: "M" }).then(setSvg).catch(() => setSvg("")); }, [value]);
  return <div className={className} style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: svg }} />;
}

export function PrintBar({ children, onPrint }: { children?: React.ReactNode; onPrint?: () => void }) {
  return (
    <div className="sticky top-0 z-10 flex flex-wrap items-center gap-3 border-b border-line bg-white px-4 py-3 print:hidden">
      {children}
      <button onClick={() => (onPrint ? onPrint() : window.print())} className="btn-primary btn-sm ml-auto">Print</button>
    </div>
  );
}
