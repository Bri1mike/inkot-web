"use client";
import { useActionState, useEffect, useRef } from "react";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type Result = { ok?: boolean; error?: string; message?: string } | null;

export function ActionForm({
  action, children, className, resetOnSuccess = false, onSuccess,
}: {
  action: (prev: Result, fd: FormData) => Promise<Result>;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  onSuccess?: () => void;
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.();
    }
  }, [state, resetOnSuccess, onSuccess]);
  return (
    <form ref={ref} action={formAction} className={className}>
      {children}
      {state?.error && <p className="mt-2 text-sm text-red-600" role="alert">{state.error}</p>}
      {state?.ok && state.message && <p className="mt-2 text-sm text-olive">{state.message}</p>}
    </form>
  );
}

export function SubmitButton({ children, className, variant = "primary" }: { children: React.ReactNode; className?: string; variant?: "primary" | "accent" | "outline" }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn(variant === "accent" ? "btn-accent" : variant === "outline" ? "btn-outline" : "btn-primary", "btn-sm", className)}>
      {pending && <Loader2 className="size-3.5 animate-spin" />}{children}
    </button>
  );
}
