import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export function ScanHeader({ title, back = "/scan", right }: { title: string; back?: string | null; right?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 bg-ink px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
      {back && <Link href={back} aria-label="Back" className="-ml-1 rounded-full p-1.5 hover:bg-white/10"><ArrowLeft className="size-5" /></Link>}
      <h1 className="flex-1 truncate text-base font-bold">{title}</h1>
      {right}
    </header>
  );
}
