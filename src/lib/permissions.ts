export const ALL_PERMISSIONS = ["orders", "catalog", "inventory", "purchasing", "reports", "settings", "design", "sales", "scanner", "team"] as const;
export type Permission = (typeof ALL_PERMISSIONS)[number];

export const PERMISSION_INFO: Record<Permission, { label: string; description: string }> = {
  orders: { label: "Orders", description: "View orders and customer details, pack, ship, cancel and mark refunds." },
  catalog: { label: "Products", description: "Create and edit products, prices, sizes, photos and videos." },
  inventory: { label: "Inventory", description: "Adjust stock, record damage, do stock takes, set shelf locations." },
  purchasing: { label: "Purchasing", description: "Manage suppliers, create purchase orders and receive goods." },
  reports: { label: "Financial reports", description: "See revenue, profit, cost prices and stock value." },
  settings: { label: "Delivery settings", description: "Edit delivery zones, fees, pickup points and checkout options." },
  design: { label: "Website design", description: "Change the logo, colours, fonts, home page, pages and website text." },
  sales: { label: "Offline sales", description: "Record shop, WhatsApp, phone and social media sales from the phone scanner. Stock comes off the same pool as the website." },
  scanner: { label: "Phone scanner", description: "Use a phone to scan parcels and items: pack (item-by-item check), dispatch, mark delivered, collect cash on delivery, take returns, look up stock." },
  team: { label: "Team", description: "Invite and manage other operators and view the activity log. Cannot create admins." },
};

/** Ready-made bundles so onboarding is one click. */
export const ROLE_PRESETS: { key: string; label: string; description: string; permissions: Permission[] }[] = [
  { key: "lister", label: "Product lister", description: "Adds and updates products, photos and videos", permissions: ["catalog"] },
  { key: "shop_assistant", label: "Shop assistant", description: "Sells in the shop or on WhatsApp and scans items", permissions: ["sales", "scanner"] },
  { key: "packer", label: "Packer / rider", description: "Scans parcels to pack, dispatch, deliver and collect cash", permissions: ["scanner"] },
  { key: "fulfilment", label: "Fulfilment / dispatch", description: "Packs and ships orders, handles stock", permissions: ["orders", "inventory", "scanner"] },
  { key: "customer_service", label: "Customer service", description: "Handles orders and customer queries", permissions: ["orders"] },
  { key: "warehouse", label: "Warehouse & purchasing", description: "Receives goods, manages stock and suppliers", permissions: ["inventory", "purchasing"] },
  { key: "designer", label: "Website designer", description: "Edits the look, pages and text of the website", permissions: ["design", "catalog"] },
  { key: "manager", label: "Store manager", description: "Runs day-to-day operations including reports", permissions: ["orders", "catalog", "inventory", "purchasing", "reports", "settings", "design", "sales", "scanner"] },
];
