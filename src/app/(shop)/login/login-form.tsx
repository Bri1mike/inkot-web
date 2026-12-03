"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Mail } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function LoginForm({ next }: { next: string }) {
  const [mode, setMode] = useState<"link" | "password">("link");
  const [state, setState] = useState<"idle" | "loading" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setState("loading");
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email"));
    const supabase = createClient();
    if (mode === "link") {
      const { error } = await supabase.auth.signInWithOtp({
        email,
        options: { emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
      });
      if (error) { setError(error.message); setState("idle"); } else setState("sent");
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password: String(fd.get("password")) });
      if (error) { setError("Incorrect email or password."); setState("idle"); }
      else { router.replace(next); router.refresh(); }
    }
  }

  if (state === "sent") {
    return (
      <div className="card mt-8 p-6 text-center">
        <Mail className="mx-auto mb-3 size-8 text-flame" />
        <p className="font-semibold">Check your email</p>
        <p className="mt-1 text-sm text-muted">We sent you a secure sign-in link.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="mt-8 space-y-4">
      <div><label className="label" htmlFor="email">Email</label>
        <input id="email" name="email" type="email" required autoComplete="email" className="input" /></div>
      {mode === "password" && (
        <div><label className="label" htmlFor="password">Password</label>
          <input id="password" name="password" type="password" required autoComplete="current-password" className="input" /></div>
      )}
      {error && <p className="text-sm text-flame">{error}</p>}
      <button className="btn-primary w-full" disabled={state === "loading"}>
        {state === "loading" && <Loader2 className="size-4 animate-spin" />}
        {mode === "link" ? "Email me a sign-in link" : "Sign in"}
      </button>
      <button type="button" onClick={() => setMode(mode === "link" ? "password" : "link")} className="w-full text-center text-sm text-muted underline underline-offset-4">
        {mode === "link" ? "Sign in with a password instead" : "Email me a link instead"}
      </button>
    </form>
  );
}
