import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Banknote,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  LocateFixed,
  MapPin,
  Map as MapIcon,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  X,
  AlertCircle,
  ArrowRight,
  Loader2,
} from "lucide-react";

import { useApp } from "@/components/AppContext";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, NativeSelect, Separator, Skeleton } from "@/components/ui/controls";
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
  ApiError,
  apiFetch,
  type BookingRecord,
  type CustomerAddress,
  type ServiceItem,
} from "@/lib/api";
import { BRAND, resolveServiceImage } from "@/lib/constants";
import { cn, formatCurrency } from "@/lib/utils";

interface ServicesResponse {
  services: ServiceItem[];
  delivery_options: Record<string, number>;
  time_slots: string[];
  payment_methods: string[];
}

interface CouponValidateResponse {
  valid: boolean;
  code: string;
  title: string;
  discount_amount: number;
  message: string;
}

interface AccountMeResponse {
  customer: {
    id: number;
    name: string;
    mobile: string;
    email: string;
    default_address: string;
  };
  addresses: CustomerAddress[];
}

interface LeafletLatLng {
  lat: number;
  lng: number;
}

interface LeafletMarker {
  setLatLng(latlng: LeafletLatLng): LeafletMarker;
  addTo(map: LeafletMap): LeafletMarker;
}

interface LeafletMap {
  setView(center: [number, number], zoom: number): LeafletMap;
  on(event: string, handler: (ev: { latlng: LeafletLatLng }) => void): void;
  invalidateSize(): void;
  remove(): void;
}

interface LeafletStatic {
  map(el: HTMLElement | string): LeafletMap;
  tileLayer(url: string, opts: { attribution: string }): { addTo(map: LeafletMap): void };
  marker(latlng: LeafletLatLng | [number, number]): LeafletMarker;
}

const DEFAULT_LAT = 28.5494;
const DEFAULT_LNG = 77.367;

const PAYMENT_META: Record<
  string,
  { icon: React.ComponentType<{ className?: string }>; desc: string; tag?: string }
> = {
  UPI: {
    icon: Smartphone,
    desc: "Instant payment via GPay, PhonePe, Paytm or BHIM",
    tag: "Recommended",
  },
  "QR Code": {
    icon: QrCode,
    desc: "Scan generated dynamic UPI QR after confirming booking",
  },
  "Cash on Delivery": {
    icon: Banknote,
    desc: "Pay cash or scan valet QR at pickup or delivery",
  },
  "Online Payment Gateway": {
    icon: CreditCard,
    desc: "Gateway checkout (test mode — no card details stored)",
    tag: "Test Mode",
  },
};

