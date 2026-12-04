import { requireStaff } from "@/lib/admin";
import { PERMISSION_INFO } from "@/lib/permissions";
import { WelcomeForm } from "./welcome-form";

export const metadata = { title: "Welcome" };

export default async function WelcomePage() {
  const { profile, isAdmin, perms } = await requireStaff();
  return (
    <div className="mx-auto max-w-lg py-10">
      <h1 className="font-display text-3xl font-extrabold">Welcome to KOTARE{profile.full_name ? `, ${profile.full_name.split(" ")[0]}` : ""}</h1>
      <p className="mt-2 text-muted">Set a password so you can sign in quickly next time.</p>
      <div className="card mt-6 p-5">
        <p className="label">Your access</p>
        <ul className="space-y-1 text-sm">
          {isAdmin ? <li>Full admin — everything</li> : perms.map((p) => <li key={p}>✓ <b>{PERMISSION_INFO[p].label}</b> — <span className="text-muted">{PERMISSION_INFO[p].description}</span></li>)}
        </ul>
      </div>
      <WelcomeForm defaultName={profile.full_name ?? ""} />
    </div>
  );
}
