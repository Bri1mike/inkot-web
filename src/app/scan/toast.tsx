"use client";
import { useCallback, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type ToastState = { text: string; kind: "ok" | "error" | "info"; id: number } | null;

export function useToast() {
  const [toast, setToast] = useState<ToastState>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const show = useCallback((text: string, kind: "ok" | "error" | "info" = "info") => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ text, kind, id: Date.now() });
    timer.current = setTimeout(() => setToast(null), kind === "error" ? 4000 : 2200);
  }, []);
  return { toast, show };
}

export function Toast({ toast }: { toast: ToastState }) {
  if (!toast) return null;
  return (
    <div key={toast.id} role="status" className={cn("fixed inset-x-4 top-16 z-50 mx-auto max-w-md rounded-xl px-4 py-3 text-sm font-semibold shadow-lg",
      toast.kind === "error" ? "bg-flame text-white" : toast.kind === "ok" ? "bg-olive text-white" : "bg-ink text-white")}>{toast.text}</div>
  );
}
