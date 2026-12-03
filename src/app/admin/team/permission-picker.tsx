"use client";
import { useState } from "react";
import { ALL_PERMISSIONS, PERMISSION_INFO, ROLE_PRESETS, type Permission } from "@/lib/permissions";
import { cn } from "@/lib/utils";

export function PermissionPicker({
  initial = [], initialRole = "staff", canMakeAdmin, canGrantTeam, compact = false,
}: { initial?: Permission[]; initialRole?: "staff" | "admin"; canMakeAdmin: boolean; canGrantTeam: boolean; compact?: boolean }) {
  const [perms, setPerms] = useState<Permission[]>(initial);
  const [role, setRole] = useState(initialRole);
  const toggle = (p: Permission) => setPerms((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  return (
    <div className="space-y-3">
      <input type="hidden" name="role" value={role} />
      {!compact && (
        <div>
          <p className="label">Quick presets</p>
          <div className="flex flex-wrap gap-2">
            {ROLE_PRESETS.map((r) => (
              <button type="button" key={r.key} title={r.description}
                onClick={() => { setRole("staff"); setPerms(r.permissions); }}
                className="rounded-full border border-line bg-white px-3 py-1 text-xs font-medium hover:border-ink">{r.label}</button>
            ))}
            {canMakeAdmin && (
              <button type="button" onClick={() => setRole("admin")}
                className={cn("rounded-full border px-3 py-1 text-xs font-medium", role === "admin" ? "border-flame bg-flame text-white" : "border-line bg-white hover:border-ink")}>
                Full admin
              </button>
            )}
          </div>
        </div>
      )}
      {role === "admin" ? (
        <div className="rounded-xl bg-flame/10 p-3 text-sm text-flame-dark">
          Full admin: can do everything, including managing other admins.
          <button type="button" onClick={() => setRole("staff")} className="ml-2 underline">Make operator instead</button>
        </div>
      ) : (
        <div className={cn("grid gap-2", compact ? "sm:grid-cols-4" : "sm:grid-cols-2")}>
          {ALL_PERMISSIONS.filter((p) => p !== "team" || canGrantTeam || perms.includes("team")).map((p) => (
            <label key={p} className={cn("flex cursor-pointer gap-2 rounded-xl border p-3 text-sm transition",
              perms.includes(p) ? "border-ink bg-paper" : "border-line", p === "team" && !canGrantTeam && "pointer-events-none opacity-60")}>
              <input type="checkbox" name="permissions" value={p} checked={perms.includes(p)} onChange={() => toggle(p)} className="mt-0.5 accent-[#FF6A00]" />
              <span><span className="block font-semibold">{PERMISSION_INFO[p].label}</span>
                {!compact && <span className="block text-xs text-muted">{PERMISSION_INFO[p].description}</span>}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
