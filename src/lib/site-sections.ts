// Section catalogue for the page builder: labels, default settings and the
// fields the admin edits. The storefront renderer reads the same settings.
import type { Section, SectionType } from "./site-types";

export type Field =
  | { key: string; label: string; type: "text" | "textarea" | "link"; placeholder?: string; help?: string }
  | { key: string; label: string; type: "select"; options: { value: string; label: string }[]; help?: string }
  | { key: string; label: string; type: "range"; min: number; max: number; step?: number; unit?: string; help?: string }
  | { key: string; label: string; type: "toggle"; help?: string }
  | { key: string; label: string; type: "image" | "video"; recommended: string; help?: string }
  | { key: string; label: string; type: "collection" | "category" | "product" | "datetime" | "color"; help?: string }
  | { key: string; label: string; type: "list"; itemLabel: string; fields: Field[]; max?: number; help?: string };

export type WidgetGroup = "Layout" | "Products" | "Media" | "Content" | "Marketing";

export interface SectionDef {
  type: SectionType;
  label: string;
  description: string;
  group?: WidgetGroup;
  icon?: string;
  defaults: Record<string, unknown>;
  fields: Field[];
  showIf?: Record<string, (settings: Record<string, unknown>) => boolean>;
}

export const MEDIA_GUIDE = {
  heroDesktop: "2400 × 1200 px (2:1), JPG or WebP, under 1 MB",
  heroMobile: "1080 × 1350 px (4:5) portrait, under 600 KB",
  heroVideo: "MP4 (H.264), 1920 × 1080 (16:9), 10–30 seconds, no sound needed, ideally under 15 MB",
  poster: "Same size as the video, 1920 × 1080 JPG — shown while the video loads",
  square: "1600 × 1600 px (1:1)",
  landscape: "1600 × 1000 px (16:10)",
  banner: "2400 × 800 px (3:1)",
  logo: "SVG or transparent PNG, at least 400 px wide",
  favicon: "Square PNG, 512 × 512 px",
};

const BG = { key: "background", label: "Background", type: "select" as const, options: [
  { value: "white", label: "Page background" }, { value: "soft", label: "Soft grey" },
  { value: "primary", label: "Primary colour" }, { value: "accent", label: "Accent colour" } ] };
const ALIGN = { key: "align", label: "Text alignment", type: "select" as const, options: [
  { value: "left", label: "Left" }, { value: "center", label: "Centre" } ] };
const button = (n = "") => [
  { key: `${n || "button"}Label`, label: "Button text", type: "text" as const },
  { key: `${n || "button"}Href`, label: "Button link", type: "link" as const, placeholder: "/shop" },
];

