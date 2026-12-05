"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

function waNumber(raw: string) {
  const d = raw.replace(/\D/g, "");
  if (d.length < 9) return null;
  return d.startsWith("0") ? "233" + d.slice(1) : d;
}

/** Floating "Chat on WhatsApp" button. On product pages the message names the product. */
export function WhatsAppButton({ number, brand }: { number: string; brand: string }) {
  const path = usePathname();
  const [href, setHref] = useState<string | null>(null);
  const n = waNumber(number);
  useEffect(() => {
    if (!n) return;
    const product = path.startsWith("/product/") ? document.querySelector("main h1")?.textContent?.trim() : null;
    const order = path.startsWith("/track/") || path.startsWith("/order/") ? path.split("/")[2] : null;
    const text = product ? `Hi ${brand}, I have a question about the ${product}: ${window.location.href}`
      : order ? `Hi ${brand}, I have a question about my order ${order}.`
      : `Hi ${brand}, I have a question.`;
    setHref(`https://wa.me/${n}?text=${encodeURIComponent(text)}`);
  }, [n, path, brand]);
  if (!n || path.startsWith("/checkout") || path.startsWith("/cart/restore")) return null;
  return (
    <a href={href ?? `https://wa.me/${n}`} target="_blank" rel="noreferrer" aria-label="Chat with us on WhatsApp"
      className="group fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-[#25D366] p-3.5 text-white shadow-lg shadow-black/20 transition hover:scale-105 hover:pr-5 focus-visible:outline-offset-4 print:hidden">
      <svg viewBox="0 0 24 24" className="size-7 fill-current" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.05 1.02-1.05 2.49s1.07 2.89 1.22 3.09c.15.2 2.11 3.22 5.1 4.51.71.31 1.27.49 1.7.63.72.23 1.37.2 1.88.12.57-.09 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35M12.05 21.79h-.01a9.9 9.9 0 0 1-5.05-1.38l-.36-.21-3.75.98 1-3.66-.24-.37a9.86 9.86 0 0 1-1.51-5.27c0-5.45 4.44-9.89 9.9-9.89a9.83 9.83 0 0 1 7 2.9 9.83 9.83 0 0 1 2.9 7c0 5.46-4.44 9.9-9.88 9.9M20.47 3.49A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.94L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.16-3.48-8.41"/></svg>
      <span className="hidden text-sm font-semibold group-hover:inline">Chat with us</span>
    </a>
  );
}
