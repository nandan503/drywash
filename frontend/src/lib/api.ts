export interface ServiceItem {
  id: number;
  slug: string;
  name: string;
  category: string;
  tagline: string;
  description: string;
  price: number;
  unit: string;
  turnaround: string;
  image_url: string;
  badge: string;
  is_active: number;
  sort_order: number;
}

export interface CouponItem {
  id: number;
  code: string;
  title: string;
  description: string;
  discount_type: "percent" | "fixed";
  discount_value: number;
  min_order_amount: number;
  max_discount: number;
  is_active?: number;
}

export interface BookingLineItem {
  id: number;
  service_id: number;
  service_name: string;
  unit: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface StageState {
  name: string;
  completed: boolean;
  is_current: boolean;
  timestamp: string;
}

export interface StatusHistoryEntry {
  id: number;
  status: string;
  note: string;
  updated_by: string;
  created_at: string;
}

export interface BookingRecord {
  id: number;
  booking_id: string;
  order_uid: string;
  customer_id: number;
  customer_name: string;
  mobile: string;
  email: string;
  pickup_address: string;
  delivery_address: string;
  pickup_lat?: number | null;
  pickup_lng?: number | null;
  service_summary: string;
  total_quantity: number;
  pickup_date: string;
  pickup_time: string;
  delivery_preference: string;
  special_instructions: string;
  coupon_code: string;
  subtotal: number;
  delivery_fee: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  status: string;
  payment_status: string;
  payment_method: string;
  payment_reference: string;
  admin_notes: string;
  assigned_staff: string;
  pickup_slot_confirmed: string;
  delivery_slot_confirmed: string;
  invoice_number: string;
  items: BookingLineItem[];
  history: StatusHistoryEntry[];
  stages: StageState[];
  can_cancel: boolean;
  tracking_url: string;
  invoice_url: string;
  whatsapp_url: string;
  upi_uri: string;
  qr_svg?: string;
  created_at: string;
  updated_at: string;
}

export interface CustomerAddress {
  id: number;
  label: string;
  address_line: string;
  latitude?: number | null;
  longitude?: number | null;
  is_default: number;
}

export interface NotificationItem {
  id: number;
  booking_id: string;
  title: string;
  message: string;
  is_read: number;
  created_at: string;
}

export interface PublicMeta {
  brand_name: string;
  owner_name: string;
  business_email: string;
  business_phone: string;
  whatsapp_url: string;
  business_address: string;
  google_maps_url: string;
  operating_hours: string;
  tax_rate_percent: number;
  upi_vpa: string;
  owner_initialized: boolean;
  customer: { id: number; name: string; role: string } | null;
  admin: { uid: string; name: string; email: string; role: string } | null;
  csrf_token: string;
}

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(message: string, status: number, data: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

let cachedCsrfToken = "";

export function setCsrfToken(token: string) {
  if (token) cachedCsrfToken = token;
}

export function getCsrfToken(): string {
  return cachedCsrfToken;
}

export async function apiFetch<T = Record<string, unknown>>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (cachedCsrfToken && !headers["X-CSRF-Token"]) {
    headers["X-CSRF-Token"] = cachedCsrfToken;
  }
  const resp = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers,
  });
  const data = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
  if (typeof data.csrf_token === "string" && data.csrf_token) {
    cachedCsrfToken = data.csrf_token;
  }
  if (!resp.ok) {
    throw new ApiError(
      (data.error as string) || (data.message as string) || `Request failed (${resp.status})`,
      resp.status,
      data
    );
  }
  return data as T;
}