export const SECTION_DEFS: SectionDef[] = [
  {
    type: "hero", group: "Layout", icon: "layout-template", label: "Hero", description: "Big opening banner with image, video or products",
    defaults: {
      eyebrow: "New season", heading: "Your headline *here.*", subheading: "A short line that sells the collection.",
      primaryLabel: "Shop now", primaryHref: "/shop", secondaryLabel: "", secondaryHref: "",
      media: "image", imageUrl: "", mobileImageUrl: "", videoUrl: "", posterUrl: "",
      overlay: 40, height: "large", align: "left", tone: "dark", background: "primary",
    },
    fields: [
      { key: "eyebrow", label: "Small text above heading", type: "text" },
      { key: "heading", label: "Heading", type: "text", help: "Wrap words in *asterisks* to colour them with your accent." },
      { key: "subheading", label: "Subheading", type: "textarea" },
      { key: "primaryLabel", label: "Main button text", type: "text" },
      { key: "primaryHref", label: "Main button link", type: "link", placeholder: "/shop" },
      { key: "secondaryLabel", label: "Second button text", type: "text", help: "Leave empty to hide." },
      { key: "secondaryHref", label: "Second button link", type: "link" },
      { key: "media", label: "Background", type: "select", options: [
        { value: "image", label: "Image" }, { value: "video", label: "Video" },
        { value: "products", label: "Featured products" }, { value: "none", label: "Plain colour" } ] },
      { key: "imageUrl", label: "Desktop image", type: "image", recommended: MEDIA_GUIDE.heroDesktop },
      { key: "mobileImageUrl", label: "Mobile image (optional)", type: "image", recommended: MEDIA_GUIDE.heroMobile, help: "Shown on phones. Falls back to the desktop image." },
      { key: "videoUrl", label: "Video", type: "video", recommended: MEDIA_GUIDE.heroVideo, help: "Plays muted on a loop. Upload an MP4 or paste a link to an .mp4 file." },
      { key: "posterUrl", label: "Video cover image", type: "image", recommended: MEDIA_GUIDE.poster },
      { key: "overlay", label: "Darken image", type: "range", min: 0, max: 85, step: 5, unit: "%", help: "Makes text readable on busy photos." },
      { key: "height", label: "Height", type: "select", options: [
        { value: "small", label: "Small" }, { value: "medium", label: "Medium" },
        { value: "large", label: "Large" }, { value: "full", label: "Full screen" } ] },
      ALIGN,
      { key: "tone", label: "Text colour", type: "select", options: [{ value: "dark", label: "White text" }, { value: "light", label: "Dark text" }] },
      { ...BG, label: "Background colour" },
    ],
    showIf: {
      imageUrl: (s) => s.media === "image", mobileImageUrl: (s) => s.media === "image" || s.media === "video",
      videoUrl: (s) => s.media === "video", posterUrl: (s) => s.media === "video",
      overlay: (s) => s.media === "image" || s.media === "video",
      background: (s) => s.media === "products" || s.media === "none",
    },
  },
  {
    type: "features", group: "Content", icon: "sparkles", label: "Feature icons", description: "Row of short selling points with icons",
    defaults: { background: "white", items: [
      { icon: "truck", title: "Fast delivery", text: "Delivered across Ghana." },
      { icon: "wallet", title: "Pay with MoMo", text: "Mobile Money or card." },
      { icon: "refresh", title: "Easy returns", text: "Swap sizes within 3 days." } ] },
    fields: [
      BG,
      { key: "items", label: "Items", type: "list", itemLabel: "Item", max: 6, fields: [
        { key: "icon", label: "Icon", type: "select", options: [
          "truck", "wallet", "eye", "ruler", "refresh", "shield", "star", "heart", "sparkles", "gift", "clock", "phone", "tag", "leaf"]
          .map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })) },
        { key: "title", label: "Title", type: "text" },
        { key: "text", label: "Text", type: "text" } ] },
    ],
  },
  {
    type: "product_grid", group: "Products", icon: "grid", label: "Product grid", description: "Featured, newest or a collection of products",
    defaults: { eyebrow: "", heading: "Shop the latest", source: "new", collection: "", category: "", limit: 8, columns: 4, showViewAll: true },
    fields: [
      { key: "eyebrow", label: "Small text above heading", type: "text" },
      { key: "heading", label: "Heading", type: "text" },
      { key: "source", label: "Products to show", type: "select", options: [
        { value: "featured", label: "Featured products" }, { value: "new", label: "Newest" },
        { value: "collection", label: "From a collection" }, { value: "category", label: "From a category" } ] },
      { key: "collection", label: "Collection", type: "collection" },
      { key: "category", label: "Category", type: "category" },
      { key: "limit", label: "Number of products", type: "range", min: 2, max: 16, step: 1 },
      { key: "columns", label: "Columns on desktop", type: "range", min: 2, max: 5, step: 1 },
      { key: "showViewAll", label: "Show “View all” link", type: "toggle" },
    ],
    showIf: { collection: (s) => s.source === "collection", category: (s) => s.source === "category" },
  },
  {
    type: "collections", group: "Products", icon: "layers", label: "Collection tiles", description: "Image tiles linking to your collections",
    defaults: { heading: "Shop by collection", limit: 6 },
    fields: [
      { key: "heading", label: "Heading", type: "text" },
      { key: "limit", label: "Number of collections", type: "range", min: 1, max: 12, step: 1 },
    ],
  },
  {
    type: "image_text", group: "Content", icon: "image-text", label: "Image with text", description: "Picture beside a heading, text and button",
    defaults: { eyebrow: "", heading: "Tell your story", text: "Share what makes this collection special.", buttonLabel: "Learn more", buttonHref: "/shop", imageUrl: "", imageSide: "right", background: "soft" },
    fields: [
      { key: "eyebrow", label: "Small text above heading", type: "text" },
      { key: "heading", label: "Heading", type: "text" },
      { key: "text", label: "Text", type: "textarea" },
      ...button(),
      { key: "imageUrl", label: "Image", type: "image", recommended: MEDIA_GUIDE.square },
      { key: "imageSide", label: "Image position", type: "select", options: [{ value: "right", label: "Right" }, { value: "left", label: "Left" }] },
      BG,
    ],
  },
  {
    type: "banner", group: "Marketing", icon: "megaphone", label: "Promo banner", description: "Wide banner for a sale or announcement",
    defaults: { heading: "Up to 30% off", text: "This weekend only.", buttonLabel: "Shop the sale", buttonHref: "/shop", imageUrl: "", overlay: 40, background: "accent", align: "center" },
    fields: [
      { key: "heading", label: "Heading", type: "text", help: "Use *asterisks* for accent colour." },
      { key: "text", label: "Text", type: "textarea" },
      ...button(),
      { key: "imageUrl", label: "Background image (optional)", type: "image", recommended: MEDIA_GUIDE.banner },
      { key: "overlay", label: "Darken image", type: "range", min: 0, max: 85, step: 5, unit: "%" },
      BG, ALIGN,
    ],
    showIf: { overlay: (s) => Boolean(s.imageUrl) },
  },
  {
    type: "rich_text", group: "Content", icon: "type", label: "Text block", description: "Heading and paragraphs — great for About or policy pages",
    defaults: { eyebrow: "", heading: "About us", text: "Write a few paragraphs here.\n\nLeave an empty line between paragraphs.", align: "left", width: "narrow", background: "white" },
    fields: [
      { key: "eyebrow", label: "Small text above heading", type: "text" },
      { key: "heading", label: "Heading", type: "text" },
      { key: "text", label: "Text", type: "textarea", help: "Empty line = new paragraph. **bold**, [link text](/url), “- ” for bullets, “1. ” for numbered steps, “## ” for a sub-heading. {{email}}, {{phone}}, {{whatsapp}} and {{hours}} show your saved contact details." },
      ALIGN,
      { key: "width", label: "Width", type: "select", options: [{ value: "narrow", label: "Narrow (easy reading)" }, { value: "wide", label: "Wide" }] },
      BG,
    ],
  },
  {
    type: "video", group: "Media", icon: "video", label: "Video", description: "Feature video from an upload or YouTube",
    defaults: { heading: "", text: "", videoUrl: "", posterUrl: "", autoplay: false, background: "white" },
    fields: [
      { key: "heading", label: "Heading", type: "text" },
      { key: "text", label: "Text", type: "textarea" },
      { key: "videoUrl", label: "Video", type: "video", recommended: "MP4, 1920 × 1080, ideally under 30 MB — or paste a YouTube link" },
      { key: "posterUrl", label: "Cover image", type: "image", recommended: MEDIA_GUIDE.poster },
      { key: "autoplay", label: "Autoplay muted on loop", type: "toggle", help: "Uploaded videos only." },
      BG,
    ],
  },
  {
    type: "testimonials", group: "Marketing", icon: "quote", label: "Testimonials", description: "Quotes from happy customers",
    defaults: { heading: "What customers say", background: "soft", items: [
      { quote: "The fit is perfect and delivery to Kumasi took two days.", name: "Ama", detail: "Kumasi" },
      { quote: "Seeing the video before buying made all the difference.", name: "Kofi", detail: "Accra" },
      { quote: "Great quality for the price. Ordering again.", name: "Esi", detail: "Takoradi" } ] },
    fields: [
      { key: "heading", label: "Heading", type: "text" }, BG,
      { key: "items", label: "Quotes", type: "list", itemLabel: "Quote", max: 9, fields: [
        { key: "quote", label: "Quote", type: "textarea" },
        { key: "name", label: "Name", type: "text" },
        { key: "detail", label: "Detail (city, product…)", type: "text" } ] },
    ],
  },
  {
    type: "faq", group: "Content", icon: "help", label: "FAQ", description: "Questions and answers that open on tap",
    defaults: { heading: "Frequently asked questions", background: "white", items: [
      { question: "How long does delivery take?", answer: "Accra 1–2 days, other regions 2–5 days." },
      { question: "Can I pay on delivery?", answer: "Yes, cash on delivery is available for eligible orders." } ] },
    fields: [
      { key: "heading", label: "Heading", type: "text" }, BG,
      { key: "items", label: "Questions", type: "list", itemLabel: "Question", max: 20, fields: [
        { key: "question", label: "Question", type: "text" },
        { key: "answer", label: "Answer", type: "textarea" } ] },
    ],
  },
  {
    type: "spacer", group: "Layout", icon: "spacer", label: "Spacer", description: "Empty space or a dividing line",
    defaults: { size: "medium", divider: false },
    fields: [
      { key: "size", label: "Size", type: "select", options: [{ value: "small", label: "Small" }, { value: "medium", label: "Medium" }, { value: "large", label: "Large" }] },
      { key: "divider", label: "Show a line", type: "toggle" },
    ],
  },
{
    type: "product_carousel", group: "Products", icon: "carousel", label: "Product carousel", description: "Swipeable row of products",
    defaults: { eyebrow: "", heading: "New arrivals", source: "new", collection: "", category: "", limit: 10, showViewAll: true },
    fields: [
      { key: "eyebrow", label: "Small text above heading", type: "text" },
      { key: "heading", label: "Heading", type: "text" },
      { key: "source", label: "Products to show", type: "select", options: [
        { value: "featured", label: "Featured" }, { value: "new", label: "Newest" },
        { value: "collection", label: "A collection" }, { value: "category", label: "A category" } ] },
      { key: "collection", label: "Collection", type: "collection" },
      { key: "category", label: "Category", type: "category" },
      { key: "limit", label: "Number of products", type: "range", min: 3, max: 20, step: 1 },
      { key: "showViewAll", label: "Show “View all” link", type: "toggle" },
    ],
    showIf: { collection: (s) => s.source === "collection", category: (s) => s.source === "category" },
  },
  {
    type: "collection_tabs", group: "Products", icon: "tabs", label: "Collection showcase", description: "Tabs that switch between collections",
    defaults: { heading: "Shop by collection", collections: [], limit: 8 },
    fields: [
      { key: "heading", label: "Heading", type: "text" },
      { key: "collections", label: "Collections (tabs)", type: "list", itemLabel: "Tab", max: 6, help: "Leave empty to show your first 4 collections.", fields: [
        { key: "collection", label: "Collection", type: "collection" },
        { key: "label", label: "Tab name (optional)", type: "text" } ] },
      { key: "limit", label: "Products per tab", type: "range", min: 4, max: 12, step: 1 },
    ],
  },
  {
    type: "featured_product", group: "Products", icon: "star", label: "Featured product", description: "One product, big and bold",
    defaults: { product: "", eyebrow: "Spotlight", heading: "", text: "", buttonLabel: "Shop now", imageSide: "left", background: "soft" },
    fields: [
      { key: "product", label: "Product", type: "product" },
      { key: "eyebrow", label: "Small text above name", type: "text" },
      { key: "heading", label: "Heading (optional)", type: "text", help: "Leave empty to use the product name." },
      { key: "text", label: "Text (optional)", type: "textarea", help: "Leave empty to use the product description." },
      { key: "buttonLabel", label: "Button text", type: "text" },
      { key: "imageSide", label: "Image position", type: "select", options: [{ value: "left", label: "Left" }, { value: "right", label: "Right" }] },
      BG,
    ],
  },
  {
    type: "gallery", group: "Media", icon: "gallery", label: "Image gallery", description: "Lookbook grid of photos",
    defaults: { heading: "The lookbook", columns: 3, ratio: "portrait", items: [
      { imageUrl: "/demo/tee-black-front.jpg", caption: "", href: "" },
      { imageUrl: "/demo/oversized-black-back.jpg", caption: "", href: "" },
      { imageUrl: "/demo/polo-navy-front.jpg", caption: "", href: "" } ] },
    fields: [
      { key: "heading", label: "Heading", type: "text" },
      { key: "columns", label: "Columns on desktop", type: "range", min: 2, max: 5, step: 1 },
      { key: "ratio", label: "Image shape", type: "select", options: [{ value: "portrait", label: "Portrait" }, { value: "square", label: "Square" }, { value: "landscape", label: "Landscape" }] },
      { key: "items", label: "Images", type: "list", itemLabel: "Image", max: 24, fields: [
        { key: "imageUrl", label: "Image", type: "image", recommended: "1200 × 1500 px (4:5) portrait, or match the shape above" },
        { key: "caption", label: "Caption (optional)", type: "text" },
        { key: "href", label: "Link (optional)", type: "link", placeholder: "/product/…" } ] },
    ],
  },
  {
    type: "columns", group: "Layout", icon: "columns", label: "Columns", description: "2–4 columns with image or icon, text and link",
    defaults: { heading: "", background: "white", align: "center", items: [
      { icon: "truck", imageUrl: "", title: "Nationwide delivery", text: "Accra to Tamale, tracked to your door.", linkLabel: "", href: "" },
      { icon: "wallet", imageUrl: "", title: "Pay your way", text: "MoMo, card or cash on delivery.", linkLabel: "", href: "" },
      { icon: "refresh", imageUrl: "", title: "Easy exchanges", text: "Swap sizes within 3 days.", linkLabel: "", href: "" } ] },
    fields: [
      { key: "heading", label: "Heading (optional)", type: "text" }, BG, ALIGN,
      { key: "items", label: "Columns", type: "list", itemLabel: "Column", max: 4, fields: [
        { key: "imageUrl", label: "Image (optional — replaces the icon)", type: "image", recommended: MEDIA_GUIDE.landscape },
        { key: "icon", label: "Icon", type: "select", options: ["truck", "wallet", "eye", "ruler", "refresh", "shield", "star", "heart", "sparkles", "gift", "clock", "phone", "tag", "leaf"].map((v) => ({ value: v, label: v[0].toUpperCase() + v.slice(1) })) },
        { key: "title", label: "Title", type: "text" },
        { key: "text", label: "Text", type: "textarea" },
        { key: "linkLabel", label: "Link text (optional)", type: "text" },
        { key: "href", label: "Link", type: "link" } ] },
    ],
  },
  {
    type: "countdown", group: "Marketing", icon: "timer", label: "Countdown", description: "Timer for a sale or a drop",
    defaults: { heading: "The drop lands in", text: "Set a reminder — sizes go fast.", endsAt: "", buttonLabel: "Shop the drop", buttonHref: "/shop", endedText: "It's live! Shop now.", background: "primary" },
    fields: [
      { key: "heading", label: "Heading", type: "text" },
      { key: "text", label: "Text", type: "textarea" },
      { key: "endsAt", label: "Ends at", type: "datetime", help: "Ghana time (GMT)." },
      { key: "endedText", label: "Message after it ends", type: "text" },
      ...button(), BG,
    ],
  },
  {
    type: "newsletter", group: "Marketing", icon: "mail", label: "Newsletter signup", description: "Collect emails or WhatsApp numbers",
    defaults: { heading: "Get 10% off your *first order*", text: "Join the KOTARE list for your welcome code, early access to new drops and members-only offers. Unsubscribe anytime.", buttonLabel: "Get my code", collect: "email", successText: "Welcome to KOTARE!", background: "soft" },
    fields: [
      { key: "heading", label: "Heading", type: "text" },
      { key: "text", label: "Text", type: "textarea" },
      { key: "collect", label: "Ask for", type: "select", options: [{ value: "email", label: "Email" }, { value: "phone", label: "WhatsApp number" }, { value: "both", label: "Either" }] },
      { key: "buttonLabel", label: "Button text", type: "text" },
      { key: "successText", label: "Thank-you message", type: "text" },
      BG,
    ],
  },
  {
    type: "logos", group: "Media", icon: "logos", label: "Logo strip", description: "Partners, press or payment logos",
    defaults: { heading: "As seen on", grayscale: true, items: [] },
    fields: [
      { key: "heading", label: "Heading (optional)", type: "text" },
      { key: "grayscale", label: "Show logos in grey", type: "toggle" },
      { key: "items", label: "Logos", type: "list", itemLabel: "Logo", max: 12, fields: [
        { key: "imageUrl", label: "Logo", type: "image", recommended: MEDIA_GUIDE.logo },
        { key: "name", label: "Name", type: "text" },
        { key: "href", label: "Link (optional)", type: "link" } ] },
    ],
  },
  {
    type: "order_tracking", group: "Content", icon: "truck", label: "Order tracking", description: "Let customers look up their order",
    defaults: { heading: "Track your order", text: "Enter your order number and the phone or email you used.", background: "primary" },
    fields: [{ key: "heading", label: "Heading", type: "text" }, { key: "text", label: "Text", type: "textarea" }, BG],
  },
  {
    type: "contact", group: "Content", icon: "mail", label: "Contact", description: "WhatsApp, phone, email and hours, with a message form",
    defaults: { eyebrow: "Contact", heading: "We'd love to *hear from you.*", text: "Questions about an order, sizing or a return? Send us a message and a real person will reply.",
      whatsapp: "{{whatsapp}}", phone: "{{phone}}", email: "{{email}}", hours: "{{hours}}", hoursNote: "We reply to messages within these hours.",
      note: "", showForm: true, formHeading: "Send us a message", formText: "", buttonLabel: "Send message", successText: "Thanks! We'll get back to you soon." },
    fields: [
      { key: "eyebrow", label: "Small text above heading", type: "text" },
      { key: "heading", label: "Heading", type: "text" },
      { key: "text", label: "Intro", type: "textarea" },
      { key: "whatsapp", label: "WhatsApp number", type: "text", help: "{{whatsapp}} uses the number saved in Theme → Contact details." },
      { key: "phone", label: "Phone number", type: "text", help: "{{phone}} uses the saved number. Clear it to hide." },
      { key: "email", label: "Email", type: "text", help: "{{email}} uses the saved email." },
      { key: "hours", label: "Opening hours", type: "text" },
      { key: "hoursNote", label: "Text under opening hours", type: "text" },
      { key: "note", label: "Extra note under the cards", type: "textarea" },
      { key: "showForm", label: "Show message form", type: "toggle" },
      { key: "formHeading", label: "Form heading", type: "text" },
      { key: "formText", label: "Form text", type: "text" },
      { key: "buttonLabel", label: "Button text", type: "text" },
      { key: "successText", label: "Message after sending", type: "text" },
    ],
  },
  {
    type: "delivery_rates", group: "Content", icon: "truck", label: "Delivery prices", description: "Table of your delivery areas, fees and times — always up to date",
    defaults: { heading: "Delivery prices", text: "" },
    fields: [{ key: "heading", label: "Heading", type: "text" }, { key: "text", label: "Text above the table", type: "textarea", help: "Areas and fees come from Settings → Delivery zones." }],
  },
  {
    type: "departments", group: "Layout", icon: "split", label: "Women | Men chooser", description: "Two big panels that send shoppers to the Women or Men section",
    defaults: { heading: "", height: "large", womenLabel: "Women", womenText: "Shop the women's edit", womenImage: "", menLabel: "Men", menText: "Shop the men's edit", menImage: "", overlay: 35 },
    fields: [
      { key: "heading", label: "Heading above (optional)", type: "text" },
      { key: "height", label: "Height", type: "select", options: [{ value: "medium", label: "Medium" }, { value: "large", label: "Large" }, { value: "full", label: "Full screen" }] },
      { key: "womenLabel", label: "Women — title", type: "text" },
      { key: "womenText", label: "Women — text", type: "text" },
      { key: "womenImage", label: "Women — image", type: "image", recommended: "1200 × 1500 px (4:5) portrait" },
      { key: "menLabel", label: "Men — title", type: "text" },
      { key: "menText", label: "Men — text", type: "text" },
      { key: "menImage", label: "Men — image", type: "image", recommended: "1200 × 1500 px (4:5) portrait" },
      { key: "overlay", label: "Darken images", type: "range", min: 0, max: 80, step: 5, unit: "%" },
    ],
  },
];

