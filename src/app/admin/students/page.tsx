import type { Metadata } from "next";
import Link from "next/link";
import { requireStaff } from "@/lib/admin";
import { cn, formatDate } from "@/lib/utils";
import { AddDomainForm, RemoveDomain, StudentSettingsForm } from "./forms";

export const metadata: Metadata = { title: "Students" };
export const dynamic = "force-dynamic";

type Member = { email: string; full_name: string | null; institution: string | null; verified_at: string; code: { code: string; uses: number; max_uses: number | null; ends_at: string | null } | null };

export default async function StudentsAdminPage() {
  const { sb } = await requireStaff({ perm: "settings" });
  const [{ data: s }, { data: domains }, { data: members, count }, used] = await Promise.all([
    sb.from("store_settings").select("student_enabled, student_percent, student_min_subtotal_pesewas, student_max_uses, student_valid_months").limit(1).maybeSingle(),
    sb.from("student_email_domains").select("*").order("status").order("institution"),
    sb.from("student_members").select("email, full_name, institution, verified_at, code:discount_codes(code, uses, max_uses, ends_at)", { count: "exact" }).order("verified_at", { ascending: false }).limit(100),
    sb.from("discount_codes").select("uses").eq("source", "student").gt("uses", 0),
  ]);
  const rows = (members ?? []) as unknown as Member[];
  const orders = (used.data ?? []).reduce((a, r) => a + r.uses, 0);
  const schools = new Set(rows.map((r) => r.institution).filter(Boolean)).size;
  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl font-bold">Students</h1>
        <p className="text-sm text-muted">Students verify their university email on <Link className="underline" href="/students" target="_blank">/students</Link> with a 6-digit code, then get a personal discount code.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        {[["Verified students", String(count ?? 0)], ["Orders with a student code", String(orders)], ["Schools (recent)", String(schools)]].map(([l, v]) => (
          <div key={l} className="rounded-xl border border-line bg-white p-4"><p className="text-xs uppercase tracking-wide text-muted">{l}</p><p className="mt-1 text-xl font-bold">{v}</p></div>
        ))}
      </div>

      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="mb-4 font-display text-lg font-bold">Student discount</h2>
        <StudentSettingsForm initial={{ enabled: s?.student_enabled ?? true, percent: s?.student_percent ?? 15, min: (s?.student_min_subtotal_pesewas ?? 0) / 100,
          maxUses: s?.student_max_uses ?? 3, months: s?.student_valid_months ?? 12 }} />
      </section>

      <section className="rounded-xl border border-line bg-white p-5">
        <h2 className="font-display text-lg font-bold">Which emails count as student email</h2>
        <p className="mb-4 mt-1 text-sm text-muted">
          Ghanaian universities give students their own email ending, like <span className="font-mono">@st.ug.edu.gh</span>. Allowed endings below are accepted;
          blocked ones (usually staff emails) are refused. Any other address ending in <span className="font-mono">.edu.gh</span> is accepted too.
          Personal emails (Gmail, Yahoo, Outlook…) are always refused. To accept a school abroad, add its student ending here.
        </p>
        <AddDomainForm />
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[520px] text-sm">
            <thead className="border-b border-line text-left text-xs uppercase tracking-wide text-muted"><tr><th className="py-2 pr-4">Email ending</th><th className="py-2 pr-4">School</th><th className="py-2 pr-4">Rule</th><th /></tr></thead>
            <tbody className="divide-y divide-line">
              {(domains ?? []).map((d) => (
                <tr key={d.domain}>
                  <td className="py-2 pr-4 font-mono">@{d.domain}</td><td className="py-2 pr-4">{d.institution}</td>
                  <td className="py-2 pr-4"><span className={cn("badge", d.status === "allowed" ? "bg-flame/10 text-flame" : "bg-paper text-muted")}>{d.status === "allowed" ? "Allowed" : "Blocked"}</span></td>
                  <td className="py-2 text-right"><RemoveDomain domain={d.domain} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-display text-lg font-bold">Recently verified</h2>
        <div className="overflow-x-auto rounded-xl border border-line bg-white">
          <table className="w-full min-w-[640px] text-sm">
            <thead className="border-b border-line bg-paper/60 text-left text-xs uppercase tracking-wide text-muted">
              <tr><th className="px-4 py-3">Student</th><th className="px-4 py-3">School</th><th className="px-4 py-3">Code</th><th className="px-4 py-3">Used</th><th className="px-4 py-3">Verified</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.length === 0 && <tr><td colSpan={5} className="px-4 py-10 text-center text-muted">No students yet. Share <span className="font-mono">/students</span> on campus pages and with your ambassadors.</td></tr>}
              {rows.map((m) => (
                <tr key={m.email}>
                  <td className="px-4 py-3"><p className="font-semibold">{m.full_name || "—"}</p><p className="text-xs text-muted">{m.email}</p></td>
                  <td className="px-4 py-3">{m.institution ?? "—"}</td>
                  <td className="px-4 py-3 font-mono">{m.code?.code ?? "—"}</td>
                  <td className="px-4 py-3">{m.code ? `${m.code.uses}${m.code.max_uses ? ` / ${m.code.max_uses}` : ""}` : "—"}</td>
                  <td className="px-4 py-3 text-xs text-muted">{formatDate(m.verified_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
