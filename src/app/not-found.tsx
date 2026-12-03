import Link from "next/link";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 p-8 text-center">
      <Logo />
      <h1 className="h-display text-5xl">Page not found</h1>
      <p className="text-muted">The page you&apos;re looking for has moved or doesn&apos;t exist.</p>
      <Link href="/shop" className="btn-primary">Back to the shop</Link>
    </div>
  );
}