export const SECTION_BY_TYPE = Object.fromEntries(SECTION_DEFS.map((d) => [d.type, d])) as Record<SectionType, SectionDef>;

export function newSection(type: SectionType): Section {
  const def = SECTION_BY_TYPE[type];
  return { id: `${type}-${Math.random().toString(36).slice(2, 8)}`, type, enabled: true, settings: structuredClone(def.defaults) };
}

/** Starting layouts offered when creating a page. */
export const PAGE_TEMPLATES: { key: string; label: string; kind: "page" | "landing"; sections: SectionType[] }[] = [
  { key: "blank", label: "Blank page", kind: "page", sections: ["rich_text"] },
  { key: "about", label: "About / story page", kind: "page", sections: ["hero", "rich_text", "image_text", "testimonials"] },
  { key: "campaign", label: "Campaign landing page", kind: "landing", sections: ["hero", "features", "product_grid", "testimonials", "faq", "banner"] },
  { key: "launch", label: "Product launch / drop", kind: "landing", sections: ["hero", "video", "product_grid", "faq"] },
];

// ----------------------------------------------------------------- style & advanced (every section)
/** Shared look-and-behaviour settings, stored on each section under settings._style. */
export interface SectionStyle {
  bgColor?: string; textColor?: string;
  padTop?: "none" | "s" | "m" | "l" | "xl" | ""; padBottom?: "none" | "s" | "m" | "l" | "xl" | "";
  width?: "contained" | "full" | "";
  radius?: boolean;
  hideMobile?: boolean; hideDesktop?: boolean;
  anchor?: string;
  animate?: "none" | "fade" | "rise" | "";
}

