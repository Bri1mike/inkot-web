// Shared types for the website designer (theme + section-based pages).

export interface NavLink { label: string; href: string; badge?: string; children?: MenuLink[] }
export interface MenuLink { label: string; href: string; badge?: string }
/** A column in a department dropdown: a heading (optionally a link) and its links. */
export interface MenuColumn { title: string; href?: string; links: MenuLink[] }
/** Optional card on the right of a department dropdown. */
export interface MenuPromo { enabled: boolean; title: string; text: string; href: string; imageUrl: string | null }
export interface MegaMenu { columns: MenuColumn[]; promo: MenuPromo }
export interface FooterColumn { title: string; links: NavLink[] }

export interface Theme {
  brand: { name: string; logoUrl: string | null; logoDarkUrl: string | null; logoHeight: number; faviconUrl: string | null };
  colors: { primary: string; accent: string; highlight: string; soft: string; background: string; text: string };
  typography: {
    headingFont: FontKey; bodyFont: FontKey; baseSize: number; headingWeight: number;
    headingUppercase: boolean; headingScale: number; letterSpacing: "tight" | "normal" | "wide";
  };
  buttons: { shape: "pill" | "rounded" | "square"; style: "solid" | "outline" };
  corners: "square" | "rounded" | "soft";
  announcement: { enabled: boolean; text: string; href: string };
  nav: NavLink[];
  /** Dropdowns under the Women / Men tabs in the header. */
  menus: { women: MegaMenu; men: MegaMenu; hideEmpty: boolean };
  footer: { tagline: string; columns: FooterColumn[]; bottomText: string; showSignup: boolean; signupTitle: string; signupText: string };
  contact: { email: string; phone: string; whatsapp: string; hours: string; location: string };
  social: { instagram: string; tiktok: string; facebook: string; x: string; youtube: string; whatsapp: string };
  text: Record<TextKey, string>;
  seo: { title: string; description: string };
}

export type TextKey =
  | "addToBag" | "deliveryLine" | "paymentLine" | "videoNote" | "emptyBag" | "checkoutButton"
  | "completeTheLook" | "shopAllTitle" | "soldOut" | "lowStock" | "inStock";

export const FONTS = {
  archivo: { label: "Archivo", family: '"Archivo Variable"', category: "Bold sans" },
  inter: { label: "Inter", family: '"Inter Variable"', category: "Clean sans" },
  montserrat: { label: "Montserrat", family: '"Montserrat Variable"', category: "Geometric sans" },
  poppins: { label: "Poppins", family: '"Poppins"', category: "Geometric sans" },
  "dm-sans": { label: "DM Sans", family: '"DM Sans Variable"', category: "Clean sans" },
  "space-grotesk": { label: "Space Grotesk", family: '"Space Grotesk Variable"', category: "Techy sans" },
  outfit: { label: "Outfit", family: '"Outfit Variable"', category: "Rounded sans" },
  manrope: { label: "Manrope", family: '"Manrope Variable"', category: "Modern sans" },
  "plus-jakarta-sans": { label: "Plus Jakarta Sans", family: '"Plus Jakarta Sans Variable"', category: "Modern sans" },
  sora: { label: "Sora", family: '"Sora Variable"', category: "Wide sans" },
  "bebas-neue": { label: "Bebas Neue", family: '"Bebas Neue"', category: "Display (headings only)" },
  "playfair-display": { label: "Playfair Display", family: '"Playfair Display Variable"', category: "Elegant serif" },
  fraunces: { label: "Fraunces", family: '"Fraunces Variable"', category: "Soft serif" },
} as const;
export type FontKey = keyof typeof FONTS;

// ----------------------------------------------------------------- sections
export type SectionType =
  | "hero" | "features" | "product_grid" | "collections" | "image_text" | "banner"
  | "rich_text" | "video" | "testimonials" | "faq" | "spacer"
  | "product_carousel" | "collection_tabs" | "featured_product" | "gallery" | "columns"
  | "countdown" | "newsletter" | "logos" | "order_tracking" | "departments"
  | "contact" | "delivery_rates";

export interface Section {
  id: string;
  type: SectionType;
  enabled: boolean;
  settings: Record<string, unknown>;
}

export interface SitePage {
  id: string;
  slug: string;
  title: string;
  kind: "home" | "page" | "landing" | "department";
  status: "draft" | "published";
  sections: Section[];
  seo_title: string | null;
  seo_description: string | null;
  hide_header: boolean;
  hide_footer: boolean;
  updated_at: string;
  published_at: string | null;
}
