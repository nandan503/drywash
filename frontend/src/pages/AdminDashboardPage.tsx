import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Check,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  Home,
  Inbox,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Moon,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Tag,
  Trash2,
  UserCog,
  Users,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { useApp } from "@/components/AppContext";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { NativeSelect, Separator, Switch } from "@/components/ui/controls";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ApiError,
  apiFetch,
  type BookingRecord,
  type CouponItem,
  type ServiceItem,
} from "@/lib/api";
import { BRAND, ORDER_STAGES, resolveServiceImage } from "@/lib/constants";
import {
  cn,
  formatCurrency,
  formatCurrencyCompact,
  formatDateTime,
  formatShortDate,
} from "@/lib/utils";

type AdminTab =
  | "overview"
  | "orders"
  | "payments"
  | "analytics"
  | "customers"
  | "services"
  | "staff"
  | "settings"
  | "coupons"
  | "inbox";

interface OverviewMetrics {
  total_orders: number;
  new_bookings: number;
  pending_orders: number;
  processing_orders: number;
  ready_for_delivery: number;
  completed_orders: number;
  cancelled_orders: number;
  total_customers: number;
  total_revenue: number;
  paid_revenue: number;
  pending_revenue: number;
  unread_messages: number;
}

interface OverviewPayload {
  metrics: OverviewMetrics;
  revenue_by_service: { service_name: string; total_units: number; revenue: number }[];
  revenue_by_payment_method: { method: string; revenue: number }[];
  daily_revenue: { date: string; revenue: number; orders: number }[];
}

interface PaymentTransaction {
  id: number;
  booking_pk: number;
  booking_id: string;
  transaction_ref: string;
  payment_method: string;
  gateway: string;
  gateway_order_id: string;
  amount: number;
  status: string;
  paid_at: string;
  created_at: string;
  customer_name: string;
  mobile: string;
  order_status: string;
}

interface CustomerRow {
  id: number;
  customer_uid: string;
  name: string;
  mobile: string;
  email: string;
  default_address: string;
  order_count: number;
  total_spent: number;
  last_order_at: string | null;
  created_at: string;
}

interface StaffMember {
  id: number;
  unique_uid: string;
  name: string;
  email: string;
  mobile: string;
  role: string;
  is_active: number;
  created_at: string;
  staff_uid: string | null;
  department: string | null;
}

interface ProviderStatus {
  smtp_configured: boolean;
  whatsapp_api_configured: boolean;
  gateway_live_key_configured: boolean;
}

interface ContactMessage {
  id: number;
  name: string;
  email: string;
  mobile: string;
  subject: string;
  message: string;
  status: string;
  created_at: string;
}

const ALL_STATUSES = [...ORDER_STAGES, "Cancelled"];
const PAYMENT_METHODS = ["UPI", "QR Code", "Cash on Delivery", "Online Payment Gateway"];
const IMAGE_PRESETS = [
  { label: "Wash & Fold", value: "/images/service-wash-fold.jpg" },
  { label: "Dry Cleaning", value: "/images/service-dry-clean.jpg" },
  { label: "Steam Ironing", value: "/images/service-steam-iron.jpg" },
  { label: "Shop garment rack", value: "/images/hero-atelier.jpg" },
  { label: "Shoe Care", value: "/images/service-shoe-care.jpg" },
  { label: "Blanket Care", value: "/images/service-blanket-care.jpg" },
  { label: "Curtain Care", value: "/images/service-curtain-care.jpg" },
  { label: "Shop interior", value: "/images/about-atelier.jpg" },
];

const NAV_ITEMS: { id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "orders", label: "Orders & Bookings", icon: Package },
  { id: "payments", label: "Payments & Invoices", icon: CreditCard },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "customers", label: "Customers", icon: Users },
  { id: "services", label: "Services & Pricing", icon: Sparkles },
  { id: "staff", label: "Staff & Permissions", icon: UserCog },
  { id: "settings", label: "Business Settings", icon: Settings },
  { id: "coupons", label: "Coupons", icon: Tag },
  { id: "inbox", label: "Inbox", icon: Inbox },
];

const TAB_SUBTITLES: Record<AdminTab, string> = {
  overview: "Real-time operations snapshot and 7-day revenue performance.",
  orders: "Search, filter, accept, assign valets, and advance orders through all 7 stages.",
  payments: "Inspect transaction logs and record manual or UPI/COD payment updates.",
  analytics: "Revenue breakdown by day, payment channel, service category, and CSV export.",
  customers: "Search registered and guest customers and review complete booking histories.",
  services: "Add new services, adjust pricing tariffs, turnaround times, and active visibility.",
  staff: "Manage ADMIN and STAFF accounts, departments, and operational permissions.",
  settings: "Configure official business settings and check external provider integrations.",
  coupons: "Create promotional codes and toggle active status across the storefront.",
  inbox: "Review and resolve customer inquiries submitted from the Contact page.",
};

function formatDayTick(dateStr: string) {
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
}

interface RevenueChartProps {
  data: { date: string; revenue: number; orders: number }[];
  height?: number;
}

const SANZO_BAR_COLORS = ["#0093a5", "#97acc8", "#112f2c", "#b5d1cc", "#ebd3a2", "#d96629"];

function RevenueBarChart({ data, height = 260 }: RevenueChartProps) {
  const chartData = data.map((d) => ({
    ...d,
    label: formatDayTick(d.date),
  }));
  const hasAny = chartData.some((d) => d.revenue > 0 || d.orders > 0);

  return (
    <div style={{ width: "100%", height }} className="relative">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 10, right: 12, left: -6, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
          />
          <YAxis
            tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `₹${v}`}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)", opacity: 0.45 }}
            contentStyle={{
              backgroundColor: "var(--card)",
              borderColor: "var(--border)",
              borderRadius: "8px",
              color: "var(--foreground)",
              fontSize: "12px",
            }}
            formatter={(value: number, name: string) =>
              name === "revenue" ? [formatCurrency(value), "Revenue"] : [value, "Orders"]
            }
          />
          <Bar
            dataKey="revenue"
            fill={SANZO_BAR_COLORS[0]}
            radius={[4, 4, 0, 0]}
            maxBarSize={44}
          />
        </BarChart>
      </ResponsiveContainer>
      {!hasAny && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="rounded-full bg-card/90 border border-border px-3.5 py-1.5 text-xs text-muted-foreground shadow-xs">
            No revenue recorded in the last 7 days yet
          </span>
        </div>
      )}
    </div>
  );
}