export const STYLE_FIELDS: Field[] = [
  { key: "bgColor", label: "Background colour", type: "color", help: "Overrides the section's own background. Leave empty for none." },
  { key: "textColor", label: "Text colour", type: "color" },
  { key: "padTop", label: "Space above", type: "select", options: [{ value: "", label: "Default" }, { value: "none", label: "None" }, { value: "s", label: "S" }, { value: "m", label: "M" }, { value: "l", label: "L" }, { value: "xl", label: "XL" }] },
  { key: "padBottom", label: "Space below", type: "select", options: [{ value: "", label: "Default" }, { value: "none", label: "None" }, { value: "s", label: "S" }, { value: "m", label: "M" }, { value: "l", label: "L" }, { value: "xl", label: "XL" }] },
  { key: "animate", label: "Entrance animation", type: "select", options: [{ value: "", label: "None" }, { value: "fade", label: "Fade in" }, { value: "rise", label: "Rise up" }] },
];

export const ADVANCED_FIELDS: Field[] = [
  { key: "hideMobile", label: "Hide on phones", type: "toggle" },
  { key: "hideDesktop", label: "Hide on computers", type: "toggle" },
  { key: "anchor", label: "Anchor name", type: "text", placeholder: "e.g. sizes", help: "Link to this section with #name (e.g. /pages/summer#sizes)." },
];

export const WIDGET_GROUPS: WidgetGroup[] = ["Layout", "Products", "Content", "Media", "Marketing"];
