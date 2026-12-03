"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function WelcomeForm({ defaultName }: { defaultName: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get("password"));
    if (password.length < 10) return setError("Use at least 10 characters.");
    if (password !== fd.get("confirm")) return setError("Passwords don't match.");
    setBusy(true);
    const sb = createClient();
    const { error } = await sb.auth.updateUser({ password, data: { full_name: String(fd.get("full_name")) } });
    if (error) { setError(error.message); setBusy(false); return; }
    const { data } = await sb.auth.getUser();
    if (data.user) await sb.from("profiles").update({ full_name: String(fd.get("full_name")) }).eq("id", data.user.id);
    router.replace("/admin");
    router.refresh();
  }
  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <div><label className="label">Your name</label><input name="full_name" defaultValue={defaultName} required className="input" /></div>
      <div><label className="label">New password</label><input name="password" type="password" autoComplete="new-password" required className="input" /></div>
      <div><label className="label">Confirm password</label><input name="confirm" type="password" autoComplete="new-password" required className="input" /></div>
      {error && <p className="text-sm text-red-600">{error}</p>}
      <button className="btn-accent w-full" disabled={busy}>{busy && <Loader2 className="size-4 animate-spin" />}Save and continue</button>
      <a href="/admin" className="block text-center text-sm text-muted underline">Skip for now</a>
    </form>
  );
}
