import "server-only";
import { env } from "@/lib/env";
import { formatGHS } from "@/lib/money";
import { button, codeBox, esc, h1, infoBox, p, shell } from "./layout";

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : null);

export function verificationEmail(code: string) {
  const subject = `${code} is your KOTARE student code`;
  const body = h1("Confirm your student email")
    + p("Enter this code on the KOTARE student page to unlock your student discount. It works for 15 minutes.")
    + codeBox(code, "Your verification code")
    + p(`<span style="font-size:14px">Didn't ask for this? You can ignore this email. Nobody can use your student discount without this code.</span>`);
  return { subject, html: shell({ title: subject, preheader: `Your code is ${code}. It expires in 15 minutes.`, body }) };
}

export function studentCodeEmail(c: { code: string; percent: number; maxUses: number | null; minSubtotal: number; endsAt: string | null }, name: string) {
  const first = name.trim().split(/\s+/)[0];
  const subject = `Your ${c.percent}% student discount`;
  const terms = [
    c.maxUses ? `Use it on up to ${c.maxUses} orders` : "",
    c.minSubtotal ? `On orders over ${formatGHS(c.minSubtotal)}` : "",
    date(c.endsAt) ? `Valid until ${date(c.endsAt)}` : "",
    "One code per order, can't be combined with other codes",
  ].filter(Boolean);
  const body = h1(`You're verified${first ? `, ${esc(first)}` : ""}!`)
    + p("Welcome to KOTARE Students. Here's your personal discount code. Keep this email so you always have it.")
    + codeBox(c.code, `${c.percent}% off`, "Type it at checkout, or tap the button below")
    + button("Shop with my discount", `${env.siteUrl}/shop?promo=${encodeURIComponent(c.code)}`)
    + infoBox("Good to know", terms)
    + p(`<span style="font-size:14px">This code is just for you, so please don't share it publicly. Tell your friends to verify their own student email at <a href="${env.siteUrl}/students" style="color:#0A5C8A">${esc(env.siteUrl.replace(/^https?:\/\//, ""))}/students</a>.</span>`);
  return { subject, html: shell({ title: subject, preheader: `Your personal student code: ${c.code}`, body }) };
}