export function AdminDashboardPage() {
  const { meta, refreshMeta, theme, toggleTheme } = useApp();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const [collapsed, setCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [booting, setBooting] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Core datasets
  const [overview, setOverview] = useState<OverviewPayload | null>(null);
  const [bookings, setBookings] = useState<BookingRecord[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [settingsMap, setSettingsMap] = useState<Record<string, string>>({});
  const [providers, setProviders] = useState<ProviderStatus>({
    smtp_configured: false,
    whatsapp_api_configured: false,
    gateway_live_key_configured: false,
  });

  // Order filters
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("");
  const [orderPaymentFilter, setOrderPaymentFilter] = useState("");
  const [orderDateFilter, setOrderDateFilter] = useState("");
  const [loadingOrders, setLoadingOrders] = useState(false);

  // Manage Booking Dialog
  const [selectedBooking, setSelectedBooking] = useState<BookingRecord | null>(null);
  const [manageForm, setManageForm] = useState({
    status: "Booking Received",
    payment_status: "Unpaid",
    payment_method: "UPI",
    assigned_staff: "",
    pickup_slot_confirmed: "",
    delivery_slot_confirmed: "",
    status_note: "",
    admin_notes: "",
  });
  const [savingBooking, setSavingBooking] = useState(false);

  // Payment Record Form
  const [payForm, setPayForm] = useState({
    booking_id: "",
    payment_method: "UPI",
    payment_status: "Paid",
    transaction_ref: "",
  });
  const [recordingPayment, setRecordingPayment] = useState(false);

  // Customers search & history dialog
  const [customerSearch, setCustomerSearch] = useState("");
  const [historyDialog, setHistoryDialog] = useState<{
    open: boolean;
    loading: boolean;
    customer: CustomerRow | null;
    bookings: BookingRecord[];
  }>({ open: false, loading: false, customer: null, bookings: [] });

  // Services form & inline edits
  const [newService, setNewService] = useState({
    name: "",
    category: "Specialty Care",
    unit: "per piece",
    price: "",
    turnaround: "48 Hours",
    badge: "",
    tagline: "",
    description: "",
    image_url: "/images/service-wash-fold.jpg",
  });
  const [addingService, setAddingService] = useState(false);
  const [serviceDrafts, setServiceDrafts] = useState<
    Record<number, { unit: string; price: string; turnaround: string; is_active: boolean }>
  >({});
  const [savingServiceId, setSavingServiceId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ServiceItem | null>(null);

  // Staff create & inline drafts
  const [newStaff, setNewStaff] = useState({
    name: "",
    email: "",
    mobile: "",
    role: "STAFF",
    department: "Pickup & Delivery",
    password: "",
  });
  const [addingStaff, setAddingStaff] = useState(false);
  const [staffDrafts, setStaffDrafts] = useState<
    Record<number, { role: string; department: string; is_active: boolean }>
  >({});
  const [savingStaffId, setSavingStaffId] = useState<number | null>(null);

  // Settings form
  const [settingsForm, setSettingsForm] = useState({
    operating_hours: "",
    tax_rate_percent: "",
    upi_vpa: "",
    business_phone: "",
    business_email: "",
    business_address: "",
  });
  const [savingSettings, setSavingSettings] = useState(false);

  // Coupons form
  const [newCoupon, setNewCoupon] = useState({
    code: "",
    title: "",
    discount_type: "percent",
    discount_value: "10",
    min_order_amount: "0",
    max_discount: "300",
  });
  const [addingCoupon, setAddingCoupon] = useState(false);

  const adminRole = meta.admin?.role || "STAFF";
  const isSuperAdmin = adminRole === "SUPER_ADMIN";
  const isAdminOrAbove = adminRole === "SUPER_ADMIN" || adminRole === "ADMIN";

  const handleAuthRedirect = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        toast.error("Your admin session has expired. Please sign in.");
        navigate("/admin/login", { replace: true });
        return true;
      }
      return false;
    },
    [navigate]
  );

  const syncServiceDrafts = useCallback((rows: ServiceItem[]) => {
    const next: Record<
      number,
      { unit: string; price: string; turnaround: string; is_active: boolean }
    > = {};
    rows.forEach((s) => {
      next[s.id] = {
        unit: s.unit,
        price: String(s.price),
        turnaround: s.turnaround,
        is_active: Boolean(s.is_active),
      };
    });
    setServiceDrafts(next);
  }, []);

  const syncStaffDrafts = useCallback((rows: StaffMember[]) => {
    const next: Record<number, { role: string; department: string; is_active: boolean }> = {};
    rows.forEach((m) => {
      next[m.id] = {
        role: m.role,
        department: m.department || "Pickup & Delivery",
        is_active: Boolean(m.is_active),
      };
    });
    setStaffDrafts(next);
  }, []);

  const fetchBookings = useCallback(
    async (overrides?: {
      q?: string;
      status?: string;
      payment_status?: string;
      pickup_date?: string;
    }) => {
      const q = overrides?.q ?? orderSearch;
      const status = overrides?.status ?? orderStatusFilter;
      const payment = overrides?.payment_status ?? orderPaymentFilter;
      const pickupDate = overrides?.pickup_date ?? orderDateFilter;

      const params = new URLSearchParams();
      if (q.trim()) params.set("q", q.trim());
      if (status) params.set("status", status);
      if (payment) params.set("payment_status", payment);
      if (pickupDate) params.set("pickup_date", pickupDate);

      setLoadingOrders(true);
      try {
        const res = await apiFetch<{ bookings: BookingRecord[] }>(
          `/api/admin/bookings${params.toString() ? `?${params.toString()}` : ""}`
        );
        setBookings(res.bookings || []);
      } catch (err) {
        if (!handleAuthRedirect(err)) {
          toast.error(err instanceof ApiError ? err.message : "Failed to load bookings.");
        }
      } finally {
        setLoadingOrders(false);
      }
    },
    [orderSearch, orderStatusFilter, orderPaymentFilter, orderDateFilter, handleAuthRedirect]
  );

  const fetchCustomers = useCallback(
    async (q = customerSearch) => {
      try {
        const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : "";
        const res = await apiFetch<{ customers: CustomerRow[] }>(`/api/admin/customers${qs}`);
        setCustomers(res.customers || []);
      } catch (err) {
        if (!handleAuthRedirect(err)) {
          toast.error(err instanceof ApiError ? err.message : "Failed to load customers.");
        }
      }
    },
    [customerSearch, handleAuthRedirect]
  );

  const loadAll = useCallback(
    async (isManual = false) => {
      if (isManual) setRefreshing(true);
      try {
        // Check overview first — redirects to /admin/login if 401
        const overviewRes = await apiFetch<OverviewPayload>("/api/admin/overview");
        setOverview(overviewRes);

        const freshMeta = await refreshMeta();
        const role = freshMeta.admin?.role || "STAFF";
        const canAdmin = role === "SUPER_ADMIN" || role === "ADMIN";

        const [bookingsRes, paymentsRes, customersRes, servicesRes, messagesRes] =
          await Promise.all([
            apiFetch<{ bookings: BookingRecord[] }>("/api/admin/bookings"),
            apiFetch<{ transactions: PaymentTransaction[] }>("/api/admin/payments"),
            apiFetch<{ customers: CustomerRow[] }>("/api/admin/customers"),
            apiFetch<{ services: ServiceItem[] }>("/api/admin/services"),
            apiFetch<{ messages: ContactMessage[] }>("/api/admin/messages"),
          ]);

        setBookings(bookingsRes.bookings || []);
        setTransactions(paymentsRes.transactions || []);
        setCustomers(customersRes.customers || []);
        setServices(servicesRes.services || []);
        syncServiceDrafts(servicesRes.services || []);
        setMessages(messagesRes.messages || []);

        if (canAdmin) {
          const [staffRes, settingsRes, couponsRes] = await Promise.all([
            apiFetch<{ staff: StaffMember[] }>("/api/admin/staff"),
            apiFetch<{ settings: Record<string, string>; providers: ProviderStatus }>(
              "/api/admin/settings"
            ),
            apiFetch<{ coupons: CouponItem[] }>("/api/admin/coupons"),
          ]);
          setStaff(staffRes.staff || []);
          syncStaffDrafts(staffRes.staff || []);
          setSettingsMap(settingsRes.settings || {});
          setProviders(
            settingsRes.providers || {
              smtp_configured: false,
              whatsapp_api_configured: false,
              gateway_live_key_configured: false,
            }
          );
          setSettingsForm({
            operating_hours: settingsRes.settings?.operating_hours || "",
            tax_rate_percent: settingsRes.settings?.tax_rate_percent || "",
            upi_vpa: settingsRes.settings?.upi_vpa || "",
            business_phone: settingsRes.settings?.business_phone || "",
            business_email: settingsRes.settings?.business_email || "",
            business_address: settingsRes.settings?.business_address || "",
          });
          setCoupons(couponsRes.coupons || []);
        }
      } catch (err) {
        if (!handleAuthRedirect(err)) {
          toast.error(err instanceof ApiError ? err.message : "Failed to load admin console.");
        }
      } finally {
        setBooting(false);
        setRefreshing(false);
      }
    },
    [handleAuthRedirect, refreshMeta, syncServiceDrafts, syncStaffDrafts]
  );

  useEffect(() => {
    void loadAll(false);
  }, [loadAll]);

  function openManageDialog(booking: BookingRecord) {
    setSelectedBooking(booking);
    setManageForm({
      status: booking.status,
      payment_status: booking.payment_status || "Unpaid",
      payment_method: booking.payment_method || "UPI",
      assigned_staff: booking.assigned_staff || "",
      pickup_slot_confirmed: booking.pickup_slot_confirmed || booking.pickup_time || "",
      delivery_slot_confirmed: booking.delivery_slot_confirmed || "",
      status_note: "",
      admin_notes: booking.admin_notes || "",
    });
  }

  async function handleQuickBookingAction(bookingId: string, action: "accept" | "reject") {
    try {
      const res = await apiFetch<{ message: string; booking: BookingRecord }>(
        `/api/admin/bookings/${encodeURIComponent(bookingId)}`,
        {
          method: "PATCH",
          body: JSON.stringify({ action }),
        }
      );
      toast.success(res.message);
      await Promise.all([fetchBookings(), apiFetch<OverviewPayload>("/api/admin/overview").then(setOverview)]);
    } catch (err) {
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Action failed.");
      }
    }
  }

  async function handleSaveBooking(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBooking) return;
    setSavingBooking(true);
    try {
      const res = await apiFetch<{ message: string; booking: BookingRecord }>(
        `/api/admin/bookings/${encodeURIComponent(selectedBooking.booking_id)}`,
        {
          method: "PATCH",
          body: JSON.stringify(manageForm),
        }
      );
      toast.success(res.message);
      setSelectedBooking(null);
      await Promise.all([
        fetchBookings(),
        apiFetch<OverviewPayload>("/api/admin/overview").then(setOverview),
        apiFetch<{ transactions: PaymentTransaction[] }>("/api/admin/payments").then((r) =>
          setTransactions(r.transactions || [])
        ),
      ]);
    } catch (err) {
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Failed to update booking.");
      }
    } finally {
      setSavingBooking(false);
    }
  }

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    const targetId = payForm.booking_id.trim().toUpperCase();
    if (!targetId) {
      toast.error("Select or enter a Booking ID.");
      return;
    }
    setRecordingPayment(true);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/admin/payments/${encodeURIComponent(targetId)}/record`,
        {
          method: "POST",
          body: JSON.stringify({
            payment_method: payForm.payment_method,
            payment_status: payForm.payment_status,
            transaction_ref: payForm.transaction_ref.trim(),
          }),
        }
      );
      toast.success(res.message);
      setPayForm((p) => ({ ...p, transaction_ref: "" }));
      await Promise.all([
        apiFetch<{ transactions: PaymentTransaction[] }>("/api/admin/payments").then((r) =>
          setTransactions(r.transactions || [])
        ),
        apiFetch<OverviewPayload>("/api/admin/overview").then(setOverview),
        fetchBookings(),
      ]);
    } catch (err) {
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Failed to record payment.");
      }
    } finally {
      setRecordingPayment(false);
    }
  }

  async function openCustomerHistory(customer: CustomerRow) {
    setHistoryDialog({ open: true, loading: true, customer, bookings: [] });
    try {
      const res = await apiFetch<{ customer: CustomerRow; bookings: BookingRecord[] }>(
        `/api/admin/customers/${customer.id}`
      );
      setHistoryDialog({
        open: true,
        loading: false,
        customer: res.customer,
        bookings: res.bookings || [],
      });
    } catch (err) {
      setHistoryDialog((prev) => ({ ...prev, loading: false }));
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Could not load order history.");
      }
    }
  }

  async function handleAddService(e: React.FormEvent) {
    e.preventDefault();
    setAddingService(true);
    try {
      const res = await apiFetch<{ message: string; service: ServiceItem }>("/api/admin/services", {
        method: "POST",
        body: JSON.stringify({
          ...newService,
          price: Number(newService.price),
        }),
      });
      toast.success(res.message);
      setNewService({
        name: "",
        category: "Specialty Care",
        unit: "per piece",
        price: "",
        turnaround: "48 Hours",
        badge: "",
        tagline: "",
        description: "",
        image_url: "/images/service-wash-fold.jpg",
      });
      const list = await apiFetch<{ services: ServiceItem[] }>("/api/admin/services");
      setServices(list.services || []);
      syncServiceDrafts(list.services || []);
    } catch (err) {
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Failed to add service.");
      }
    } finally {
      setAddingService(false);
    }
  }

  async function handleSaveService(serviceId: number) {
    const draft = serviceDrafts[serviceId];
    if (!draft) return;
    setSavingServiceId(serviceId);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/services/${serviceId}`, {
        method: "PATCH",
        body: JSON.stringify({
          unit: draft.unit.trim(),
          price: Number(draft.price),
          turnaround: draft.turnaround.trim(),
          is_active: draft.is_active,
        }),
      });
      toast.success(res.message);
      const list = await apiFetch<{ services: ServiceItem[] }>("/api/admin/services");
      setServices(list.services || []);
      syncServiceDrafts(list.services || []);
    } catch (err) {
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Failed to update service.");
      }
    } finally {
      setSavingServiceId(null);
    }
  }

  async function handleDeleteService() {
    if (!deleteTarget) return;
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/services/${deleteTarget.id}`, {
        method: "DELETE",
      });
      toast.success(res.message);
      setDeleteTarget(null);
      const list = await apiFetch<{ services: ServiceItem[] }>("/api/admin/services");
      setServices(list.services || []);
      syncServiceDrafts(list.services || []);
    } catch (err) {
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Failed to delete service.");
      }
    }
  }

  async function handleAddStaff(e: React.FormEvent) {
    e.preventDefault();
    setAddingStaff(true);
    try {
      const res = await apiFetch<{ message: string }>("/api/admin/staff", {
        method: "POST",
        body: JSON.stringify(newStaff),
      });
      toast.success(res.message);
      setNewStaff({
        name: "",
        email: "",
        mobile: "",
        role: "STAFF",
        department: "Pickup & Delivery",
        password: "",
      });
      const list = await apiFetch<{ staff: StaffMember[] }>("/api/admin/staff");
      setStaff(list.staff || []);
      syncStaffDrafts(list.staff || []);
    } catch (err) {
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Failed to create staff account.");
      }
    } finally {
      setAddingStaff(false);
    }
  }

  async function handleSaveStaff(userId: number) {
    const draft = staffDrafts[userId];
    if (!draft) return;
    setSavingStaffId(userId);
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/staff/${userId}`, {
        method: "PATCH",
        body: JSON.stringify(draft),
      });
      toast.success(res.message);
      const list = await apiFetch<{ staff: StaffMember[] }>("/api/admin/staff");
      setStaff(list.staff || []);
      syncStaffDrafts(list.staff || []);
    } catch (err) {
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Failed to update staff account.");
      }
    } finally {
      setSavingStaffId(null);
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await apiFetch<{ message: string; settings: Record<string, string> }>(
        "/api/admin/settings",
        {
          method: "PATCH",
          body: JSON.stringify(settingsForm),
        }
      );
      setSettingsMap(res.settings || settingsForm);
      await refreshMeta();
      toast.success(res.message);
    } catch (err) {
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Failed to save business settings.");
      }
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    setAddingCoupon(true);
    try {
      const res = await apiFetch<{ message: string }>("/api/admin/coupons", {
        method: "POST",
        body: JSON.stringify({
          code: newCoupon.code.trim().toUpperCase(),
          title: newCoupon.title.trim(),
          discount_type: newCoupon.discount_type,
          discount_value: Number(newCoupon.discount_value),
          min_order_amount: Number(newCoupon.min_order_amount || 0),
          max_discount: Number(newCoupon.max_discount || 0),
        }),
      });
      toast.success(res.message);
      setNewCoupon({
        code: "",
        title: "",
        discount_type: "percent",
        discount_value: "10",
        min_order_amount: "0",
        max_discount: "300",
      });
      const list = await apiFetch<{ coupons: CouponItem[] }>("/api/admin/coupons");
      setCoupons(list.coupons || []);
    } catch (err) {
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Failed to create coupon.");
      }
    } finally {
      setAddingCoupon(false);
    }
  }

  async function handleToggleCoupon(coupon: CouponItem) {
    try {
      const res = await apiFetch<{ message: string }>(`/api/admin/coupons/${coupon.id}`, {
        method: "PATCH",
        body: JSON.stringify({ is_active: !Boolean(coupon.is_active) }),
      });
      toast.success(res.message);
      const list = await apiFetch<{ coupons: CouponItem[] }>("/api/admin/coupons");
      setCoupons(list.coupons || []);
    } catch (err) {
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Failed to toggle coupon.");
      }
    }
  }

  async function handleMessageStatus(msgId: number, status: string) {
    try {
      await apiFetch(`/api/admin/messages/${msgId}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, status } : m)));
      const ov = await apiFetch<OverviewPayload>("/api/admin/overview");
      setOverview(ov);
      toast.success(`Message marked as ${status}.`);
    } catch (err) {
      if (!handleAuthRedirect(err)) {
        toast.error(err instanceof ApiError ? err.message : "Failed to update message.");
      }
    }
  }

  async function handleLogout() {
    try {
      await apiFetch("/api/admin/logout", { method: "POST" });
    } catch {
      // Proceed to login even if cookie already cleared
    }
    await refreshMeta();
    toast.success("Signed out of Admin Portal.");
    navigate("/admin/login", { replace: true });
  }

  const metrics = overview?.metrics ?? {
    total_orders: 0,
    new_bookings: 0,
    pending_orders: 0,
    processing_orders: 0,
    ready_for_delivery: 0,
    completed_orders: 0,
    cancelled_orders: 0,
    total_customers: 0,
    total_revenue: 0,
    paid_revenue: 0,
    pending_revenue: 0,
    unread_messages: 0,
  };

  const paidPercent = useMemo(() => {
    if (metrics.total_revenue <= 0) return 0;
    return Math.min(100, Math.round((metrics.paid_revenue / metrics.total_revenue) * 100));
  }, [metrics.paid_revenue, metrics.total_revenue]);

  const currentNav = NAV_ITEMS.find((n) => n.id === activeTab) || NAV_ITEMS[0];

  const renderSidebarContent = (isMobile = false) => (
    <div className="flex h-full flex-col bg-[#051230] text-[#f5f4f0]">
      <div
        className={cn(
          "flex items-center gap-3 px-4 h-16 border-b border-[#f5f4f0]/12 shrink-0",
          collapsed && !isMobile ? "justify-center px-2" : "justify-between"
        )}
      >
        <Link
          to="/"
          className="flex items-center gap-2.5 min-w-0"
          title="Open DRY WASH shop"
        >
          <img
            src="/images/logo-dark.svg"
            alt="DRY WASH"
            className="size-8 rounded-sm shrink-0"
          />
          {(!collapsed || isMobile) && (
            <div className="min-w-0 leading-tight">
              <div className="font-display font-semibold text-sm tracking-tight truncate text-[#f5f4f0]">
                {meta.brand_name || BRAND.name}
              </div>
              <div className="text-[11px] text-[#b5d1cc]">
                Admin console
              </div>
            </div>
          )}
        </Link>

        {isMobile ? (
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            className="p-1.5 rounded-md text-white/70 hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Close navigation menu"
          >
            <X className="size-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="p-1.5 rounded-md text-white/65 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const badgeCount =
            item.id === "orders"
              ? metrics.pending_orders
              : item.id === "inbox"
              ? metrics.unread_messages
              : 0;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                if (isMobile) setMobileNavOpen(false);
              }}
              title={collapsed && !isMobile ? item.label : undefined}
              className={cn(
                "w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all cursor-pointer",
                active
                  ? "bg-[#006d7a] text-white font-semibold"
                  : "text-[#f5f4f0]/78 hover:bg-[#f5f4f0]/10 hover:text-[#f5f4f0]",
                collapsed && !isMobile && "justify-center px-2"
              )}
            >
              <Icon className="size-4 shrink-0" />
              {(!collapsed || isMobile) && (
                <>
                  <span className="truncate flex-1 text-left">{item.label}</span>
                  {badgeCount > 0 && (
                    <span
                      className={cn(
                        "rounded-sm px-1.5 py-0.5 text-[10px] font-mono font-semibold tabular-nums",
                        active ? "bg-[#f5f4f0]/20 text-white" : "bg-[#ebd3a2] text-[#051230]"
                      )}
                    >
                      {badgeCount}
                    </span>
                  )}
                </>
              )}
            </button>
          );
        })}
      </nav>

      <div className="border-t border-[#f5f4f0]/12 p-3 space-y-2.5 shrink-0">
        {(!collapsed || isMobile) && (
          <div className="rounded-lg bg-[#f5f4f0]/6 border border-[#f5f4f0]/12 p-3 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#f5f4f0] truncate">
                {meta.admin?.name || BRAND.owner}
              </span>
              <Badge
                variant="aqua"
                className="text-[10px] px-1.5 py-0 bg-[#1a2e52] text-[#b5d1cc] border-[#97acc8]/35 font-mono"
              >
                {adminRole}
              </Badge>
            </div>
            <div className="text-[11px] text-[#b5c4d1] truncate">
              {meta.admin?.email || BRAND.email}
            </div>
          </div>
        )}

        <div
          className={cn(
            "flex items-center justify-between px-2 py-1.5 rounded-md bg-[#f5f4f0]/6",
            collapsed && !isMobile && "justify-center px-1"
          )}
        >
          {(!collapsed || isMobile) && (
            <span className="inline-flex items-center gap-2 text-xs text-[#dce5ec]">
              {theme === "dark" ? (
                <Moon className="size-3.5 text-[#b5d1cc]" />
              ) : (
                <Sun className="size-3.5 text-[#ebd3a2]" />
              )}
              {theme === "dark" ? "Dark mode" : "Light mode"}
            </span>
          )}
          <Switch
            checked={theme === "dark"}
            onCheckedChange={() => toggleTheme()}
            aria-label="Toggle light or dark theme"
          />
        </div>

        <div className={cn("grid gap-1.5", collapsed && !isMobile ? "grid-cols-1" : "grid-cols-2")}>
          <Button
            variant="outlineLight"
            size="sm"
            className={cn("w-full", collapsed && !isMobile && "px-0")}
            asChild
            title="Storefront"
          >
            <Link to="/">
              <Home className="size-3.5" />
              {(!collapsed || isMobile) && "Site"}
            </Link>
          </Button>
          <Button
            variant="outlineLight"
            size="sm"
            className={cn(
              "w-full border-red-400/30 text-red-200 hover:bg-red-500/20 hover:border-red-400/60",
              collapsed && !isMobile && "px-0"
            )}
            onClick={handleLogout}
            title="Sign Out"
          >
            <LogOut className="size-3.5" />
            {(!collapsed || isMobile) && "Logout"}
          </Button>
        </div>
      </div>
    </div>
  );

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <img
            src={theme === "dark" ? "/images/logo-dark.svg" : "/images/logo.svg"}
            alt="DRY WASH"
            className="size-12 rounded-sm"
          />
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <RefreshCw className="size-4 animate-spin text-[#006d7a] dark:text-[#b5d1cc]" />
            Loading admin console...
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:block sticky top-0 h-screen shrink-0 transition-all duration-200 z-30 border-r border-white/10",
          collapsed ? "w-[72px]" : "w-64"
        )}
      >
        {renderSidebarContent(false)}
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#051230]/70 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {renderSidebarContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 glass-surface border-b border-border h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-1 rounded-md hover:bg-muted text-foreground cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="size-5" />
            </button>
            <div className="min-w-0">
              <h1 className="font-display font-bold text-lg tracking-tight truncate leading-tight">
                {currentNav.label}
              </h1>
              <p className="hidden sm:block text-xs text-muted-foreground truncate">
                {TAB_SUBTITLES[activeTab]}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadAll(true)}
              disabled={refreshing}
            >
              <RefreshCw className={cn("size-3.5", refreshing && "animate-spin")} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
            {isAdminOrAbove && (
              <Button variant="aqua" size="sm" asChild>
                <a href="/api/admin/reports/export" download="dry_wash_operations_report.csv">
                  <Download className="size-3.5" />
                  <span className="hidden sm:inline">Export CSV</span>
                </a>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="hidden sm:inline-flex"
            >
              {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </Button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto space-y-6">
          {/* ==================== TAB 1: OVERVIEW ==================== */}
          {activeTab === "overview" && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { label: "Total orders", value: metrics.total_orders, hint: "All bookings" },
                  { label: "New today", value: metrics.new_bookings, hint: "Received today" },
                  {
                    label: "Pending",
                    value: metrics.pending_orders,
                    hint: "Awaiting acceptance",
                    accent: "text-[#762c19] dark:text-[#ebd3a2]",
                  },
                  {
                    label: "Processing",
                    value: metrics.processing_orders,
                    hint: "Pickup to quality check",
                    accent: "text-[#006d7a] dark:text-[#97acc8]",
                  },
                  {
                    label: "Ready for delivery",
                    value: metrics.ready_for_delivery,
                    hint: "Waiting for dispatch",
                    accent: "text-[#112f2c] dark:text-[#b4cdc2]",
                  },
                  {
                    label: "Completed",
                    value: metrics.completed_orders,
                    hint: "Delivered orders",
                    accent: "text-[#112f2c] dark:text-[#cfe2da]",
                  },
                  {
                    label: "Cancelled",
                    value: metrics.cancelled_orders,
                    hint: "Declined or cancelled",
                    accent: "text-destructive",
                  },
                  { label: "Customers", value: metrics.total_customers, hint: "Unique profiles" },
                ].map((kpi) => (
                  <Card key={kpi.label} className="shadow-none">
                    <CardContent className="p-5 flex items-center justify-between gap-4">
                      <div>
                        <div className="text-xs font-semibold text-muted-foreground">
                          {kpi.label}
                        </div>
                        <div
                          className={cn(
                            "font-display text-3xl font-semibold tabular-nums mt-1",
                            kpi.accent
                          )}
                        >
                          {kpi.value}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5">{kpi.hint}</div>
                      </div>
                    </CardContent>
                  </Card>
                ))}

                {/* 9th KPI Card: Revenue Summary */}
                <Card className="bg-[#051230] text-[#f5f4f0] border-[#051230] shadow-none">
                  <CardContent className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#b5d1cc]">
                        Revenue summary
                      </span>
                      <Badge
                        variant="aqua"
                        className="bg-[#f5f4f0]/10 text-[#f5f4f0] border-[#f5f4f0]/20 text-[11px]"
                      >
                        Excl. cancelled
                      </Badge>
                    </div>
                    <div className="font-display text-3xl font-semibold tabular-nums">
                      {formatCurrencyCompact(metrics.total_revenue)}
                    </div>
                    <div className="flex items-center justify-between text-xs text-[#dce5ec] pt-1.5 border-t border-[#f5f4f0]/15 font-mono tabular-nums">
                      <span>Paid: {formatCurrencyCompact(metrics.paid_revenue)}</span>
                      <span className="text-[#ebd3a2]">
                        Pending: {formatCurrencyCompact(metrics.pending_revenue)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="grid xl:grid-cols-12 gap-6">
                <Card className="xl:col-span-7">
                  <CardHeader>
                    <CardTitle>7-Day Revenue Trend</CardTitle>
                    <CardDescription>Daily active order revenue in INR (₹).</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <RevenueBarChart data={overview?.daily_revenue || []} />
                  </CardContent>
                </Card>

                <Card className="xl:col-span-5">
                  <CardHeader>
                    <CardTitle>Service Revenue</CardTitle>
                    <CardDescription>Contribution by laundry service category.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {(overview?.revenue_by_service || []).length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                        No service revenue recorded yet.
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Service</TableHead>
                            <TableHead className="text-right">Units</TableHead>
                            <TableHead className="text-right">Revenue</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(overview?.revenue_by_service || []).map((row) => (
                            <TableRow key={row.service_name}>
                              <TableCell className="font-medium">{row.service_name}</TableCell>
                              <TableCell className="text-right tabular-nums">
                                {row.total_units}
                              </TableCell>
                              <TableCell className="text-right font-semibold tabular-nums">
                                {formatCurrency(row.revenue)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="flex-row items-center justify-between space-y-0">
                  <div>
                    <CardTitle>Latest Orders</CardTitle>
                    <CardDescription>Most recent bookings across Sector 107.</CardDescription>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => setActiveTab("orders")}>
                    View All Orders
                  </Button>
                </CardHeader>
                <CardContent>
                  {bookings.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                      No bookings yet. New customer pickups will appear here in real time.
                    </div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Booking ID</TableHead>
                          <TableHead>Customer</TableHead>
                          <TableHead>Services</TableHead>
                          <TableHead>Stage</TableHead>
                          <TableHead>Payment</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {bookings.slice(0, 6).map((b) => (
                          <TableRow key={b.booking_id}>
                            <TableCell className="font-mono text-xs font-semibold">
                              {b.booking_id}
                            </TableCell>
                            <TableCell>
                              <div className="font-medium">{b.customer_name}</div>
                              <div className="text-xs text-muted-foreground font-mono">
                                {b.mobile}
                              </div>
                            </TableCell>
                            <TableCell className="text-sm">{b.service_summary}</TableCell>
                            <TableCell>
                              <OrderStatusBadge status={b.status} />
                            </TableCell>
                            <TableCell>
                              <PaymentStatusBadge status={b.payment_status} />
                            </TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">
                              {formatCurrency(b.total_amount)}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => openManageDialog(b)}
                              >
                                Manage
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </>
          )}

          {/* ==================== TAB 2: ORDERS & BOOKINGS ==================== */}
          {activeTab === "orders" && (
            <Card>
              <CardHeader className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <CardTitle>Orders &amp; Bookings</CardTitle>
                    <CardDescription>
                      {bookings.length} matching booking{bookings.length === 1 ? "" : "s"} found.
                    </CardDescription>
                  </div>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void fetchBookings();
                  }}
                  className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3"
                >
                  <div className="relative lg:col-span-2">
                    <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="Search Booking ID, name, mobile, service..."
                      className="pl-9"
                    />
                  </div>
                  <NativeSelect
                    value={orderStatusFilter}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOrderStatusFilter(val);
                      void fetchBookings({ status: val });
                    }}
                  >
                    <option value="">All Statuses</option>
                    <option value="__processing__">Active Processing (4 stages)</option>
                    {ALL_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </NativeSelect>
                  <NativeSelect
                    value={orderPaymentFilter}
                    onChange={(e) => {
                      const val = e.target.value;
                      setOrderPaymentFilter(val);
                      void fetchBookings({ payment_status: val });
                    }}
                  >
                    <option value="">All Payments</option>
                    <option value="Unpaid">Unpaid</option>
                    <option value="Paid">Paid</option>
                    <option value="Refunded">Refunded</option>
                  </NativeSelect>
                  <div className="flex gap-2">
                    <Input
                      type="date"
                      value={orderDateFilter}
                      onChange={(e) => {
                        const val = e.target.value;
                        setOrderDateFilter(val);
                        void fetchBookings({ pickup_date: val });
                      }}
                    />
                    <Button type="submit" variant="default" size="icon" title="Search">
                      <Search className="size-4" />
                    </Button>
                  </div>
                </form>
                {(orderSearch || orderStatusFilter || orderPaymentFilter || orderDateFilter) && (
                  <div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        setOrderSearch("");
                        setOrderStatusFilter("");
                        setOrderPaymentFilter("");
                        setOrderDateFilter("");
                        void fetchBookings({
                          q: "",
                          status: "",
                          payment_status: "",
                          pickup_date: "",
                        });
                      }}
                    >
                      <X className="size-3.5" />
                      Clear Filters
                    </Button>
                  </div>
                )}
              </CardHeader>
              <CardContent>
                {loadingOrders ? (
                  <div className="py-12 text-center text-sm text-muted-foreground">
                    Refreshing bookings...
                  </div>
                ) : bookings.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                    No bookings match the current filters.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Booking ID</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Services &amp; Pickup</TableHead>
                        <TableHead>Stage</TableHead>
                        <TableHead>Payment</TableHead>
                        <TableHead>Valet</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {bookings.map((b) => (
                        <TableRow key={b.booking_id}>
                          <TableCell>
                            <div className="font-mono text-xs font-semibold">{b.booking_id}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {formatShortDate(b.created_at)}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="font-medium">{b.customer_name}</div>
                            <div className="text-xs text-muted-foreground font-mono">
                              {b.mobile}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="text-sm">{b.service_summary}</div>
                            <div className="text-xs text-muted-foreground">
                              {b.pickup_date} • {b.pickup_time}
                            </div>
                          </TableCell>
                          <TableCell>
                            <OrderStatusBadge status={b.status} />
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              <PaymentStatusBadge status={b.payment_status} />
                              <div className="text-[11px] text-muted-foreground">
                                {b.payment_method}
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs">
                            {b.assigned_staff || (
                              <span className="text-muted-foreground italic">Unassigned</span>
                            )}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatCurrency(b.total_amount)}
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              {b.status === "Booking Received" && (
                                <Button
                                  variant="aqua"
                                  size="sm"
                                  onClick={() => handleQuickBookingAction(b.booking_id, "accept")}
                                >
                                  <Check className="size-3.5" />
                                  Accept
                                </Button>
                              )}
                              {(b.status === "Booking Received" ||
                                b.status === "Pickup Scheduled") && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  className="text-destructive hover:border-destructive/50"
                                  onClick={() => handleQuickBookingAction(b.booking_id, "reject")}
                                >
                                  Reject
                                </Button>
                              )}
                              <Button
                                variant="default"
                                size="sm"
                                onClick={() => openManageDialog(b)}
                              >
                                Manage
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          )}

          {/* ==================== TAB 3: PAYMENTS & INVOICES ==================== */}
          {activeTab === "payments" && (
            <div className="space-y-6">
              {isAdminOrAbove ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Record / Update Payment</CardTitle>
                    <CardDescription>
                      Manually reconcile UPI, QR Code, Cash on Delivery, or gateway settlements.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form
                      onSubmit={handleRecordPayment}
                      className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 items-end"
                    >
                      <div className="space-y-1.5">
                        <Label htmlFor="pay-booking">Booking ID</Label>
                        <NativeSelect
                          id="pay-booking"
                          value={payForm.booking_id}
                          onChange={(e) =>
                            setPayForm((p) => ({ ...p, booking_id: e.target.value }))
                          }
                          required
                        >
                          <option value="">Select booking...</option>
                          {bookings.map((b) => (
                            <option key={b.booking_id} value={b.booking_id}>
                              {b.booking_id} — {b.customer_name} ({formatCurrencyCompact(b.total_amount)})
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pay-method">Payment Method</Label>
                        <NativeSelect
                          id="pay-method"
                          value={payForm.payment_method}
                          onChange={(e) =>
                            setPayForm((p) => ({ ...p, payment_method: e.target.value }))
                          }
                        >
                          {PAYMENT_METHODS.map((pm) => (
                            <option key={pm} value={pm}>
                              {pm}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pay-status">Status</Label>
                        <NativeSelect
                          id="pay-status"
                          value={payForm.payment_status}
                          onChange={(e) =>
                            setPayForm((p) => ({ ...p, payment_status: e.target.value }))
                          }
                        >
                          <option value="Paid">Paid</option>
                          <option value="Unpaid">Unpaid</option>
                          <option value="Refunded">Refunded</option>
                        </NativeSelect>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="pay-ref">Transaction Ref (Optional)</Label>
                        <Input
                          id="pay-ref"
                          value={payForm.transaction_ref}
                          onChange={(e) =>
                            setPayForm((p) => ({ ...p, transaction_ref: e.target.value }))
                          }
                          placeholder="Auto-generated if blank"
                          className="font-mono"
                        />
                      </div>
                      <Button type="submit" variant="aqua" disabled={recordingPayment}>
                        {recordingPayment ? "Recording..." : "Record Payment"}
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              ) : (
                <Card className="border-[#b89758]/40 bg-[#ebd3a2]/35 dark:bg-[#3a2f1a]/60 shadow-none">
                  <CardContent className="p-4 text-sm text-[#051230] dark:text-[#ebd3a2]">
                    Read-only view for <span className="font-mono font-semibold">STAFF</span> role.
                    Recording manual payments requires ADMIN or SUPER_ADMIN access.
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader>
                  <CardTitle>Transaction History</CardTitle>
                  <CardDescription>
                    {transactions.length} payment record{transactions.length === 1 ? "" : "s"}.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {transactions.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                      No payment transactions recorded yet.
                    </div>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Transaction Ref</TableHead>
                          <TableHead>Booking ID</TableHead>
                          <TableHead>Customer</TableHead>
                          <TableHead>Method</TableHead>
                          <TableHead>Gateway</TableHead>
                          <TableHead className="text-right">Amount</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Timestamp</TableHead>
                          <TableHead className="text-right">Invoice</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {transactions.map((txn) => (
                          <TableRow key={txn.id}>
                            <TableCell className="font-mono text-xs">{txn.transaction_ref}</TableCell>
                            <TableCell className="font-mono text-xs font-semibold">
                              {txn.booking_id}
                            </TableCell>
                            <TableCell>
                              <div className="font-medium">{txn.customer_name}</div>
                              <div className="text-xs text-muted-foreground font-mono">
                                {txn.mobile}
                              </div>
                            </TableCell>
                            <TableCell>{txn.payment_method}</TableCell>
                            <TableCell className="font-mono text-xs text-muted-foreground">
                              {txn.gateway}
                            </TableCell>
                            <TableCell className="text-right font-semibold tabular-nums">
                              {formatCurrency(txn.amount)}
                            </TableCell>
                            <TableCell>
                              <PaymentStatusBadge status={txn.status} />
                            </TableCell>
                            <TableCell className="text-xs text-muted-foreground">
                              {formatDateTime(txn.paid_at || txn.created_at)}
                            </TableCell>
                            <TableCell className="text-right">
                              <Button variant="outline" size="sm" asChild>
                                <a
                                  href={`/invoice/${encodeURIComponent(txn.booking_id)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  <FileText className="size-3.5" />
                                  Invoice
                                </a>
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* ==================== TAB 4: ANALYTICS ==================== */}
          {activeTab === "analytics" && (
            <div className="space-y-6">
              <div className="grid md:grid-cols-3 gap-4">
                <Card className="shadow-none">
                  <CardContent className="p-5">
                    <div className="text-xs font-semibold text-muted-foreground">
                      Total active revenue
                    </div>
                    <div className="font-display text-3xl font-semibold tabular-nums mt-1">
                      {formatCurrency(metrics.total_revenue)}
                    </div>
                  </CardContent>
                </Card>
                <Card className="shadow-none">
                  <CardContent className="p-5">
                    <div className="text-xs font-semibold text-muted-foreground">
                      Collected (paid)
                    </div>
                    <div className="font-display text-3xl font-semibold tabular-nums text-[#112f2c] dark:text-[#b4cdc2] mt-1">
                      {formatCurrency(metrics.paid_revenue)}
                    </div>
                  </CardContent>
                </Card>
                <Card className="shadow-none">
                  <CardContent className="p-5">
                    <div className="text-xs font-semibold text-muted-foreground">
                      Pending receivables
                    </div>
                    <div className="font-display text-3xl font-semibold tabular-nums text-[#762c19] dark:text-[#ebd3a2] mt-1">
                      {formatCurrency(metrics.pending_revenue)}
                    </div>
                  </CardContent>
                </Card>
              </div>

              <Card>
                <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
                  <div>
                    <CardTitle>Paid vs pending collection</CardTitle>
                    <CardDescription>
                      Percentage of non-cancelled booking revenue already settled.
                    </CardDescription>
                  </div>
                  <Badge variant={paidPercent >= 80 ? "success" : "aqua"} className="font-mono tabular-nums">
                    {paidPercent}% collected
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full bg-[#006d7a] dark:bg-[#0093a5] transition-all duration-300"
                      style={{ width: `${paidPercent}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground font-mono tabular-nums">
                    <span>Paid: {formatCurrency(metrics.paid_revenue)}</span>
                    <span>Pending: {formatCurrency(metrics.pending_revenue)}</span>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex-row items-center justify-between gap-4 space-y-0">
                  <div>
                    <CardTitle>7-Day Revenue Bar Chart</CardTitle>
                    <CardDescription>Daily revenue performance across all services.</CardDescription>
                  </div>
                  {isAdminOrAbove && (
                    <Button variant="aqua" size="sm" asChild>
                      <a href="/api/admin/reports/export" download="dry_wash_operations_report.csv">
                        <Download className="size-3.5" />
                        Export CSV
                      </a>
                    </Button>
                  )}
                </CardHeader>
                <CardContent>
                  <RevenueBarChart data={overview?.daily_revenue || []} height={300} />
                </CardContent>
              </Card>

              <div className="grid lg:grid-cols-2 gap-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Revenue by Payment Method</CardTitle>
                    <CardDescription>Active booking totals grouped by channel.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {(overview?.revenue_by_payment_method || []).length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                        No payment channel data yet.
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Payment Method</TableHead>
                            <TableHead className="text-right">Revenue</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(overview?.revenue_by_payment_method || []).map((row) => (
                            <TableRow key={row.method}>
                              <TableCell className="font-medium">{row.method}</TableCell>
                              <TableCell className="text-right font-semibold tabular-nums">
                                {formatCurrency(row.revenue)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>Revenue by Service</CardTitle>
                    <CardDescription>Top-performing laundry &amp; care offerings.</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {(overview?.revenue_by_service || []).length === 0 ? (
                      <div className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                        No service sales data yet.
                      </div>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Service</TableHead>
                            <TableHead className="text-right">Units</TableHead>
                            <TableHead className="text-right">Revenue</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {(overview?.revenue_by_service || []).map((row) => (
                            <TableRow key={row.service_name}>
                              <TableCell className="font-medium">{row.service_name}</TableCell>
                              <TableCell className="text-right tabular-nums">
                                {row.total_units}
                              </TableCell>
                              <TableCell className="text-right font-semibold tabular-nums">
                                {formatCurrency(row.revenue)}
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* ==================== TAB 5: CUSTOMERS ==================== */}
          {activeTab === "customers" && (
            <Card>
              <CardHeader className="flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <CardTitle>Customers</CardTitle>
                  <CardDescription>
                    {customers.length} customer profile{customers.length === 1 ? "" : "s"} in the
                    DRY WASH directory.
                  </CardDescription>
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void fetchCustomers();
                  }}
                  className="flex gap-2 w-full sm:w-auto"
                >
                  <div className="relative flex-1 sm:w-72">
                    <Search className="size-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      value={customerSearch}
                      onChange={(e) => setCustomerSearch(e.target.value)}
                      placeholder="Search name, mobile, email..."
                      className="pl-9"
                    />
                  </div>
                  <Button type="submit" variant="default">
                    Search
                  </Button>
                </form>
              </CardHeader>
              <CardContent>
                {customers.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                    No customers found.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>UID</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Contact</TableHead>
                        <TableHead className="text-right">Orders</TableHead>
                        <TableHead className="text-right">Total Spent</TableHead>
                        <TableHead>Last Order</TableHead>
                        <TableHead className="text-right">History</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {customers.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell className="font-mono text-xs">{c.customer_uid}</TableCell>
                          <TableCell className="font-medium">{c.name}</TableCell>
                          <TableCell>
                            <div className="text-xs font-mono">{c.mobile}</div>
                            <div className="text-xs text-muted-foreground">{c.email}</div>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">{c.order_count}</TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {formatCurrency(c.total_spent)}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {formatShortDate(c.last_order_at)}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => void openCustomerHistory(c)}
                            >
                              Order History
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          )}

          {/* ==================== TAB 6: SERVICES & PRICING ==================== */}
          {activeTab === "services" && (
            <div className="space-y-6">
              {isAdminOrAbove && (
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Plus className="size-4 text-[#006d7a] dark:text-[#b5d1cc]" />
                      Add New Service
                    </CardTitle>
                    <CardDescription>
                      Publish a new service card and tariff directly to the storefront catalog.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleAddService} className="space-y-4">
                      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="space-y-1.5">
                          <Label htmlFor="svc-name">Service Name</Label>
                          <Input
                            id="svc-name"
                            value={newService.name}
                            onChange={(e) =>
                              setNewService((s) => ({ ...s, name: e.target.value }))
                            }
                            placeholder="e.g. Silk Saree Polish"
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="svc-cat">Category</Label>
                          <Input
                            id="svc-cat"
                            value={newService.category}
                            onChange={(e) =>
                              setNewService((s) => ({ ...s, category: e.target.value }))
                            }
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="svc-unit">Unit</Label>
                          <Input
                            id="svc-unit"
                            value={newService.unit}
                            onChange={(e) =>
                              setNewService((s) => ({ ...s, unit: e.target.value }))
                            }
                            placeholder="per piece / per kg"
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="svc-price">Price (₹)</Label>
                          <Input
                            id="svc-price"
                            type="number"
                            min="1"
                            step="0.01"
                            value={newService.price}
                            onChange={(e) =>
                              setNewService((s) => ({ ...s, price: e.target.value }))
                            }
                            placeholder="249"
                            className="tabular-nums"
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="svc-turn">Turnaround</Label>
                          <Input
                            id="svc-turn"
                            value={newService.turnaround}
                            onChange={(e) =>
                              setNewService((s) => ({ ...s, turnaround: e.target.value }))
                            }
                            placeholder="48 Hours"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="svc-badge">Badge (Optional)</Label>
                          <Input
                            id="svc-badge"
                            value={newService.badge}
                            onChange={(e) =>
                              setNewService((s) => ({ ...s, badge: e.target.value }))
                            }
                            placeholder="New / Signature"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="svc-img">Service Photo</Label>
                          <NativeSelect
                            id="svc-img"
                            value={newService.image_url}
                            onChange={(e) =>
                              setNewService((s) => ({ ...s, image_url: e.target.value }))
                            }
                          >
                            {IMAGE_PRESETS.map((p) => (
                              <option key={p.value} value={p.value}>
                                {p.label}
                              </option>
                            ))}
                          </NativeSelect>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="svc-tag">Short Tagline</Label>
                          <Input
                            id="svc-tag"
                            value={newService.tagline}
                            onChange={(e) =>
                              setNewService((s) => ({ ...s, tagline: e.target.value }))
                            }
                            placeholder="Crisp one-line highlight"
                          />
                        </div>
                      </div>
                      <Button type="submit" variant="aqua" disabled={addingService}>
                        <Plus className="size-4" />
                        {addingService ? "Adding..." : "Add Service"}
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader>
                  <CardTitle>Existing Services &amp; Tariffs</CardTitle>
                  <CardDescription>
                    Edit unit, price, turnaround, or toggle visibility directly inline.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Service</TableHead>
                        <TableHead>Unit</TableHead>
                        <TableHead>Price (₹)</TableHead>
                        <TableHead>Turnaround</TableHead>
                        <TableHead>Active</TableHead>
                        {isAdminOrAbove && <TableHead className="text-right">Actions</TableHead>}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {services.map((svc) => {
                        const draft = serviceDrafts[svc.id] ?? {
                          unit: svc.unit,
                          price: String(svc.price),
                          turnaround: svc.turnaround,
                          is_active: Boolean(svc.is_active),
                        };
                        return (
                          <TableRow key={svc.id}>
                            <TableCell>
                              <div className="flex items-center gap-3 min-w-[200px]">
                                <img
                                  src={resolveServiceImage(svc.slug, svc.image_url)}
                                  alt={svc.name}
                                  className="size-10 rounded-lg object-cover border border-border shrink-0"
                                />
                                <div>
                                  <div className="font-semibold">{svc.name}</div>
                                  <div className="text-xs text-muted-foreground">
                                    {svc.category}
                                  </div>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Input
                                value={draft.unit}
                                disabled={!isAdminOrAbove}
                                onChange={(e) =>
                                  setServiceDrafts((prev) => ({
                                    ...prev,
                                    [svc.id]: { ...draft, unit: e.target.value },
                                  }))
                                }
                                className="h-8.5 w-28 text-xs"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                type="number"
                                min="1"
                                step="0.01"
                                value={draft.price}
                                disabled={!isAdminOrAbove}
                                onChange={(e) =>
                                  setServiceDrafts((prev) => ({
                                    ...prev,
                                    [svc.id]: { ...draft, price: e.target.value },
                                  }))
                                }
                                className="h-8.5 w-24 text-xs tabular-nums"
                              />
                            </TableCell>
                            <TableCell>
                              <Input
                                value={draft.turnaround}
                                disabled={!isAdminOrAbove}
                                onChange={(e) =>
                                  setServiceDrafts((prev) => ({
                                    ...prev,
                                    [svc.id]: { ...draft, turnaround: e.target.value },
                                  }))
                                }
                                className="h-8.5 w-28 text-xs"
                              />
                            </TableCell>
                            <TableCell>
                              <Switch
                                checked={draft.is_active}
                                disabled={!isAdminOrAbove}
                                onCheckedChange={(checked) =>
                                  setServiceDrafts((prev) => ({
                                    ...prev,
                                    [svc.id]: { ...draft, is_active: checked },
                                  }))
                                }
                                aria-label={`Toggle ${svc.name} active state`}
                              />
                            </TableCell>
                            {isAdminOrAbove && (
                              <TableCell className="text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <Button
                                    variant="aqua"
                                    size="sm"
                                    disabled={savingServiceId === svc.id}
                                    onClick={() => void handleSaveService(svc.id)}
                                  >
                                    <Save className="size-3.5" />
                                    {savingServiceId === svc.id ? "Saving..." : "Save"}
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="text-destructive hover:bg-destructive/10"
                                    onClick={() => setDeleteTarget(svc)}
                                    aria-label={`Delete ${svc.name}`}
                                  >
                                    <Trash2 className="size-4" />
                                  </Button>
                                </div>
                              </TableCell>
                            )}
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </div>
          )}

          {/* ==================== TAB 7: STAFF & PERMISSIONS ==================== */}
          {activeTab === "staff" && (
            <div className="space-y-6">
              {!isAdminOrAbove ? (
                <Card>
                  <CardContent className="p-8 text-center space-y-2">
                    <Shield className="size-8 text-muted-foreground mx-auto" />
                    <CardTitle>Restricted to Admin &amp; Super Admin</CardTitle>
                    <CardDescription>
                      Your current role (<span className="font-mono">{adminRole}</span>) cannot view
                      or manage staff permissions.
                    </CardDescription>
                  </CardContent>
                </Card>
              ) : (
                <>
                  {isSuperAdmin && (
                    <Card>
                      <CardHeader>
                        <CardTitle>Create Staff / Admin Account</CardTitle>
                        <CardDescription>
                          Only <span className="font-mono">SUPER_ADMIN</span> may provision new{" "}
                          <span className="font-mono">STAFF</span> or{" "}
                          <span className="font-mono">ADMIN</span> accounts.
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <form
                          onSubmit={handleAddStaff}
                          className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 items-end"
                        >
                          <div className="space-y-1.5">
                            <Label htmlFor="stf-name">Full Name</Label>
                            <Input
                              id="stf-name"
                              value={newStaff.name}
                              onChange={(e) =>
                                setNewStaff((s) => ({ ...s, name: e.target.value }))
                              }
                              required
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="stf-email">Email</Label>
                            <Input
                              id="stf-email"
                              type="email"
                              value={newStaff.email}
                              onChange={(e) =>
                                setNewStaff((s) => ({ ...s, email: e.target.value }))
                              }
                              required
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="stf-mobile">Mobile</Label>
                            <Input
                              id="stf-mobile"
                              type="tel"
                              value={newStaff.mobile}
                              onChange={(e) =>
                                setNewStaff((s) => ({ ...s, mobile: e.target.value }))
                              }
                              required
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="stf-role">Role</Label>
                            <NativeSelect
                              id="stf-role"
                              value={newStaff.role}
                              onChange={(e) =>
                                setNewStaff((s) => ({ ...s, role: e.target.value }))
                              }
                            >
                              <option value="STAFF">STAFF</option>
                              <option value="ADMIN">ADMIN</option>
                            </NativeSelect>
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="stf-dept">Department</Label>
                            <Input
                              id="stf-dept"
                              value={newStaff.department}
                              onChange={(e) =>
                                setNewStaff((s) => ({ ...s, department: e.target.value }))
                              }
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="stf-pw">Initial Password</Label>
                            <Input
                              id="stf-pw"
                              type="password"
                              value={newStaff.password}
                              onChange={(e) =>
                                setNewStaff((s) => ({ ...s, password: e.target.value }))
                              }
                              placeholder="Min 8 chars, letters + numbers"
                              required
                            />
                          </div>
                          <div className="sm:col-span-2 lg:col-span-3">
                            <Button type="submit" variant="aqua" disabled={addingStaff}>
                              <Plus className="size-4" />
                              {addingStaff ? "Creating..." : "Create Account"}
                            </Button>
                          </div>
                        </form>
                      </CardContent>
                    </Card>
                  )}

                  <Card>
                    <CardHeader>
                      <CardTitle>Staff Directory</CardTitle>
                      <CardDescription>
                        Active team members with access to DRY WASH operations.
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>UID</TableHead>
                            <TableHead>Member</TableHead>
                            <TableHead>Role</TableHead>
                            <TableHead>Department</TableHead>
                            <TableHead>Active</TableHead>
                            {isSuperAdmin && <TableHead className="text-right">Action</TableHead>}
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {staff.map((m) => {
                            const isOwner = m.role === "SUPER_ADMIN";
                            const draft = staffDrafts[m.id] ?? {
                              role: m.role,
                              department: m.department || "Pickup & Delivery",
                              is_active: Boolean(m.is_active),
                            };
                            return (
                              <TableRow key={m.id}>
                                <TableCell className="font-mono text-xs">
                                  {m.staff_uid || m.unique_uid}
                                </TableCell>
                                <TableCell>
                                  <div className="font-semibold">{m.name}</div>
                                  <div className="text-xs text-muted-foreground">
                                    {m.email} • {m.mobile}
                                  </div>
                                </TableCell>
                                <TableCell>
                                  {isOwner || !isSuperAdmin ? (
                                    <Badge variant={isOwner ? "default" : "aqua"}>{m.role}</Badge>
                                  ) : (
                                    <NativeSelect
                                      value={draft.role}
                                      onChange={(e) =>
                                        setStaffDrafts((prev) => ({
                                          ...prev,
                                          [m.id]: { ...draft, role: e.target.value },
                                        }))
                                      }
                                      className="h-8.5 w-28 text-xs"
                                    >
                                      <option value="STAFF">STAFF</option>
                                      <option value="ADMIN">ADMIN</option>
                                    </NativeSelect>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {isOwner || !isSuperAdmin ? (
                                    <span className="text-sm text-muted-foreground">
                                      {m.department || "Proprietor"}
                                    </span>
                                  ) : (
                                    <Input
                                      value={draft.department}
                                      onChange={(e) =>
                                        setStaffDrafts((prev) => ({
                                          ...prev,
                                          [m.id]: { ...draft, department: e.target.value },
                                        }))
                                      }
                                      className="h-8.5 w-40 text-xs"
                                    />
                                  )}
                                </TableCell>
                                <TableCell>
                                  {isOwner || !isSuperAdmin ? (
                                    <Badge variant={m.is_active ? "success" : "destructive"}>
                                      {m.is_active ? "Active" : "Disabled"}
                                    </Badge>
                                  ) : (
                                    <Switch
                                      checked={draft.is_active}
                                      onCheckedChange={(checked) =>
                                        setStaffDrafts((prev) => ({
                                          ...prev,
                                          [m.id]: { ...draft, is_active: checked },
                                        }))
                                      }
                                    />
                                  )}
                                </TableCell>
                                {isSuperAdmin && (
                                  <TableCell className="text-right">
                                    {isOwner ? (
                                      <Badge variant="outline">Protected Owner</Badge>
                                    ) : (
                                      <Button
                                        variant="aqua"
                                        size="sm"
                                        disabled={savingStaffId === m.id}
                                        onClick={() => void handleSaveStaff(m.id)}
                                      >
                                        <Save className="size-3.5" />
                                        Save
                                      </Button>
                                    )}
                                  </TableCell>
                                )}
                              </TableRow>
                            );
                          })}
                        </TableBody>
                      </Table>
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          )}

          {/* ==================== TAB 8: BUSINESS SETTINGS ==================== */}
          {activeTab === "settings" && (
            <div className="space-y-6">
              {!isAdminOrAbove ? (
                <Card>
                  <CardContent className="p-8 text-center space-y-2">
                    <Shield className="size-8 text-muted-foreground mx-auto" />
                    <CardTitle>Restricted to Admin &amp; Super Admin</CardTitle>
                    <CardDescription>
                      Business configuration is visible only to ADMIN and SUPER_ADMIN accounts.
                    </CardDescription>
                  </CardContent>
                </Card>
              ) : (
                <>
                  <Card>
                    <CardHeader>
                      <CardTitle>External Provider Status</CardTitle>
                      <CardDescription>
                        Live environment integration checks (secrets are never exposed).
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="grid sm:grid-cols-3 gap-4">
                      {[
                        {
                          label: "SMTP Email Dispatch",
                          configured: providers.smtp_configured,
                          fallback: "In-app notifications only",
                        },
                        {
                          label: "WhatsApp Cloud API",
                          configured: providers.whatsapp_api_configured,
                          fallback: "Direct wa.me links active",
                        },
                        {
                          label: "Payment Gateway Live Keys",
                          configured: providers.gateway_live_key_configured,
                          fallback: "Test/UPI mode active",
                        },
                      ].map((p) => (
                        <div
                          key={p.label}
                          className="rounded-xl border border-border bg-muted/40 p-4 space-y-2"
                        >
                          <div className="text-sm font-semibold">{p.label}</div>
                          <Badge variant={p.configured ? "success" : "warning"}>
                            {p.configured ? "Configured" : "Not Configured"}
                          </Badge>
                          <div className="text-xs text-muted-foreground">
                            {p.configured ? "Connected via server env vars." : p.fallback}
                          </div>
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Official Business Configuration</CardTitle>
                      <CardDescription>
                        {isSuperAdmin
                          ? "Updates reflect immediately across invoices, meta endpoints, and the storefront."
                          : "Read-only view. Only SUPER_ADMIN can edit business settings."}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <form onSubmit={handleSaveSettings} className="space-y-4">
                        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          <div className="space-y-1.5">
                            <Label htmlFor="set-hours">Operating Hours</Label>
                            <Input
                              id="set-hours"
                              value={settingsForm.operating_hours}
                              disabled={!isSuperAdmin}
                              onChange={(e) =>
                                setSettingsForm((s) => ({ ...s, operating_hours: e.target.value }))
                              }
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="set-tax">GST / Tax Rate (%)</Label>
                            <Input
                              id="set-tax"
                              type="number"
                              step="0.1"
                              min="0"
                              value={settingsForm.tax_rate_percent}
                              disabled={!isSuperAdmin}
                              onChange={(e) =>
                                setSettingsForm((s) => ({ ...s, tax_rate_percent: e.target.value }))
                              }
                              className="tabular-nums"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="set-upi">UPI VPA</Label>
                            <Input
                              id="set-upi"
                              value={settingsForm.upi_vpa}
                              disabled={!isSuperAdmin}
                              onChange={(e) =>
                                setSettingsForm((s) => ({ ...s, upi_vpa: e.target.value }))
                              }
                              className="font-mono"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="set-phone">Business Phone</Label>
                            <Input
                              id="set-phone"
                              value={settingsForm.business_phone}
                              disabled={!isSuperAdmin}
                              onChange={(e) =>
                                setSettingsForm((s) => ({ ...s, business_phone: e.target.value }))
                              }
                              className="font-mono"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label htmlFor="set-email">Business Email</Label>
                            <Input
                              id="set-email"
                              type="email"
                              value={settingsForm.business_email}
                              disabled={!isSuperAdmin}
                              onChange={(e) =>
                                setSettingsForm((s) => ({ ...s, business_email: e.target.value }))
                              }
                            />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="set-address">Store Address</Label>
                          <Textarea
                            id="set-address"
                            value={settingsForm.business_address}
                            disabled={!isSuperAdmin}
                            onChange={(e) =>
                              setSettingsForm((s) => ({ ...s, business_address: e.target.value }))
                            }
                          />
                        </div>
                        {settingsMap.google_maps_url && (
                          <div className="text-xs text-muted-foreground flex items-center gap-2">
                            <span>Google Maps Link:</span>
                            <a
                              href={settingsMap.google_maps_url}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[#006d7a] dark:text-[#97acc8] hover:underline inline-flex items-center gap-1"
                            >
                              Open Directions <ExternalLink className="size-3" />
                            </a>
                          </div>
                        )}
                        {isSuperAdmin && (
                          <Button type="submit" variant="aqua" disabled={savingSettings}>
                            <Save className="size-4" />
                            {savingSettings ? "Saving..." : "Save Settings"}
                          </Button>
                        )}
                      </form>
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          )}

          {/* ==================== TAB 9: COUPONS ==================== */}
          {activeTab === "coupons" && (
            <div className="space-y-6">
              {!isAdminOrAbove ? (
                <Card>
                  <CardContent className="p-8 text-center space-y-2">
                    <Shield className="size-8 text-muted-foreground mx-auto" />
                    <CardTitle>Restricted to Admin &amp; Super Admin</CardTitle>
                    <CardDescription>
                      Coupon management requires ADMIN or SUPER_ADMIN permissions.
                    </CardDescription>
                  </CardContent>
                </Card>
              ) : (
                <>
                  <Card>
                    <CardHeader>
                      <CardTitle>Create Promotional Coupon</CardTitle>
                      <CardDescription>
                        Codes must be alphanumeric (minimum 3 characters).
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <form
                        onSubmit={handleCreateCoupon}
                        className="grid sm:grid-cols-2 lg:grid-cols-6 gap-4 items-end"
                      >
                        <div className="space-y-1.5">
                          <Label htmlFor="cpn-code">Code</Label>
                          <Input
                            id="cpn-code"
                            value={newCoupon.code}
                            onChange={(e) =>
                              setNewCoupon((c) => ({
                                ...c,
                                code: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""),
                              }))
                            }
                            placeholder="CLEAN10"
                            className="font-mono"
                            required
                          />
                        </div>
                        <div className="space-y-1.5 lg:col-span-2">
                          <Label htmlFor="cpn-title">Title / Description</Label>
                          <Input
                            id="cpn-title"
                            value={newCoupon.title}
                            onChange={(e) =>
                              setNewCoupon((c) => ({ ...c, title: e.target.value }))
                            }
                            placeholder="10% Festive Garment Offer"
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="cpn-type">Type</Label>
                          <NativeSelect
                            id="cpn-type"
                            value={newCoupon.discount_type}
                            onChange={(e) =>
                              setNewCoupon((c) => ({ ...c, discount_type: e.target.value }))
                            }
                          >
                            <option value="percent">Percent (%)</option>
                            <option value="fixed">Fixed (₹)</option>
                          </NativeSelect>
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="cpn-val">Value</Label>
                          <Input
                            id="cpn-val"
                            type="number"
                            min="1"
                            step="0.01"
                            value={newCoupon.discount_value}
                            onChange={(e) =>
                              setNewCoupon((c) => ({ ...c, discount_value: e.target.value }))
                            }
                            className="tabular-nums"
                            required
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="cpn-min">Min Order (₹)</Label>
                          <Input
                            id="cpn-min"
                            type="number"
                            min="0"
                            value={newCoupon.min_order_amount}
                            onChange={(e) =>
                              setNewCoupon((c) => ({ ...c, min_order_amount: e.target.value }))
                            }
                            className="tabular-nums"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="cpn-max">Max Discount (₹)</Label>
                          <Input
                            id="cpn-max"
                            type="number"
                            min="0"
                            value={newCoupon.max_discount}
                            onChange={(e) =>
                              setNewCoupon((c) => ({ ...c, max_discount: e.target.value }))
                            }
                            className="tabular-nums"
                          />
                        </div>
                        <div className="sm:col-span-2 lg:col-span-5">
                          <Button type="submit" variant="aqua" disabled={addingCoupon}>
                            <Plus className="size-4" />
                            {addingCoupon ? "Creating..." : "Create Coupon"}
                          </Button>
                        </div>
                      </form>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Active &amp; Archived Coupons</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Code</TableHead>
                            <TableHead>Title</TableHead>
                            <TableHead>Discount</TableHead>
                            <TableHead className="text-right">Min Order</TableHead>
                            <TableHead className="text-right">Max Cap</TableHead>
                            <TableHead className="text-right">Active</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {coupons.map((cpn) => (
                            <TableRow key={cpn.id}>
                              <TableCell>
                                <Badge variant="aqua" className="font-mono">
                                  {cpn.code}
                                </Badge>
                              </TableCell>
                              <TableCell className="font-medium">{cpn.title}</TableCell>
                              <TableCell className="tabular-nums">
                                {cpn.discount_type === "percent"
                                  ? `${cpn.discount_value}%`
                                  : formatCurrencyCompact(cpn.discount_value)}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">
                                {formatCurrencyCompact(cpn.min_order_amount)}
                              </TableCell>
                              <TableCell className="text-right tabular-nums">
                                {cpn.max_discount > 0
                                  ? formatCurrencyCompact(cpn.max_discount)
                                  : "—"}
                              </TableCell>
                              <TableCell className="text-right">
                                <Switch
                                  checked={Boolean(cpn.is_active)}
                                  onCheckedChange={() => void handleToggleCoupon(cpn)}
                                  aria-label={`Toggle coupon ${cpn.code}`}
                                />
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </CardContent>
                  </Card>
                </>
              )}
            </div>
          )}

          {/* ==================== TAB 10: INBOX ==================== */}
          {activeTab === "inbox" && (
            <Card>
              <CardHeader>
                <CardTitle>Contact Inbox</CardTitle>
                <CardDescription>
                  {messages.length} inquiry message{messages.length === 1 ? "" : "s"} received.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {messages.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border p-10 text-center text-sm text-muted-foreground">
                    Inbox is clear. Messages submitted via /contact will appear here.
                  </div>
                ) : (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Sender</TableHead>
                        <TableHead>Subject &amp; Message</TableHead>
                        <TableHead>Received</TableHead>
                        <TableHead className="text-right">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {messages.map((m) => (
                        <TableRow key={m.id}>
                          <TableCell className="align-top">
                            <div className="font-semibold">{m.name}</div>
                            <div className="text-xs text-muted-foreground">{m.email}</div>
                            {m.mobile && (
                              <div className="text-xs font-mono text-muted-foreground">
                                {m.mobile}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="max-w-md align-top">
                            <div className="font-medium text-sm">{m.subject}</div>
                            <p className="text-xs text-muted-foreground mt-1 whitespace-pre-wrap leading-relaxed">
                              {m.message}
                            </p>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground align-top whitespace-nowrap">
                            {formatDateTime(m.created_at)}
                          </TableCell>
                          <TableCell className="text-right align-top">
                            <NativeSelect
                              value={m.status}
                              onChange={(e) => void handleMessageStatus(m.id, e.target.value)}
                              className="h-8.5 w-32 text-xs ml-auto"
                            >
                              <option value="New">New</option>
                              <option value="Reviewed">Reviewed</option>
                              <option value="Resolved">Resolved</option>
                            </NativeSelect>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          )}
        </main>
      </div>

      {/* ==================== MANAGE BOOKING DIALOG ==================== */}
      <Dialog
        open={Boolean(selectedBooking)}
        onOpenChange={(open) => !open && setSelectedBooking(null)}
      >
        <DialogContent className="max-w-3xl">
          {selectedBooking && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  <DialogTitle className="font-mono">{selectedBooking.booking_id}</DialogTitle>
                  <OrderStatusBadge status={selectedBooking.status} />
                  <PaymentStatusBadge status={selectedBooking.payment_status} />
                </div>
                <DialogDescription>
                  {selectedBooking.customer_name} • {selectedBooking.mobile} •{" "}
                  {selectedBooking.email}
                </DialogDescription>
              </DialogHeader>

              <div className="grid sm:grid-cols-2 gap-3 text-xs bg-muted/50 border border-border rounded-xl p-4">
                <div>
                  <span className="font-semibold text-foreground block">Pickup Address</span>
                  <span className="text-muted-foreground">{selectedBooking.pickup_address}</span>
                </div>
                <div>
                  <span className="font-semibold text-foreground block">Delivery Address</span>
                  <span className="text-muted-foreground">{selectedBooking.delivery_address}</span>
                </div>
                <div>
                  <span className="font-semibold text-foreground block">Items</span>
                  <div className="text-muted-foreground space-y-0.5 mt-0.5">
                    {selectedBooking.items.map((it) => (
                      <div key={it.id} className="flex justify-between gap-2 tabular-nums">
                        <span>
                          {it.service_name} × {it.quantity}
                        </span>
                        <span>{formatCurrency(it.line_total)}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="space-y-0.5 tabular-nums">
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Subtotal</span>
                    <span>{formatCurrency(selectedBooking.subtotal)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">Delivery</span>
                    <span>{formatCurrency(selectedBooking.delivery_fee)}</span>
                  </div>
                  {selectedBooking.discount_amount > 0 && (
                    <div className="flex justify-between text-[#006d7a] dark:text-[#b4cdc2]">
                      <span>Discount ({selectedBooking.coupon_code})</span>
                      <span>−{formatCurrency(selectedBooking.discount_amount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">GST</span>
                    <span>{formatCurrency(selectedBooking.tax_amount)}</span>
                  </div>
                  <Separator className="my-1" />
                  <div className="flex justify-between font-bold text-foreground">
                    <span>Total</span>
                    <span>{formatCurrency(selectedBooking.total_amount)}</span>
                  </div>
                </div>
              </div>

              <form onSubmit={handleSaveBooking} className="space-y-4">
                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="m-status">Order Stage</Label>
                    <NativeSelect
                      id="m-status"
                      value={manageForm.status}
                      onChange={(e) => setManageForm((f) => ({ ...f, status: e.target.value }))}
                    >
                      {ALL_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="m-paystatus">Payment Status</Label>
                    <NativeSelect
                      id="m-paystatus"
                      value={manageForm.payment_status}
                      onChange={(e) =>
                        setManageForm((f) => ({ ...f, payment_status: e.target.value }))
                      }
                    >
                      <option value="Unpaid">Unpaid</option>
                      <option value="Paid">Paid</option>
                      <option value="Refunded">Refunded</option>
                    </NativeSelect>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="m-paymethod">Payment Method</Label>
                    <NativeSelect
                      id="m-paymethod"
                      value={manageForm.payment_method}
                      onChange={(e) =>
                        setManageForm((f) => ({ ...f, payment_method: e.target.value }))
                      }
                    >
                      {PAYMENT_METHODS.map((pm) => (
                        <option key={pm} value={pm}>
                          {pm}
                        </option>
                      ))}
                    </NativeSelect>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="m-valet">Assigned Valet</Label>
                    <Input
                      id="m-valet"
                      value={manageForm.assigned_staff}
                      onChange={(e) =>
                        setManageForm((f) => ({ ...f, assigned_staff: e.target.value }))
                      }
                      placeholder="e.g. Ramesh (Van 1)"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="m-pickup">Confirmed Pickup Slot</Label>
                    <Input
                      id="m-pickup"
                      value={manageForm.pickup_slot_confirmed}
                      onChange={(e) =>
                        setManageForm((f) => ({ ...f, pickup_slot_confirmed: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="m-delivery">Confirmed Delivery Slot</Label>
                    <Input
                      id="m-delivery"
                      value={manageForm.delivery_slot_confirmed}
                      onChange={(e) =>
                        setManageForm((f) => ({ ...f, delivery_slot_confirmed: e.target.value }))
                      }
                      placeholder="e.g. Tomorrow 6–8 PM"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="m-note">Customer Status Note (Visible in Tracking)</Label>
                    <Textarea
                      id="m-note"
                      value={manageForm.status_note}
                      onChange={(e) =>
                        setManageForm((f) => ({ ...f, status_note: e.target.value }))
                      }
                      placeholder="Optional update pushed to customer timeline & notification..."
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="m-internal">Internal Admin Notes</Label>
                    <Textarea
                      id="m-internal"
                      value={manageForm.admin_notes}
                      onChange={(e) =>
                        setManageForm((f) => ({ ...f, admin_notes: e.target.value }))
                      }
                      placeholder="Private staff notes (garment care instructions, gate code...)"
                    />
                  </div>
                </div>

                <DialogFooter className="flex-wrap sm:justify-between items-center gap-2 pt-2">
                  <div className="flex items-center gap-2">
                    <Button variant="outline" size="sm" asChild>
                      <a
                        href={`/invoice/${encodeURIComponent(selectedBooking.booking_id)}`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <FileText className="size-3.5" />
                        Invoice
                      </a>
                    </Button>
                    <Button variant="whatsapp" size="sm" asChild>
                      <a href={selectedBooking.whatsapp_url} target="_blank" rel="noreferrer">
                        <MessageCircle className="size-3.5" />
                        WhatsApp
                      </a>
                    </Button>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setSelectedBooking(null)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" variant="aqua" disabled={savingBooking}>
                      <Save className="size-3.5" />
                      {savingBooking ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                </DialogFooter>
              </form>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ==================== CUSTOMER ORDER HISTORY DIALOG ==================== */}
      <Dialog
        open={historyDialog.open}
        onOpenChange={(open) => setHistoryDialog((prev) => ({ ...prev, open }))}
      >
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{historyDialog.customer?.name || "Customer"} — Order History</DialogTitle>
            <DialogDescription>
              {historyDialog.customer?.mobile} • {historyDialog.customer?.email}
            </DialogDescription>
          </DialogHeader>
          {historyDialog.loading ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              Loading customer bookings...
            </div>
          ) : historyDialog.bookings.length === 0 ? (
            <div className="py-10 text-center text-sm text-muted-foreground">
              This customer has not placed any bookings yet.
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Booking ID</TableHead>
                  <TableHead>Services</TableHead>
                  <TableHead>Stage</TableHead>
                  <TableHead>Payment</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Links</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {historyDialog.bookings.map((b) => (
                  <TableRow key={b.booking_id}>
                    <TableCell className="font-mono text-xs font-semibold">
                      {b.booking_id}
                    </TableCell>
                    <TableCell className="text-sm">{b.service_summary}</TableCell>
                    <TableCell>
                      <OrderStatusBadge status={b.status} />
                    </TableCell>
                    <TableCell>
                      <PaymentStatusBadge status={b.payment_status} />
                    </TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">
                      {formatCurrency(b.total_amount)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="outline" size="sm" asChild>
                        <a
                          href={`/invoice/${encodeURIComponent(b.booking_id)}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          Invoice
                        </a>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </DialogContent>
      </Dialog>

      {/* ==================== DELETE SERVICE CONFIRMATION DIALOG ==================== */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Delete Service?</DialogTitle>
            <DialogDescription>
              Permanently remove <span className="font-semibold">{deleteTarget?.name}</span> from
              the catalog? Existing booking line items remain preserved.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => void handleDeleteService()}>
              <Trash2 className="size-4" />
              Delete Service
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