function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function qrSvgToDataUri(svg?: string): string {
  if (!svg) return "";
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function BookPickupPage() {
  const { meta } = useApp();
  const [searchParams] = useSearchParams();

  const [services, setServices] = React.useState<ServiceItem[]>([]);
  const [deliveryOptions, setDeliveryOptions] = React.useState<Record<string, number>>({});
  const [timeSlots, setTimeSlots] = React.useState<string[]>([]);
  const [paymentMethods, setPaymentMethods] = React.useState<string[]>([]);
  const [loadingServices, setLoadingServices] = React.useState(true);
  const [loadError, setLoadError] = React.useState("");

  const [quantities, setQuantities] = React.useState<Record<number, number>>({});
  const [savedAddresses, setSavedAddresses] = React.useState<CustomerAddress[]>([]);
  const [selectedSavedAddrId, setSelectedSavedAddrId] = React.useState<string>("");

  const [customerName, setCustomerName] = React.useState("");
  const [mobile, setMobile] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [pickupAddress, setPickupAddress] = React.useState("");
  const [deliveryAddress, setDeliveryAddress] = React.useState("");
  const [sameAsPickup, setSameAsPickup] = React.useState(true);
  const [pickupLat, setPickupLat] = React.useState<number | null>(null);
  const [pickupLng, setPickupLng] = React.useState<number | null>(null);
  const [pickupDate, setPickupDate] = React.useState<string>(todayIsoDate());
  const [pickupTime, setPickupTime] = React.useState("");
  const [deliveryPreference, setDeliveryPreference] = React.useState("");
  const [paymentMethod, setPaymentMethod] = React.useState("UPI");
  const [specialInstructions, setSpecialInstructions] = React.useState("");

  const [gpsLoading, setGpsLoading] = React.useState(false);
  const [gpsNote, setGpsNote] = React.useState("");
  const [showMap, setShowMap] = React.useState(false);
  const [mapUnavailable, setMapUnavailable] = React.useState(false);
  const mapContainerRef = React.useRef<HTMLDivElement | null>(null);
  const mapRef = React.useRef<LeafletMap | null>(null);
  const markerRef = React.useRef<LeafletMarker | null>(null);

  const [couponInput, setCouponInput] = React.useState(
    (searchParams.get("coupon") || "").trim().toUpperCase()
  );
  const [appliedCoupon, setAppliedCoupon] = React.useState<{
    code: string;
    title: string;
    discount: number;
  } | null>(null);
  const [couponLoading, setCouponLoading] = React.useState(false);
  const [couponMessage, setCouponMessage] = React.useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);
  const autoCouponAttemptedRef = React.useRef(false);

  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string>>({});
  const [submitting, setSubmitting] = React.useState(false);

  const [confirmedBooking, setConfirmedBooking] = React.useState<BookingRecord | null>(null);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [txnRefInput, setTxnRefInput] = React.useState("");
  const [confirmingPayment, setConfirmingPayment] = React.useState(false);

  const step2Ref = React.useRef<HTMLDivElement | null>(null);

  // Load services, delivery options, time slots, payment methods
  React.useEffect(() => {
    let active = true;
    async function load() {
      setLoadingServices(true);
      setLoadError("");
      try {
        const res = await apiFetch<ServicesResponse>("/api/services");
        if (!active) return;
        setServices(res.services || []);
        const opts = res.delivery_options || {};
        setDeliveryOptions(opts);
        const slots = res.time_slots || [];
        setTimeSlots(slots);
        const pms = res.payment_methods || [];
        setPaymentMethods(pms);

        const firstOpt = Object.keys(opts)[0] || "Standard (48h Doorstep)";
        setDeliveryPreference((prev) => prev || firstOpt);
        setPickupTime((prev) => prev || slots[0] || "10:00 AM - 12:00 PM");
        setPaymentMethod((prev) => (pms.includes(prev) ? prev : pms[0] || "UPI"));

        const requestedSlug = (searchParams.get("service") || "").trim().toLowerCase();
        if (requestedSlug) {
          const match = (res.services || []).find(
            (s) => s.slug.toLowerCase() === requestedSlug
          );
          if (match) {
            setQuantities({ [match.id]: 1 });
          }
        }
      } catch (err) {
        if (!active) return;
        const msg = err instanceof Error ? err.message : "Failed to load laundry services.";
        setLoadError(msg);
      } finally {
        if (active) setLoadingServices(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [searchParams]);

  // Prefill customer account & saved addresses when signed in
  React.useEffect(() => {
    if (!meta.customer) return;
    let active = true;
    apiFetch<AccountMeResponse>("/api/account/me")
      .then((res) => {
        if (!active) return;
        const c = res.customer;
        setCustomerName((prev) => prev || c.name || "");
        setMobile((prev) => prev || c.mobile || "");
        setEmail((prev) => prev || c.email || "");
        const addrs = res.addresses || [];
        setSavedAddresses(addrs);

        const def = addrs.find((a) => a.is_default === 1) || addrs[0];
        if (def) {
          setSelectedSavedAddrId(String(def.id));
          setPickupAddress((prev) => prev || def.address_line || "");
          if (def.latitude != null && def.longitude != null) {
            setPickupLat(Number(def.latitude));
            setPickupLng(Number(def.longitude));
          }
        } else if (c.default_address) {
          setPickupAddress((prev) => prev || c.default_address);
        }
      })
      .catch(() => {
        // Non-blocking: customer can still fill manually
      });
    return () => {
      active = false;
    };
  }, [meta.customer]);

  // Keep delivery address synced when Same as Pickup is checked
  React.useEffect(() => {
    if (sameAsPickup) {
      setDeliveryAddress(pickupAddress);
    }
  }, [sameAsPickup, pickupAddress]);

  // Selected line items & subtotal math (matches dry_wash/routes_api.py)
  const selectedItems = React.useMemo(() => {
    return services
      .map((s) => {
        const qty = quantities[s.id] || 0;
        return qty > 0
          ? {
              service: s,
              quantity: qty,
              lineTotal: Math.round(Number(s.price) * qty * 100) / 100,
            }
          : null;
      })
      .filter(Boolean) as { service: ServiceItem; quantity: number; lineTotal: number }[];
  }, [services, quantities]);

  const subtotal = React.useMemo(
    () => Math.round(selectedItems.reduce((sum, i) => sum + i.lineTotal, 0) * 100) / 100,
    [selectedItems]
  );
  const totalQty = React.useMemo(
    () => selectedItems.reduce((sum, i) => sum + i.quantity, 0),
    [selectedItems]
  );
  const deliveryFee = Number(deliveryOptions[deliveryPreference] ?? 0);
  const discountAmount = appliedCoupon ? Math.min(appliedCoupon.discount, subtotal) : 0;
  const taxRate = Number(meta.tax_rate_percent || 5);
  const taxable = Math.max(0, subtotal - discountAmount + deliveryFee);
  const taxAmount = Math.round(taxable * (taxRate / 100) * 100) / 100;
  const grandTotal = Math.round((taxable + taxAmount) * 100) / 100;

  // Validate coupon helper
  const validateCoupon = React.useCallback(
    async (codeRaw?: string, silent = false) => {
      const code = (codeRaw ?? couponInput).trim().toUpperCase();
      if (!code) {
        if (!silent) {
          setCouponMessage({ type: "error", text: "Please enter a coupon code." });
        }
        return;
      }
      if (subtotal <= 0) {
        setCouponMessage({
          type: "info",
          text: `Code ${code} saved — select at least one service to apply.`,
        });
        return;
      }
      setCouponLoading(true);
      try {
        const res = await apiFetch<CouponValidateResponse>("/api/coupons/validate", {
          method: "POST",
          body: JSON.stringify({ code, subtotal }),
        });
        setAppliedCoupon({
          code: res.code,
          title: res.title,
          discount: Number(res.discount_amount || 0),
        });
        setCouponInput(res.code);
        setCouponMessage({ type: "success", text: res.message });
        if (!silent) toast.success(res.message);
      } catch (err) {
        setAppliedCoupon(null);
        const msg = err instanceof Error ? err.message : "Coupon could not be applied.";
        setCouponMessage({ type: "error", text: msg });
        if (!silent) toast.error(msg);
      } finally {
        setCouponLoading(false);
      }
    },
    [couponInput, subtotal]
  );

  // Auto-validate ?coupon= once subtotal > 0
  React.useEffect(() => {
    const paramCoupon = (searchParams.get("coupon") || "").trim().toUpperCase();
    if (paramCoupon && subtotal > 0 && !autoCouponAttemptedRef.current) {
      autoCouponAttemptedRef.current = true;
      validateCoupon(paramCoupon, true);
    }
  }, [searchParams, subtotal, validateCoupon]);

  // Re-validate applied coupon whenever subtotal changes
  const prevSubtotalRef = React.useRef(subtotal);
  React.useEffect(() => {
    if (prevSubtotalRef.current === subtotal) return;
    prevSubtotalRef.current = subtotal;
    if (!appliedCoupon) return;
    if (subtotal <= 0) {
      setAppliedCoupon(null);
      setCouponMessage({
        type: "info",
        text: "Add a service to re-apply your promo code.",
      });
      return;
    }
    const timer = window.setTimeout(() => {
      validateCoupon(appliedCoupon.code, true);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [subtotal, appliedCoupon, validateCoupon]);

  // Interactive Leaflet map initialization (graceful offline fallback)
  React.useEffect(() => {
    if (!showMap) {
      if (mapRef.current) {
        try {
          mapRef.current.remove();
        } catch {
          // ignore
        }
        mapRef.current = null;
        markerRef.current = null;
      }
      return;
    }
    const L = (window as unknown as { L?: LeafletStatic }).L;
    if (!L || !mapContainerRef.current) {
      setMapUnavailable(true);
      setGpsNote("Interactive map unavailable offline — enter your pickup address manually.");
      return;
    }
    setMapUnavailable(false);

    if (!mapRef.current) {
      try {
        const startLat = pickupLat ?? DEFAULT_LAT;
        const startLng = pickupLng ?? DEFAULT_LNG;
        const map = L.map(mapContainerRef.current).setView([startLat, startLng], 14);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          attribution: "&copy; OpenStreetMap contributors",
        }).addTo(map);

        if (pickupLat != null && pickupLng != null) {
          markerRef.current = L.marker([pickupLat, pickupLng]).addTo(map);
        }

        map.on("click", (ev) => {
          const lat = Number(ev.latlng.lat.toFixed(6));
          const lng = Number(ev.latlng.lng.toFixed(6));
          setPickupLat(lat);
          setPickupLng(lng);
          if (markerRef.current) {
            markerRef.current.setLatLng(ev.latlng);
          } else {
            markerRef.current = L.marker(ev.latlng).addTo(map);
          }
          setGpsNote(`Map pin selected: ${lat.toFixed(5)}, ${lng.toFixed(5)}. Please confirm flat/tower number.`);
          setPickupAddress((prev) =>
            prev.trim() ? prev : `Map Pin (${lat.toFixed(5)}, ${lng.toFixed(5)}) — Sector 107, Noida`
          );
          toast.success("Pickup map pin attached.");
        });

        mapRef.current = map;
      } catch {
        setMapUnavailable(true);
        setGpsNote("Could not initialize map tiles — please enter your address manually.");
      }
    }

    const resizeTimer = window.setTimeout(() => {
      mapRef.current?.invalidateSize();
    }, 150);
    return () => window.clearTimeout(resizeTimer);
  }, [showMap, pickupLat, pickupLng]);

  React.useEffect(() => {
    return () => {
      if (mapRef.current) {
        try {
          mapRef.current.remove();
        } catch {
          // ignore
        }
        mapRef.current = null;
        markerRef.current = null;
      }
    };
  }, []);

  function updateQty(serviceId: number, next: number) {
    const clamped = Math.max(0, Math.min(500, Math.floor(next || 0)));
    setQuantities((prev) => {
      const copy = { ...prev };
      if (clamped === 0) delete copy[serviceId];
      else copy[serviceId] = clamped;
      return copy;
    });
    if (fieldErrors.items) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy.items;
        return copy;
      });
    }
  }

  function handleSelectSavedAddress(addrId: string) {
    setSelectedSavedAddrId(addrId);
    const found = savedAddresses.find((a) => String(a.id) === addrId);
    if (!found) return;
    setPickupAddress(found.address_line);
    if (sameAsPickup) setDeliveryAddress(found.address_line);
    if (found.latitude != null && found.longitude != null) {
      setPickupLat(Number(found.latitude));
      setPickupLng(Number(found.longitude));
      setGpsNote(`Using saved pin for ${found.label} (${Number(found.latitude).toFixed(5)}, ${Number(found.longitude).toFixed(5)}).`);
    }
    toast.success(`Filled "${found.label}" address.`);
  }

  function handleUseGps() {
    if (!navigator.geolocation) {
      setGpsNote("Geolocation is not supported by this browser. Enter your address manually.");
      toast.error("GPS unavailable in this browser.");
      return;
    }
    setGpsLoading(true);
    setGpsNote("Detecting your GPS location...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setPickupLat(lat);
        setPickupLng(lng);
        setGpsNote(`GPS pinned (${lat.toFixed(5)}, ${lng.toFixed(5)}). Please confirm your flat/tower number.`);
        setPickupAddress((prev) =>
          prev.trim()
            ? prev
            : `GPS Pin (${lat.toFixed(5)}, ${lng.toFixed(5)}) — Please add flat/tower details`
        );
        if (mapRef.current) {
          const L = (window as unknown as { L?: LeafletStatic }).L;
          mapRef.current.setView([lat, lng], 15);
          if (markerRef.current) markerRef.current.setLatLng({ lat, lng });
          else if (L) markerRef.current = L.marker([lat, lng]).addTo(mapRef.current);
        }
        toast.success("GPS coordinates attached to pickup.");
        setGpsLoading(false);
      },
      () => {
        setGpsNote("Location permission declined. You can type your address or pick on the map.");
        toast.info("Location permission denied. Enter address manually.");
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function clearFieldError(key: string) {
    if (!fieldErrors[key]) return;
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (selectedItems.length === 0) {
      errs.items = "Select at least one service to book a pickup.";
    }
    if (customerName.trim().length < 2) errs.customer_name = "Enter your full name.";
    const mobileDigits = mobile.replace(/\D/g, "");
    if (mobileDigits.length < 10 || mobileDigits.length > 15) {
      errs.mobile = "Enter a valid 10–15 digit mobile number.";
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errs.email = "Enter a valid email address.";
    }
    if (pickupAddress.trim().length < 8) {
      errs.pickup_address = "Enter a complete pickup address (at least 8 characters).";
    }
    const finalDelivery = sameAsPickup ? pickupAddress.trim() : deliveryAddress.trim();
    if (finalDelivery.length < 8) {
      errs.delivery_address = "Enter a complete delivery address (at least 8 characters).";
    }
    if (!pickupDate || pickupDate < todayIsoDate()) {
      errs.pickup_date = "Choose today or a future pickup date.";
    }
    if (!pickupTime) errs.pickup_time = "Select a pickup time slot.";
    if (!deliveryPreference) errs.delivery_preference = "Select a delivery option.";

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      toast.error(Object.values(errs)[0]);
      if (!errs.items) {
        step2Ref.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      return;
    }

    setSubmitting(true);
    setFieldErrors({});
    try {
      const res = await apiFetch<{ message: string; booking: BookingRecord }>("/api/bookings", {
        method: "POST",
        body: JSON.stringify({
          customer_name: customerName.trim(),
          mobile: mobile.trim(),
          email: email.trim(),
          pickup_address: pickupAddress.trim(),
          delivery_address: finalDelivery,
          pickup_lat: pickupLat,
          pickup_lng: pickupLng,
          pickup_date: pickupDate,
          pickup_time: pickupTime,
          delivery_preference: deliveryPreference,
          payment_method: paymentMethod,
          special_instructions: specialInstructions.trim(),
          coupon_code: appliedCoupon?.code || "",
          items: selectedItems.map((i) => ({
            service_id: i.service.id,
            quantity: i.quantity,
          })),
        }),
      });
      setConfirmedBooking(res.booking);
      setTxnRefInput("");
      setDialogOpen(true);
      toast.success(`Pickup confirmed! ID: ${res.booking.booking_id}`);
    } catch (err) {
      if (err instanceof ApiError && err.data.fields && typeof err.data.fields === "object") {
        setFieldErrors(err.data.fields as Record<string, string>);
      }
      const msg = err instanceof Error ? err.message : "Could not complete booking.";
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmPayment() {
    if (!confirmedBooking) return;
    setConfirmingPayment(true);
    try {
      const res = await apiFetch<{
        message: string;
        transaction_ref: string;
        booking: BookingRecord;
      }>("/api/payments/confirm", {
        method: "POST",
        body: JSON.stringify({
          booking_id: confirmedBooking.booking_id,
          mobile: confirmedBooking.mobile,
          payment_method: confirmedBooking.payment_method,
          transaction_ref: txnRefInput.trim(),
        }),
      });
      setConfirmedBooking(res.booking);
      toast.success(res.message);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not confirm payment.";
      toast.error(msg);
    } finally {
      setConfirmingPayment(false);
    }
  }

  function handleCopyId(text: string) {
    navigator.clipboard
      ?.writeText(text)
      .then(() => toast.success(`Copied ${text}`))
      .catch(() => toast.error("Clipboard unavailable."));
  }

  const bookingIsDigital =
    confirmedBooking && confirmedBooking.payment_method !== "Cash on Delivery";

  return (
    <div className="min-h-screen pb-20">
      {/* Page Header */}
      <section className="bg-[#051230] text-[#f5f4f0] border-b border-[#f5f4f0]/10">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="space-y-3">
              <h1 className="ts-title text-3xl sm:text-4xl lg:text-[44px] text-[#f5f4f0]">
                Book a pickup
              </h1>
              <p className="max-w-2xl text-sm text-[#f5f4f0]/80 sm:text-base leading-relaxed">
                Pick services and a time window for {BRAND.shortLocation}. You get a Booking ID,
                7-stage live tracking, and a GST invoice immediately.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs text-[#b5d1cc]">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-3.5" />
                Separate wash batches
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Clock className="size-3.5" />
                {meta.operating_hours || BRAND.hours}
              </span>
            </div>
          </div>
        </div>
      </section>

      <form onSubmit={handleSubmit} className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
          {/* LEFT 8 COLUMNS: Step 1 + Step 2 */}
          <div className="space-y-8 lg:col-span-8">
            {/* STEP 1: Service Selection */}
            <section aria-labelledby="step-1-heading" className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="border-b border-border pb-3 flex-1">
                  <h2 id="step-1-heading" className="ts-title text-2xl">
                    Choose services
                  </h2>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Add quantities across one or more services. We verify garment counts at your doorstep.
                  </p>
                </div>
                {totalQty > 0 && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      step2Ref.current?.scrollIntoView({ behavior: "smooth", block: "start" })
                    }
                  >
                    {totalQty} {totalQty === 1 ? "item" : "items"} selected
                    <ArrowRight className="size-3.5" />
                  </Button>
                )}
              </div>

              {fieldErrors.items && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
                >
                  <AlertCircle className="size-4 shrink-0" />
                  {fieldErrors.items}
                </div>
              )}

              {loadingServices ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {[1, 2, 3, 4].map((k) => (
                    <Card key={k} className="overflow-hidden">
                      <Skeleton className="h-36 w-full rounded-none" />
                      <div className="space-y-2 p-4">
                        <Skeleton className="h-5 w-2/3" />
                        <Skeleton className="h-4 w-full" />
                        <Skeleton className="h-9 w-full mt-2" />
                      </div>
                    </Card>
                  ))}
                </div>
              ) : loadError ? (
                <Card className="border-destructive/40">
                  <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
                    <AlertCircle className="size-8 text-destructive" />
                    <p className="text-sm font-medium">{loadError}</p>
                    <Button type="button" variant="outline" onClick={() => window.location.reload()}>
                      Retry Loading Services
                    </Button>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {services.map((svc) => {
                    const qty = quantities[svc.id] || 0;
                    const isSelected = qty > 0;
                    return (
                      <Card
                        key={svc.id}
                        className={cn(
                          "group overflow-hidden transition-all duration-200",
                          isSelected
                            ? "border-[#006d7a] dark:border-[#0093a5] ring-2 ring-[#006d7a]/15 dark:ring-[#0093a5]/25 bg-[#e4ecea]/65 dark:bg-[#11203b]"
                            : "hover:border-[#051230]/50 dark:hover:border-[#97acc8]/60"
                        )}
                      >
                        <div className="relative h-36 w-full overflow-hidden bg-muted">
                          <img
                            src={resolveServiceImage(svc.slug, svc.image_url)}
                            alt={svc.name}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 bg-gradient-to-t from-[#051230]/75 via-transparent to-transparent" />
                          <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                            <Badge variant="default" className="bg-[#051230]/85 backdrop-blur-xs text-[10px]">
                              {svc.category}
                            </Badge>
                            {svc.badge && (
                              <Badge variant="aqua" className="text-[10px] shadow-xs">
                                {svc.badge}
                              </Badge>
                            )}
                          </div>
                          <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-white">
                            <span className="inline-flex items-center gap-1 rounded-full bg-black/45 px-2.5 py-0.5 text-[11px] font-medium backdrop-blur-xs">
                              <Clock className="size-3 text-[#b5d1cc]" />
                              {svc.turnaround}
                            </span>
                            {isSelected && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#006d7a] dark:bg-[#0093a5] px-2 py-0.5 text-[11px] font-semibold text-[#f5f4f0] dark:text-[#051230]">
                                <Check className="size-3" />
                                Added
                              </span>
                            )}
                          </div>
                        </div>

                        <CardContent className="flex flex-col gap-3 p-4">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-display text-base font-bold leading-snug">
                                {svc.name}
                              </h3>
                              <div className="text-right shrink-0">
                                <div className="font-display text-base font-semibold text-[#051230] dark:text-[#b5d1cc] tabular-nums">
                                  {formatCurrency(svc.price)}
                                </div>
                                <div className="text-[11px] text-muted-foreground">{svc.unit}</div>
                              </div>
                            </div>
                            <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                              {svc.tagline}
                            </p>
                          </div>

                          <div className="flex items-center justify-between gap-2 border-t border-border/70 pt-3">
                            <span className="text-xs font-medium text-muted-foreground">
                              Quantity
                            </span>
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                aria-label={`Decrease quantity for ${svc.name}`}
                                disabled={qty === 0}
                                onClick={() => updateQty(svc.id, qty - 1)}
                                className="size-9 rounded-lg"
                              >
                                <Minus className="size-4" />
                              </Button>
                              <Input
                                type="number"
                                min={0}
                                max={500}
                                inputMode="numeric"
                                aria-label={`${svc.name} quantity`}
                                value={qty}
                                onChange={(e) => updateQty(svc.id, parseInt(e.target.value, 10))}
                                className="h-9 w-14 px-1 text-center font-mono text-sm font-semibold tabular-nums"
                              />
                              <Button
                                type="button"
                                variant={isSelected ? "aqua" : "default"}
                                size="icon"
                                aria-label={`Increase quantity for ${svc.name}`}
                                onClick={() => updateQty(svc.id, qty + 1)}
                                className="size-9 rounded-lg"
                              >
                                <Plus className="size-4" />
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </section>

            {/* STEP 2: Pickup, Delivery & Payment Details */}
            <section ref={step2Ref} aria-labelledby="step-2-heading" className="scroll-mt-24 space-y-4">
              <div className="border-b border-border pb-3">
                <h2 id="step-2-heading" className="ts-title text-2xl">
                  Pickup details and payment
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Doorstep collection in Sector 107, Lotus 300, and nearby Noida societies.
                </p>
              </div>

              <Card>
                <CardContent className="space-y-6 p-6">
                  {/* Customer Info */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="space-y-1.5">
                      <Label htmlFor="bp-name">Full Name *</Label>
                      <Input
                        id="bp-name"
                        placeholder="e.g. Aarav Sharma"
                        value={customerName}
                        onChange={(e) => {
                          setCustomerName(e.target.value);
                          clearFieldError("customer_name");
                        }}
                        aria-invalid={Boolean(fieldErrors.customer_name)}
                      />
                      {fieldErrors.customer_name && (
                        <p className="text-xs text-destructive">{fieldErrors.customer_name}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="bp-mobile">Mobile Number *</Label>
                      <Input
                        id="bp-mobile"
                        type="tel"
                        placeholder="10-digit mobile"
                        value={mobile}
                        onChange={(e) => {
                          setMobile(e.target.value);
                          clearFieldError("mobile");
                        }}
                        aria-invalid={Boolean(fieldErrors.mobile)}
                      />
                      {fieldErrors.mobile && (
                        <p className="text-xs text-destructive">{fieldErrors.mobile}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="bp-email">Email Address *</Label>
                      <Input
                        id="bp-email"
                        type="email"
                        placeholder="you@example.com"
                        value={email}
                        onChange={(e) => {
                          setEmail(e.target.value);
                          clearFieldError("email");
                        }}
                        aria-invalid={Boolean(fieldErrors.email)}
                      />
                      {fieldErrors.email && (
                        <p className="text-xs text-destructive">{fieldErrors.email}</p>
                      )}
                    </div>
                  </div>

                  <Separator />

                  {/* Saved Address Quick-Fill */}
                  {meta.customer && savedAddresses.length > 0 && (
                    <div className="space-y-1.5 rounded-lg border border-[#b5d1cc] dark:border-[#2e456e] bg-[#e4ecea]/65 p-3.5 dark:bg-[#152544]/70">
                      <Label htmlFor="bp-saved-addr" className="inline-flex items-center gap-1.5">
                        <MapPin className="size-3.5 text-[#006d7a] dark:text-[#b5d1cc]" />
                        Saved Address Quick-Fill
                      </Label>
                      <NativeSelect
                        id="bp-saved-addr"
                        value={selectedSavedAddrId}
                        onChange={(e) => handleSelectSavedAddress(e.target.value)}
                      >
                        <option value="">Choose a saved address...</option>
                        {savedAddresses.map((a) => (
                          <option key={a.id} value={String(a.id)}>
                            {a.label} {a.is_default ? "(Default)" : ""} — {a.address_line}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>
                  )}

                  {/* Pickup Address + GPS + Map */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label htmlFor="bp-pickup-addr">Pickup Address *</Label>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleUseGps}
                          disabled={gpsLoading}
                        >
                          {gpsLoading ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <LocateFixed className="size-3.5" />
                          )}
                          Use my GPS
                        </Button>
                        <Button
                          type="button"
                          variant={showMap ? "secondary" : "outline"}
                          size="sm"
                          onClick={() => setShowMap((s) => !s)}
                        >
                          <MapIcon className="size-3.5" />
                          {showMap ? "Hide map" : "Select on map"}
                        </Button>
                      </div>
                    </div>

                    <Textarea
                      id="bp-pickup-addr"
                      placeholder="Tower / Flat No., Society, Sector 107, Noida – 201304"
                      value={pickupAddress}
                      onChange={(e) => {
                        setPickupAddress(e.target.value);
                        clearFieldError("pickup_address");
                      }}
                      aria-invalid={Boolean(fieldErrors.pickup_address)}
                    />
                    {fieldErrors.pickup_address && (
                      <p className="text-xs text-destructive">{fieldErrors.pickup_address}</p>
                    )}

                    {(gpsNote || (pickupLat != null && pickupLng != null)) && (
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <MapPin className="size-3.5 text-[#006d7a] dark:text-[#0093a5] shrink-0" />
                        <span>
                          {gpsNote ||
                            `Coordinates pinned: ${pickupLat?.toFixed(5)}, ${pickupLng?.toFixed(5)}`}
                        </span>
                      </p>
                    )}

                    {showMap && (
                      <div className="overflow-hidden rounded-xl border border-border bg-muted">
                        {mapUnavailable ? (
                          <div className="flex flex-col items-center justify-center gap-2 p-8 text-center">
                            <MapIcon className="size-7 text-muted-foreground" />
                            <p className="text-sm font-semibold">
                              Interactive map unavailable offline
                            </p>
                            <p className="max-w-md text-xs text-muted-foreground">
                              OpenStreetMap tiles require an active connection. Please enter your
                              tower, flat number, and landmark manually above.
                            </p>
                          </div>
                        ) : (
                          <>
                            <div
                              ref={mapContainerRef}
                              id="pickupLeafletMap"
                              className="h-64 w-full z-0"
                            />
                            <div className="flex items-center justify-between bg-card px-3.5 py-2 text-[11px] text-muted-foreground border-t border-border">
                              <span>Tap anywhere on the map to drop your exact pickup pin.</span>
                              {pickupLat != null && pickupLng != null && (
                                <span className="font-mono font-medium text-foreground">
                                  {pickupLat.toFixed(4)}, {pickupLng.toFixed(4)}
                                </span>
                              )}
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Delivery Address */}
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Label htmlFor="bp-delivery-addr">Delivery Address *</Label>
                      <label className="flex items-center gap-2 text-xs font-medium text-muted-foreground cursor-pointer select-none">
                        <Checkbox
                          checked={sameAsPickup}
                          className="data-[state=checked]:bg-[#051230] data-[state=checked]:border-[#051230] dark:data-[state=checked]:bg-[#0093a5] dark:data-[state=checked]:border-[#0093a5]"
                          onCheckedChange={(checked) => setSameAsPickup(Boolean(checked))}
                        />
                        Same as Pickup Address
                      </label>
                    </div>
                    <Textarea
                      id="bp-delivery-addr"
                      placeholder="Where should we deliver your fresh garments?"
                      value={sameAsPickup ? pickupAddress : deliveryAddress}
                      disabled={sameAsPickup}
                      onChange={(e) => {
                        setDeliveryAddress(e.target.value);
                        clearFieldError("delivery_address");
                      }}
                    />
                    {fieldErrors.delivery_address && (
                      <p className="text-xs text-destructive">{fieldErrors.delivery_address}</p>
                    )}
                  </div>

                  <Separator />

                  {/* Pickup Date & Time Slot */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="bp-date" className="inline-flex items-center gap-1.5">
                        <CalendarClock className="size-3.5 text-[#006d7a] dark:text-[#0093a5]" />
                        Pickup Date *
                      </Label>
                      <Input
                        id="bp-date"
                        type="date"
                        min={todayIsoDate()}
                        value={pickupDate}
                        onChange={(e) => {
                          setPickupDate(e.target.value);
                          clearFieldError("pickup_date");
                        }}
                      />
                      {fieldErrors.pickup_date && (
                        <p className="text-xs text-destructive">{fieldErrors.pickup_date}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="bp-slot" className="inline-flex items-center gap-1.5">
                        <Clock className="size-3.5 text-[#112f2c] dark:text-[#b4cdc2]" />
                        Pickup Time Slot *
                      </Label>
                      <NativeSelect
                        id="bp-slot"
                        value={pickupTime}
                        onChange={(e) => {
                          setPickupTime(e.target.value);
                          clearFieldError("pickup_time");
                        }}
                      >
                        {timeSlots.map((slot) => (
                          <option key={slot} value={slot}>
                            {slot}
                          </option>
                        ))}
                      </NativeSelect>
                      {fieldErrors.pickup_time && (
                        <p className="text-xs text-destructive">{fieldErrors.pickup_time}</p>
                      )}
                    </div>
                  </div>

                  {/* Delivery Preference */}
                  <div className="space-y-2.5">
                    <Label className="inline-flex items-center gap-1.5">
                      <Truck className="size-3.5 text-[#006d7a] dark:text-[#0093a5]" />
                      Delivery Preference *
                    </Label>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {Object.entries(deliveryOptions).map(([label, fee]) => {
                        const active = deliveryPreference === label;
                        return (
                          <button
                            key={label}
                            type="button"
                            onClick={() => setDeliveryPreference(label)}
                            className={cn(
                              "flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                              active
                                ? "border-[#006d7a] dark:border-[#0093a5] bg-[#e4ecea]/40 ring-2 ring-[#006d7a]/15 dark:ring-[#0093a5]/25 dark:bg-[#152544]"
                                : "border-border bg-card hover:border-[#051230]/50 dark:hover:border-[#97acc8]/60"
                            )}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={cn(
                                  "flex size-4 shrink-0 items-center justify-center rounded-full border",
                                  active
                                    ? "border-[#006d7a] dark:border-[#0093a5] bg-[#006d7a] dark:bg-[#0093a5]"
                                    : "border-input bg-card"
                                )}
                              >
                                {active && <span className="size-1.5 rounded-full bg-white" />}
                              </span>
                              <span className="truncate text-sm font-semibold">{label}</span>
                            </div>
                            <span
                              className={cn(
                                "shrink-0 text-xs font-bold tabular-nums",
                                Number(fee) === 0
                                  ? "text-[#112f2c] dark:text-[#b4cdc2]"
                                  : "text-foreground"
                              )}
                            >
                              {Number(fee) === 0 ? "FREE" : `+${formatCurrency(fee)}`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Payment Method Cards */}
                  <div className="space-y-2.5">
                    <Label>Payment Method *</Label>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {paymentMethods.map((pm) => {
                        const cfg = PAYMENT_META[pm] || {
                          icon: CreditCard,
                          desc: "Secure payment option",
                        };
                        const Icon = cfg.icon;
                        const active = paymentMethod === pm;
                        return (
                          <button
                            key={pm}
                            type="button"
                            onClick={() => setPaymentMethod(pm)}
                            className={cn(
                              "flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all cursor-pointer",
                              active
                                ? "border-[#006d7a] dark:border-[#0093a5] bg-[#e4ecea]/40 ring-2 ring-[#006d7a]/15 dark:ring-[#0093a5]/25 dark:bg-[#152544]"
                                : "border-border bg-card hover:border-[#051230]/50 dark:hover:border-[#97acc8]/60"
                            )}
                          >
                            <span
                              className={cn(
                                "flex size-9 shrink-0 items-center justify-center rounded-lg",
                                active
                                  ? "bg-[#051230] text-[#b5d1cc] dark:bg-aqua dark:text-[#051230]"
                                  : "bg-muted text-muted-foreground"
                              )}
                            >
                              <Icon className="size-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-semibold">{pm}</span>
                                {cfg.tag && (
                                  <Badge
                                    variant={pm === "UPI" ? "teal" : "outline"}
                                    className="px-1.5 py-0 text-[9px]"
                                  >
                                    {cfg.tag}
                                  </Badge>
                                )}
                              </div>
                              <p className="mt-0.5 text-xs text-muted-foreground">{cfg.desc}</p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Special Instructions */}
                  <div className="space-y-1.5">
                    <Label htmlFor="bp-notes">Special Garment Instructions (Optional)</Label>
                    <Textarea
                      id="bp-notes"
                      placeholder="Delicate silk saree, stubborn coffee stain on collar, gentle fragrance-free wash, call gate security..."
                      value={specialInstructions}
                      onChange={(e) => setSpecialInstructions(e.target.value)}
                    />
                  </div>
                </CardContent>
              </Card>
            </section>
          </div>

          {/* RIGHT 4 COLUMNS: Sticky Glass Order summary */}
          <aside className="lg:col-span-4 lg:sticky lg:top-24">
            <Card className="glass-surface border-border shadow-sm overflow-hidden">
              <div className="bg-[#051230] px-6 py-4 text-[#f5f4f0]">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <ShoppingBag className="size-4 text-[#b5d1cc]" />
                    <h2 className="font-display text-base font-bold">Order summary</h2>
                  </div>
                  <Badge variant="aqua" className="bg-[#f5f4f0]/10 text-[#b5d1cc] border-[#b5d1cc]/30 tabular-nums">
                    {totalQty} {totalQty === 1 ? "Item" : "Items"}
                  </Badge>
                </div>
              </div>

              <CardContent className="space-y-5 p-6">
                {selectedItems.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border bg-muted/40 px-4 py-6 text-center">
                    <ShoppingBag className="mx-auto mb-2 size-6 text-muted-foreground/70" />
                    <p className="text-sm font-semibold">No services selected yet</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Tap + on any service card to build your live estimate.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-56 overflow-y-auto pr-1">
                    {selectedItems.map(({ service, quantity, lineTotal }) => (
                      <div
                        key={service.id}
                        className="flex items-start justify-between gap-2 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold leading-snug truncate">{service.name}</div>
                          <div className="text-xs text-muted-foreground tabular-nums">
                            {quantity} × {formatCurrency(service.price)} ({service.unit})
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(lineTotal)}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove ${service.name}`}
                            onClick={() => updateQty(service.id, 0)}
                            className="rounded p-1 text-muted-foreground hover:bg-destructive/10 hover:text-destructive cursor-pointer"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <Separator />

                {/* Coupon Code */}
                <div className="space-y-2">
                  <Label htmlFor="bp-coupon" className="inline-flex items-center gap-1.5">
                    <Tag className="size-3.5 text-[#112f2c] dark:text-[#b4cdc2]" />
                    Promo Coupon
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="bp-coupon"
                      placeholder="e.g. WELCOME20"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      className="font-mono text-xs"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => validateCoupon()}
                      disabled={couponLoading}
                      className="shrink-0"
                    >
                      {couponLoading ? <Loader2 className="size-3.5 animate-spin" /> : "Check coupon"}
                    </Button>
                  </div>
                  {appliedCoupon && (
                    <div className="flex items-center justify-between rounded-lg border border-[#112f2c]/25 bg-[#b4cdc2]/40 dark:border-[#b4cdc2]/30 dark:bg-[#112f2c]/65 px-3 py-1.5 text-xs text-[#112f2c] dark:text-[#cfe2da]">
                      <span className="inline-flex items-center gap-1.5 font-semibold">
                        <CheckCircle2 className="size-3.5" />
                        <span className="font-mono">{appliedCoupon.code}</span> applied
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAppliedCoupon(null);
                          setCouponInput("");
                          setCouponMessage(null);
                        }}
                        className="rounded p-0.5 hover:bg-[#112f2c]/15 dark:hover:bg-[#b4cdc2]/20 cursor-pointer"
                        aria-label="Remove coupon"
                      >
                        <X className="size-3.5" />
                      </button>
                    </div>
                  )}
                  {couponMessage && !appliedCoupon && (
                    <p
                      className={cn(
                        "text-xs",
                        couponMessage.type === "error"
                          ? "text-destructive"
                          : "text-muted-foreground"
                      )}
                    >
                      {couponMessage.text}
                    </p>
                  )}
                </div>

                <Separator />

                {/* Totals */}
                <div className="space-y-2 text-sm tabular-nums">
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span className="font-medium text-foreground">{formatCurrency(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span className="truncate pr-2">
                      Delivery ({deliveryPreference.split(" (")[0] || "Standard"})
                    </span>
                    <span
                      className={cn(
                        "font-medium",
                        deliveryFee === 0
                          ? "text-[#112f2c] dark:text-[#b4cdc2]"
                          : "text-foreground"
                      )}
                    >
                      {deliveryFee === 0 ? "FREE" : formatCurrency(deliveryFee)}
                    </span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-[#112f2c] dark:text-[#b4cdc2]">
                      <span>Discount ({appliedCoupon?.code})</span>
                      <span className="font-semibold">−{formatCurrency(discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-muted-foreground">
                    <span>GST ({taxRate}%)</span>
                    <span className="font-medium text-foreground">{formatCurrency(taxAmount)}</span>
                  </div>
                  <Separator className="my-2" />
                  <div className="flex items-baseline justify-between">
                    <span className="font-display text-base font-bold">Total payable</span>
                    <span className="font-display text-2xl font-semibold text-[#051230] dark:text-[#b5d1cc] tabular-nums">
                      {formatCurrency(grandTotal)}
                    </span>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="aqua"
                  size="lg"
                  className="w-full"
                  disabled={submitting || loadingServices}
                >
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Confirming Booking...
                    </>
                  ) : (
                    <>
                      Confirm booking
                      <ArrowRight className="size-4" />
                    </>
                  )}
                </Button>

                <div className="space-y-1.5 text-[11px] text-muted-foreground">
                  <div className="flex items-center gap-1.5">
                    <ShieldCheck className="size-3.5 text-[#112f2c] dark:text-[#b4cdc2] shrink-0" />
                    Free cancellation before clothes are collected.
                  </div>
                  <div className="flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 text-[#006d7a] dark:text-[#0093a5] shrink-0" />
                    No card details stored. UPI VPA: <span className="font-mono">{meta.upi_vpa}</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </aside>
        </div>
      </form>

      {/* Booking Confirmation Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl">
          {confirmedBooking && (
            <>
              <DialogHeader>
                <div className="mb-1 flex items-center gap-2">
                  <span className="flex size-8 items-center justify-center rounded-full bg-[#b4cdc2]/50 text-[#112f2c] dark:bg-[#112f2c]/70 dark:text-[#b4cdc2]">
                    <CheckCircle2 className="size-5" />
                  </span>
                  <Badge variant="success">Pickup confirmed</Badge>
                </div>
                <DialogTitle>Booking confirmed</DialogTitle>
                <DialogDescription>
                  Save your unique Booking ID below for live 7-stage tracking and digital invoice access.
                </DialogDescription>
              </DialogHeader>

              {/* Unique DW- ID Banner */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-[#051230] px-5 py-4 text-[#f5f4f0]">
                <div>
                  <div className="text-xs font-medium text-[#f5f4f0]/75">
                    Booking ID
                  </div>
                  <div className="mt-0.5 font-mono text-2xl font-bold tracking-wider text-[#b5d1cc]">
                    {confirmedBooking.booking_id}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <OrderStatusBadge status={confirmedBooking.status} className="bg-[#f5f4f0]/12 border-[#f5f4f0]/25 text-[#f5f4f0]" />
                  <PaymentStatusBadge status={confirmedBooking.payment_status} />
                  <Button
                    type="button"
                    variant="outlineLight"
                    size="sm"
                    onClick={() => handleCopyId(confirmedBooking.booking_id)}
                  >
                    <Copy className="size-3.5" />
                    Copy
                  </Button>
                </div>
              </div>

              {/* Itemized Summary */}
              <Card className="border-border/80 shadow-none">
                <CardHeader className="pb-2 pt-4 px-4">
                  <CardTitle className="text-sm">Order summary</CardTitle>
                  <CardDescription className="text-xs">
                    {confirmedBooking.pickup_date} • {confirmedBooking.pickup_time} •{" "}
                    {confirmedBooking.payment_method}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2 px-4 pb-4 text-xs tabular-nums">
                  {confirmedBooking.items.map((item) => (
                    <div key={item.id} className="flex justify-between gap-2">
                      <span>
                        {item.service_name} × {item.quantity} {item.unit}
                      </span>
                      <span className="font-semibold">{formatCurrency(item.line_total)}</span>
                    </div>
                  ))}
                  <Separator className="my-2" />
                  <div className="flex justify-between text-muted-foreground">
                    <span>Subtotal</span>
                    <span>{formatCurrency(confirmedBooking.subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Delivery</span>
                    <span>
                      {confirmedBooking.delivery_fee === 0
                        ? "FREE"
                        : formatCurrency(confirmedBooking.delivery_fee)}
                    </span>
                  </div>
                  {confirmedBooking.discount_amount > 0 && (
                    <div className="flex justify-between text-[#112f2c] dark:text-[#b4cdc2]">
                      <span>Discount ({confirmedBooking.coupon_code})</span>
                      <span>−{formatCurrency(confirmedBooking.discount_amount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-muted-foreground">
                    <span>GST ({meta.tax_rate_percent}%)</span>
                    <span>{formatCurrency(confirmedBooking.tax_amount)}</span>
                  </div>
                  <div className="flex justify-between border-t border-border pt-2 text-sm font-bold text-foreground">
                    <span>Total Amount</span>
                    <span>{formatCurrency(confirmedBooking.total_amount)}</span>
                  </div>
                </CardContent>
              </Card>

              {/* UPI QR Payment Section */}
              {bookingIsDigital && (
                <div className="rounded-xl border border-[#b5d1cc] dark:border-[#2e456e] bg-[#e4ecea]/50 p-4 dark:bg-[#152544]/55">
                  {confirmedBooking.payment_status === "Paid" ? (
                    <div className="flex items-center gap-3 text-[#112f2c] dark:text-[#cfe2da]">
                      <CheckCircle2 className="size-6 shrink-0" />
                      <div>
                        <p className="text-sm font-bold">Payment Recorded as Paid</p>
                        <p className="text-xs opacity-90">
                          Ref:{" "}
                          <span className="font-mono">
                            {confirmedBooking.payment_reference || "Confirmed"}
                          </span>
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[164px_1fr] items-center">
                      {confirmedBooking.qr_svg && (
                        <div className="mx-auto rounded-xl bg-white p-2.5 shadow-sm border border-border">
                          <img
                            src={qrSvgToDataUri(confirmedBooking.qr_svg)}
                            alt={`UPI QR code for ${confirmedBooking.booking_id}`}
                            className="size-36 block"
                          />
                        </div>
                      )}
                      <div className="space-y-3">
                        <div>
                          <h4 className="font-display text-sm font-bold">
                            Pay {formatCurrency(confirmedBooking.total_amount)} via{" "}
                            {confirmedBooking.payment_method}
                          </h4>
                          <p className="text-xs text-muted-foreground">
                            Scan with GPay, PhonePe, Paytm, or BHIM. UPI ID:{" "}
                            <span className="font-mono font-semibold text-foreground">
                              {meta.upi_vpa}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap gap-2">
                          <Button asChild variant="outline" size="sm">
                            <a href={confirmedBooking.upi_uri}>
                              <Smartphone className="size-3.5" />
                              Open UPI app
                            </a>
                          </Button>
                        </div>

                        <div className="flex flex-col gap-2 sm:flex-row">
                          <Input
                            placeholder="Optional UTR / Ref number"
                            value={txnRefInput}
                            onChange={(e) => setTxnRefInput(e.target.value)}
                            className="h-9 text-xs font-mono"
                          />
                          <Button
                            type="button"
                            variant="aqua"
                            size="sm"
                            onClick={handleConfirmPayment}
                            disabled={confirmingPayment}
                            className="shrink-0 h-9"
                          >
                            {confirmingPayment ? (
                              <Loader2 className="size-3.5 animate-spin" />
                            ) : (
                              <Check className="size-3.5" />
                            )}
                            Confirm payment
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Primary CTAs */}
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <Button asChild variant="default">
                  <Link
                    to={`/track?booking_id=${encodeURIComponent(confirmedBooking.booking_id)}&mobile=${encodeURIComponent(confirmedBooking.mobile)}`}
                  >
                    <Clock className="size-4" />
                    Track an order
                  </Link>
                </Button>
                <Button asChild variant="outline">
                  <a href={confirmedBooking.invoice_url} target="_blank" rel="noreferrer">
                    <FileText className="size-4" />
                    Download invoice
                    <ExternalLink className="size-3" />
                  </a>
                </Button>
                <Button asChild variant="whatsapp">
                  <a href={confirmedBooking.whatsapp_url} target="_blank" rel="noreferrer">
                    <MessageCircle className="size-4" />
                    Message on WhatsApp
                  </a>
                </Button>
              </div>

              <DialogFooter>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDialogOpen(false);
                    setQuantities({});
                    setAppliedCoupon(null);
                    setCouponInput("");
                    setCouponMessage(null);
                  }}
                >
                  Book another pickup
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
