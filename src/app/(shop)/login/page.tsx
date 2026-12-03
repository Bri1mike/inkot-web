import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const safeNext = next?.startsWith("/") && !next.startsWith("//") ? next : "/account";
  return (
    <div className="container-x max-w-md py-16">
      <h1 className="h-display text-4xl">Sign in</h1>
      <p className="mt-2 text-muted">Track orders, save your details and check out faster.</p>
      {error && <p className="mt-4 rounded-xl bg-flame/10 p-3 text-sm text-flame-dark">That sign-in link has expired. Please request a new one.</p>}
      <LoginForm next={safeNext} />
    </div>
  );
}
