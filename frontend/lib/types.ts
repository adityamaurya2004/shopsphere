export type UserRole = "customer" | "seller";
export type UserGender = "unspecified" | "male" | "female";
export type TargetGender = "unisex" | "male" | "female";

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  role: UserRole;
  gender: UserGender;
  is_email_verified: boolean;
  store_name: string;
  phone: string;
  address: string;
  date_joined: string;
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string;
}

export interface Product {
  id: number;
  title: string;
  slug: string;
  description: string;
  price: string;
  discount_percent: number;
  effective_price: string;
  target_gender: TargetGender;
  stock: number;
  category: number;
  category_name: string;
  category_slug: string;
  seller_name?: string;
  display_image: string;
  image?: string | null;
  image_url?: string;
  is_active: boolean;
  created_at: string;
  updated_at?: string;
}

export interface CartItem {
  id: number;
  product_id: number;
  title: string;
  original_price: string;
  discount_percent: number;
  price: string;
  stock: number;
  quantity: number;
  seller_name: string;
  display_image: string;
  line_total: string;
  added_at: string;
}

export interface OrderTrackingEvent {
  id: number;
  status: string;
  title: string;
  location: string;
  note: string;
  created_at: string;
}

export interface OrderItemCustomer {
  id: number;
  product_id: number;
  product_title: string;
  unit_price: string;
  quantity: number;
  subtotal: string;
  item_status: string;
  courier_name: string;
  tracking_number: string;
  current_location: string;
  estimated_delivery: string | null;
  updated_at: string;
  seller_name: string;
  tracking_events: OrderTrackingEvent[];
}

export interface OrderCustomer {
  id: number;
  order_number: string;
  shipping_name: string;
  shipping_address: string;
  shipping_phone: string;
  total_amount: string;
  status: string;
  created_at: string;
  items: OrderItemCustomer[];
}

export interface SellerOrderItem {
  id: number;
  order_number: string;
  order_created_at: string;
  product_id: number;
  product_title: string;
  unit_price: string;
  quantity: number;
  subtotal: string;
  item_status: string;
  courier_name: string;
  tracking_number: string;
  current_location: string;
  estimated_delivery: string | null;
  updated_at: string;
  shipping_name: string;
  shipping_address: string;
  shipping_phone: string;
  tracking_events: OrderTrackingEvent[];
}

export interface SearchHistoryEntry {
  id: number;
  query: string;
  search_count: number;
  last_searched_at: string;
}

export interface SupportTicket {
  id: number;
  ticket_number: string;
  contact_email: string;
  category: string;
  order_number: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

export interface SessionPolicy {
  idle_timeout_minutes: number;
  access_lifetime_minutes: number;
  refresh_lifetime_hours: number;
  expire_at_browser_close?: boolean;
  tab_heartbeat_interval_seconds?: number;
  tab_idle_timeout_seconds?: number;
  tab_close_grace_seconds?: number;
}

export interface CustomerDashboardResponse {
  user: UserProfile;
  stats: {
    total_orders: number;
    total_spent: string;
    cart_items_count: number;
    pending_orders: number;
  };
  cart_items: CartItem[];
  cart_subtotal: string;
  recent_orders: OrderCustomer[];
  orders: OrderCustomer[];
}

export interface SellerDashboardResponse {
  user: UserProfile;
  stats: {
    total_products: number;
    active_products: number;
    low_stock_products: number;
    total_units_sold: number;
    total_revenue: string;
    pending_fulfillments: number;
  };
  categories: Category[];
  products: Product[];
  order_items: SellerOrderItem[];
  recent_orders: SellerOrderItem[];
}
