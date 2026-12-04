import { Search } from "lucide-react";
import { trackOrder } from "./actions";

const ERRORS: Record<string, string> = {
  number: "Order numbers look like KOT-100123. You'll find yours on your receipt, confirmation message or parcel sticker.",
  notfound: "We couldn't find that order number. Check it and try again.",
  contact: "That phone number or email doesn't match this order. Use the one given when ordering.",
};

/** Order lookup form, used on /track, on locked tracking pages and in the page builder's tracking section. */
export function TrackForm({ number = "", error, back = "/track", compact = false, requireContact = false, dark = false }: {
  number?: string; error?: string; back?: string; compact?: boolean; requireContact?: boolean; dark?: boolean;
}) {
  const lbl = dark ? "mb-1 block text-sm font-medium text-white/80" : "label";
  return (
    <form action={trackOrder} className="space-y-4">
      <input type="hidden" name="back" value={back} />
      {!number || !requireContact ? (
        <div><label className={lbl} htmlFor="trk-number">Order number</label>
          <input id="trk-number" name="number" required defaultValue={number} placeholder="KOT-100123" autoCapitalize="characters" className="input uppercase text-ink" /></div>
      ) : <input type="hidden" name="number" value={number} />}
      <div>
        <label className={lbl} htmlFor="trk-contact">Phone number or email {requireContact ? "" : <span className={dark ? "font-normal text-white/50" : "font-normal text-muted"}>(to see full details)</span>}</label>
        <input id="trk-contact" name="contact" required={requireContact} placeholder="024 123 4567" className="input text-ink" />
      </div>
      {error && ERRORS[error] && <p className={`rounded-lg p-3 text-sm ${dark ? "bg-white/10 text-white" : "bg-danger/10 text-danger"}`}>{ERRORS[error]}</p>}
      <button className={compact ? "btn-accent w-full" : "btn-primary w-full"}><Search className="size-4" />{requireContact ? "Show my order details" : "Track order"}</button>
    </form>
  );
}
