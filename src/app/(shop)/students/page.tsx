import type { Metadata } from "next";
import { GraduationCap, MailCheck, ShoppingBag } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";
import { formatGHS } from "@/lib/money";
import { StudentForm } from "./student-form";

export const metadata: Metadata = {
  title: "Student discount",
  description: "Students in Ghana get a personal KOTARE discount. Verify your university email in a minute.",
};
export const dynamic = "force-dynamic";

export default async function StudentsPage() {
  let percent = 15, maxUses = 3, months = 12, min = 0, enabled = true;
  let schools: string[] = [];
  if (isSupabaseConfigured()) {
    const sb = createAdminClient();
    const [{ data: s }, { data: d }] = await Promise.all([
      sb.from("store_settings").select("student_enabled, student_percent, student_max_uses, student_valid_months, student_min_subtotal_pesewas").limit(1).maybeSingle(),
      sb.from("student_email_domains").select("institution").eq("status", "allowed").order("institution"),
    ]);
    if (s) { enabled = s.student_enabled; percent = s.student_percent; maxUses = s.student_max_uses; months = s.student_valid_months; min = s.student_min_subtotal_pesewas; }
    schools = [...new Set((d ?? []).map((r) => r.institution))];
  }
  const steps = [
    { icon: GraduationCap, title: "Enter your student email", text: "The address your university gave you, like name@st.ug.edu.gh." },
    { icon: MailCheck, title: "Confirm the 6-digit code", text: "We email you a code to prove the address is yours." },
    { icon: ShoppingBag, title: `Shop with ${percent}% off`, text: `Your personal code works on up to ${maxUses} orders over ${months} months.` },
  ];
  return (
    <div>
      <section className="bg-ink text-white">
        <div className="container-x grid gap-10 py-16 lg:grid-cols-2 lg:items-center lg:py-24">
          <div>
            <p className="eyebrow">KOTARE Students</p>
            <h1 className="h-display mt-4 text-4xl sm:text-5xl">Student life,<br /><span className="text-flame">{percent}% better dressed.</span></h1>
            <p className="mt-5 max-w-lg text-white/70">
              Studying at a university or college in Ghana? Verify your student email and get a personal code for {percent}% off
              {min ? ` orders over ${formatGHS(min)}` : " your orders"}. It takes about a minute.
            </p>
          </div>
          <div className="rounded-2xl bg-white p-6 text-ink shadow-xl sm:p-8">
            {enabled ? <StudentForm percent={percent} /> : (
              <p className="text-center text-muted">The student discount is paused right now. Please check back soon.</p>
            )}
          </div>
        </div>
      </section>

      <section className="container-x grid gap-6 py-14 sm:grid-cols-3">
        {steps.map(({ icon: Icon, title, text }, i) => (
          <div key={title} className="card p-6">
            <span className="text-xs font-bold text-flame">0{i + 1}</span>
            <Icon className="mt-4 size-6" />
            <p className="mt-4 font-semibold">{title}</p>
            <p className="mt-1 text-sm text-muted">{text}</p>
          </div>
        ))}
      </section>

      <section className="container-x max-w-3xl pb-16">
        <h2 className="font-display text-2xl font-bold">Questions</h2>
        <div className="mt-4 divide-y divide-line rounded-xl border border-line bg-white">
          {[
            ["Which emails work?", `Official student emails from Ghanaian universities and colleges, usually ending in .edu.gh${schools.length ? `, including ${schools.slice(0, 6).join(", ")}` : ""}. Personal emails such as Gmail, Yahoo or Outlook can't be used, and staff emails aren't eligible.`],
            ["My university isn't recognised. What can I do?", "Send us a message from the contact page with the name of your school and the ending of your student email (the part after @). We'll check it and add it."],
            ["Do I have to order with my student email?", "No. Once you have your code, you can check out with any email or phone number. Just type your code at checkout."],
            ["Can I use it with other offers?", "One code works per order, so you can't combine it with the welcome code or a referral code. Use whichever saves you more."],
            ["I didn't get the email.", "Check your spam or junk folder. University inboxes can take a few minutes. You can ask for a new code up to 3 times an hour."],
          ].map(([q, a]) => (
            <details key={q} className="group p-5">
              <summary className="cursor-pointer list-none font-semibold marker:hidden">{q}</summary>
              <p className="mt-2 text-sm leading-relaxed text-muted">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
