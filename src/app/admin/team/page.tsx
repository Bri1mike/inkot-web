import Link from "next/link";
import { requireStaff } from "@/lib/admin";
import { createAdminClient } from "@/lib/supabase/server";
import { PageHeader } from "@/components/admin/page-header";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { PERMISSION_INFO, type Permission } from "@/lib/permissions";
import { formatDate } from "@/lib/utils";
import { inviteOperator, removeOperator, sendSignInLink, setOperatorActive, updateOperator } from "./actions";
import { PermissionPicker } from "./permission-picker";

export const metadata = { title: "Team" };

interface Member { id: string; email: string; full_name: string | null; role: "staff" | "admin"; permissions: Permission[]; is_active: boolean; invited_at: string | null }

export default async function TeamPage() {
  const { sb, isAdmin, user } = await requireStaff({ perm: "team" });
  const { data } = await sb.from("profiles").select("id, email, full_name, role, permissions, is_active, invited_at")
    .in("role", ["admin", "staff"]).order("role").order("full_name");
  const members = (data ?? []) as Member[];

  // Last sign-in times come from Supabase Auth (server-only).
  const lastSeen = new Map<string, string | null>();
  try {
    const { data: users } = await createAdminClient().auth.admin.listUsers({ perPage: 1000 });
    users?.users.forEach((u) => lastSeen.set(u.id, u.last_sign_in_at ?? null));
  } catch { /* service key missing in dev */ }

  return (
    <div className="max-w-5xl">
      <PageHeader title="Team" description="Invite operators and choose exactly which parts of the store each person can manage."
        actions={<Link href="/admin/activity" className="btn-outline btn-sm">View activity log</Link>} />

      <section className="card mb-8 p-5">
        <h2 className="mb-1 font-display text-lg font-bold">Invite an operator</h2>
        <p className="mb-4 text-sm text-muted">They receive an email to set their password, then sign in at <span className="font-mono">/admin</span>. They only see the sections you allow.</p>
        <ActionForm action={inviteOperator} resetOnSuccess className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Full name</label><input name="full_name" required className="input" /></div>
            <div><label className="label">Email</label><input name="email" type="email" required className="input" /></div>
          </div>
          <PermissionPicker canMakeAdmin={isAdmin} canGrantTeam={isAdmin} />
          <SubmitButton variant="accent">Send invite</SubmitButton>
        </ActionForm>
      </section>

      <h2 className="mb-3 font-display text-lg font-bold">Team members ({members.length})</h2>
      <div className="space-y-3">
        {members.map((m) => {
          const self = m.id === user.id;
          const locked = self || (m.role === "admin" && !isAdmin);
          const seen = lastSeen.get(m.id);
          return (
            <div key={m.id} className={`card p-5 ${m.is_active ? "" : "opacity-60"}`}>
              <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold">{m.full_name || m.email} {self && <span className="text-xs text-muted">(you)</span>}</p>
                  <p className="text-xs text-muted">{m.email} · {seen ? `last signed in ${formatDate(seen, true)}` : m.invited_at ? `invited ${formatDate(m.invited_at)} — not signed in yet` : "never signed in"}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`badge ${m.role === "admin" ? "bg-flame text-white" : "bg-paper"}`}>{m.role === "admin" ? "Admin" : "Operator"}</span>
                  {!m.is_active && <span className="badge bg-red-100 text-red-700">Suspended</span>}
                </div>
              </div>

              {locked ? (
                <p className="text-sm text-muted">{m.role === "admin" ? "Full access to everything." : m.permissions.map((p) => PERMISSION_INFO[p]?.label).join(" · ")}</p>
              ) : (
                <>
                  <ActionForm action={updateOperator} className="space-y-3">
                    <input type="hidden" name="id" value={m.id} />
                    <PermissionPicker compact initial={m.permissions} initialRole={m.role} canMakeAdmin={isAdmin} canGrantTeam={isAdmin} />
                    <SubmitButton variant="outline">Save access</SubmitButton>
                  </ActionForm>
                  <div className="mt-3 flex flex-wrap gap-4 border-t border-line pt-3 text-xs">
                    <form action={setOperatorActive}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="active" value={String(!m.is_active)} />
                      <button className={m.is_active ? "text-amber-700 underline" : "text-olive underline"}>{m.is_active ? "Suspend (blocks sign-in)" : "Reactivate"}</button></form>
                    <form action={sendSignInLink}><input type="hidden" name="email" value={m.email} /><button className="underline">Email a sign-in link</button></form>
                    <form action={removeOperator}><input type="hidden" name="id" value={m.id} /><button className="text-red-600 underline">Remove access</button></form>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
