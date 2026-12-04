export type MediaKind = "image" | "video";

export interface EditorMedia {
  key: string;
  id?: string;
  url: string;
  kind: MediaKind;
  poster_url: string | null;
  color: string | null;
  alt: string | null;
}

export interface ColorOption { name: string; hex: string }

export interface VariantEdit {
  id?: string;
  sku: string;
  price: string;        // GH₵ text; "" = use product price
  barcode: string;
  initialStock: string; // only for new variants
}

export interface RelatedItem { id: string; name: string; image: string | null }

export interface EditorState {
  id: string;
  isNew: boolean;
  name: string;
  description: string;
  status: "draft" | "active" | "archived";
  category_id: string;
  collection_id: string;
  tags: string[];
  stock_class: "ready_to_wear" | "blank";
  is_featured: boolean;
  gender: "women" | "men" | "unisex";
  price: string;
  compare_at: string;
  fabric: string;
  fit_notes: string;
  stretch: string;
  thickness: string;
  transparency: string;
  care: string;
  model_info: string;
  slug: string;
  media: EditorMedia[];
  colors: ColorOption[];
  sizes: string[];
  skuPrefix: string;
  variants: Record<string, VariantEdit>; // key = `${color}|${size}`
  chartType: "tops" | "bottoms";
  sizeChart: Record<string, Record<string, string>>;
  related: RelatedItem[];
}

export interface SavePayload extends Omit<EditorState, "variants"> {
  variantRows: {
    id?: string; color: string | null; color_hex: string | null; size: string | null;
    sku: string; price: string; barcode: string; initialStock: string; sort_order: number;
  }[];
}

export const MEASURE_SETS: Record<"tops" | "bottoms", { key: string; label: string }[]> = {
  tops: [
    { key: "chest_cm", label: "Chest" }, { key: "length_cm", label: "Length" },
    { key: "shoulder_cm", label: "Shoulder" }, { key: "sleeve_cm", label: "Sleeve" },
  ],
  bottoms: [
    { key: "waist_cm", label: "Waist" }, { key: "hip_cm", label: "Hip" },
    { key: "inseam_cm", label: "Inseam" }, { key: "length_cm", label: "Length" },
  ],
};

export const variantKey = (color: string | null, size: string | null) => `${color ?? ""}|${size ?? ""}`;

export function colorCode(name: string) {
  const letters = name.replace(/[^a-zA-Z]/g, "").toUpperCase();
  if (!letters) return "";
  const consonants = letters[0] + letters.slice(1).replace(/[AEIOU]/g, "");
  return (consonants.length >= 3 ? consonants : letters).slice(0, 3);
}

export function autoSku(prefix: string, color: string | null, size: string | null) {
  return [prefix.trim().toUpperCase(), color ? colorCode(color) : "", size ? size.toUpperCase().replace(/\s+/g, "") : ""]
    .filter(Boolean).join("-");
}
