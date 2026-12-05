import { formatGHS } from "@/lib/money";

/** Customer-friendly text for DISCOUNT_* errors from the database. */
export function discountMessage(raw: string): string {
  const [code, arg] = raw.replace(/^.*?(DISCOUNT_[A-Z_]+(?::\d+)?).*$/s, "$1").split(":");
  switch (code) {
    case "DISCOUNT_NOT_FOUND": return "That code isn't valid. Check the spelling and try again.";
    case "DISCOUNT_NOT_STARTED": return "That code isn't active yet.";
    case "DISCOUNT_EXPIRED": return "That code has expired.";
    case "DISCOUNT_USED_UP": return "That code has already been used.";
    case "DISCOUNT_MIN_SUBTOTAL": return `Spend at least ${formatGHS(Number(arg) || 0)} to use this code.`;
    case "DISCOUNT_ALREADY_USED": return "You've already used this code.";
    case "DISCOUNT_FIRST_ORDER": return "This code is for first orders only.";
    case "DISCOUNT_OWN_CODE": return "That's your own share code: send it to friends instead. You'll get a reward when they order.";
    case "DISCOUNT_NOT_YOURS": return "This reward code belongs to another customer.";
    case "DISCOUNT_NO_DELIVERY_FEE": return "Your delivery is already free, so this code isn't needed.";
    default: return "We couldn't apply that code.";
  }
}

export const PROMO_STORAGE_KEY = "kotare_promo";
