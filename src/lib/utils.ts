export function cn(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function slugify(input: string) {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function formatDate(value: string | Date | null | undefined, withTime = false) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}),
    timeZone: "Africa/Accra",
  });
}

export const variantLabel = (color?: string | null, size?: string | null) =>
  [color, size].filter(Boolean).join(" / ");

/** Ghana phone: accepts 024xxxxxxx, +23324xxxxxxx, 23324xxxxxxx */
export function normaliseGhanaPhone(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (/^0\d{9}$/.test(digits)) return digits;
  if (/^233\d{9}$/.test(digits)) return "0" + digits.slice(3);
  return null;
}

export const GHANA_REGIONS = [
  "Greater Accra", "Ashanti", "Western", "Central", "Eastern", "Volta", "Northern",
  "Upper East", "Upper West", "Bono", "Bono East", "Ahafo", "Western North",
  "Oti", "Savannah", "North East",
] as const;
