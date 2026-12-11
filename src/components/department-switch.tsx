"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DEPT_COOKIE, DEPTS, DEPT_LABEL, isDept, type Dept } from "@/lib/department";
import { cn } from "@/lib/utils";

export function readDept(): Dept | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(new RegExp(`(?:^|; )${DEPT_COOKIE}=([^;]*)`));
  return m && isDept(m[1]) ? m[1] : null;
}

/** The department being browsed (from the page, or remembered on this device). */
export function useActiveDept(): Dept | null {
  const path = usePathname();
  const [dept, setDept] = useState<Dept | null>(null);
  useEffect(() => {
    const sync = () => setDept(path === "/" ? null : path === "/women" || path === "/men" ? (path.slice(1) as Dept) : readDept());
    sync();
    window.addEventListener("inkot-dept", sync);
    return () => window.removeEventListener("inkot-dept", sync);
  }, [path]);
  return dept;
}

/** Women | Men tabs in the header. The active one is the department being browsed. */
export function DepartmentSwitch({ className, large = false }: { className?: string; large?: boolean }) {
  const dept = useActiveDept();
  return (
    <nav aria-label="Department" className={cn("flex items-center rounded-full bg-paper p-0.5", className)}>
      {DEPTS.map((d) => (
        <Link key={d} href={`/${d}`} aria-current={dept === d ? "page" : undefined}
          className={cn("rounded-full font-semibold transition", large ? "px-5 py-2 text-base" : "px-3 py-1 text-xs sm:px-4 sm:text-sm",
            dept === d ? "bg-ink text-white" : "text-ink/70 hover:text-ink")}>
          {DEPT_LABEL[d]}
        </Link>
      ))}
    </nav>
  );
}

/**
 * Remembers the department on this device: rendered on /women and /men (sets it)
 * and on the home page (clears it). Done in the browser so link prefetches can't
 * switch departments by accident.
 */
export function RememberDept({ dept }: { dept: Dept | null }) {
  useEffect(() => {
    document.cookie = dept
      ? `${DEPT_COOKIE}=${dept}; path=/; max-age=${60 * 60 * 24 * 30}; samesite=lax`
      : `${DEPT_COOKIE}=; path=/; max-age=0; samesite=lax`;
    window.dispatchEvent(new Event("inkot-dept"));
  }, [dept]);
  return null;
}
