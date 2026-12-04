export type ProductStatus = "draft" | "active" | "archived";
export type OrderStatus =
  | "pending_payment" | "confirmed" | "paid" | "processing" | "packed" | "shipped"
  | "delivered" | "cancelled" | "expired" | "refunded";

export interface Category { id: string; name: string; slug: string; sort_order: number }
export interface Collection { id: string; name: string; slug: string; description: string | null; is_active: boolean; image_url: string | null; sort_order: number; gender: "women" | "men" | "all" }

export interface ProductMedia {
  id: string; product_id: string; kind: "image" | "video"; url: string;
  poster_url: string | null; alt: string | null; view: string | null; sort_order: number; color: string | null;
}

export interface ProductVariant {
  id: string; product_id: string; sku: string; barcode: string | null;
  color: string | null; color_hex: string | null; size: string | null;
  price_pesewas: number | null; measurements: Record<string, number | string>;
  reorder_point: number; reorder_qty: number; avg_cost_pesewas: number;
  is_active: boolean; sort_order: number;
}

export interface Product {
  id: string; name: string; slug: string; description: string | null;
  category_id: string | null; collection_id: string | null; status: ProductStatus;
  gender: "women" | "men" | "unisex";
  stock_class: "ready_to_wear" | "blank";
  price_pesewas: number; compare_at_pesewas: number | null;
  fabric: string | null; care: string | null; fit_notes: string | null; stretch: string | null;
  thickness: string | null; transparency: string | null; model_info: string | null;
  is_featured: boolean; tags: string[]; created_at: string; published_at: string | null;
}

export interface ProductWithRelations extends Product {
  product_media: ProductMedia[];
  product_variants: ProductVariant[];
  categories?: Pick<Category, "name" | "slug"> | null;
  collections?: Pick<Collection, "name" | "slug"> | null;
}

export interface DeliveryZone {
  id: string; name: string; description: string | null; fee_pesewas: number;
  eta_min_days: number; eta_max_days: number; sort_order: number; is_active: boolean;
}

export interface Order {
  id: string; order_number: string; access_token: string; customer_id: string | null;
  email: string | null; phone: string | null; full_name: string; region: string | null; city: string | null;
  address_line: string | null; landmark: string | null; gps_address: string | null;
  delivery_zone_id: string | null; subtotal_pesewas: number; delivery_pesewas: number;
  discount_pesewas: number; total_pesewas: number; status: OrderStatus;
  payment_status: "unpaid" | "paid" | "failed" | "refunded"; payment_channel: string | null;
  paystack_reference: string | null; paid_at: string | null; reserved_until: string | null;
  courier: string | null; tracking_code: string | null; needs_attention: boolean;
  delivery_method: "delivery" | "pickup" | "in_store"; payment_method: "paystack" | "cod" | "offline"; pickup_point_id: string | null;
  channel: SalesChannel; created_by: string | null; packed_verified_at: string | null; packed_by: string | null;
  customer_note: string | null; internal_note: string | null; created_at: string;
}

export interface OrderItem {
  id: string; order_id: string; variant_id: string; product_name: string; variant_label: string | null;
  sku: string; image_url: string | null; unit_price_pesewas: number; unit_cost_pesewas: number;
  quantity: number; line_total_pesewas: number; packed_qty: number; returned_qty: number;
}

export type SalesChannel = "online" | "in_store" | "whatsapp" | "phone" | "instagram" | "tiktok" | "other";
export const CHANNEL_LABEL: Record<SalesChannel, string> = {
  online: "Website", in_store: "In store", whatsapp: "WhatsApp", phone: "Phone call", instagram: "Instagram", tiktok: "TikTok", other: "Other",
};

export interface OrderEvent { id: number; order_id: string; status: OrderStatus | null; note: string | null; is_public: boolean; created_at: string }

export interface VariantStock {
  variant_id: string; sku: string; color: string | null; size: string | null; product_id: string;
  product_name: string; product_status: ProductStatus; stock_class: string; price_pesewas: number;
  avg_cost_pesewas: number; reorder_point: number; reorder_qty: number; is_active: boolean;
  on_hand: number; reserved: number; available: number; stock_value_pesewas: number;
  is_low_stock: boolean; bin_location: string | null;
}

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  pending_payment: "Awaiting payment",
  confirmed: "Confirmed — pay on delivery",
  paid: "Paid",
  processing: "Processing",
  packed: "Packed",
  shipped: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
  expired: "Expired",
  refunded: "Refunded",
};

export interface PickupPoint {
  id: string; name: string; address: string; city: string; region: string; phone: string | null;
  hours: string | null; notes: string | null; sort_order: number; is_active: boolean;
}

export interface StoreSettings {
  free_delivery_threshold_pesewas: number | null; cod_enabled: boolean; cod_max_pesewas: number | null; pickup_enabled: boolean;
}
