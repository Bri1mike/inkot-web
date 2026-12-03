"use client";
import { Printer } from "lucide-react";

export function PrintButton() {
  return <button onClick={() => window.print()} className="btn-outline btn-sm print:hidden"><Printer className="size-3.5" /> Packing slip</button>;
}
