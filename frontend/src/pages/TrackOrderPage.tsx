import * as React from "react";
import { Link, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  AlertTriangle,
  Banknote,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  History,
  Loader2,
  MapPin,
  MessageCircle,
  Package,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  Smartphone,
  Sparkles,
  UserCheck,
  XCircle,
} from "lucide-react";

import { useApp } from "@/components/AppContext";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { NativeSelect, Progress, Separator } from "@/components/ui/controls";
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
import { apiFetch, type BookingRecord } from "@/lib/api";
import { ORDER_STAGES } from "@/lib/constants";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";

interface PaymentIntentResponse {
  booking_id: string;
  amount: number;
  currency: string;
  payment_method: string;
  gateway: string;
  gateway_test_mode: boolean;
  upi_vpa: string;
  upi_uri: string;
  qr_svg: string;
}

function qrSvgToDataUri(svg?: string): string {
  if (!svg) return "";
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const DIGITAL_METHODS = ["UPI", "QR Code", "Online Payment Gateway"];

export function TrackOrderPage() {
  const { meta, metaLoaded } = useApp();
  const [searchParams, setSearchParams] = useSearchParams();

  const [bookingIdInput, setBookingIdInput] = React.useState(
    (searchParams.get("booking_id") || "").trim().toUpperCase()
  );
  const [mobileInput, setMobileInput] = React.useState(
    (searchParams.get("mobile") || "").trim()
  );

  const [activeQuery, setActiveQuery] = React.useState<{
    bookingId: string;
    mobile: string;
  } | null>(null);

  const [booking, setBooking] = React.useState<BookingRecord | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");
  const [liveSyncState, setLiveSyncState] = React.useState<"idle" | "sse" | "polling">("idle");
  const [lastSyncedAt, setLastSyncedAt] = React.useState<string>("");

  // Cancel booking dialog
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState("");
  const [cancelling, setCancelling] = React.useState(false);

  // Pay Now dialog
  const [payOpen, setPayOpen] = React.useState(false);
  const [payMethod, setPayMethod] = React.useState("UPI");
  const [payIntent, setPayIntent] = React.useState<PaymentIntentResponse | null>(null);
  const [loadingIntent, setLoadingIntent] = React.useState(false);
  const [txnRef, setTxnRef] = React.useState("");
  const [confirmingPay, setConfirmingPay] = React.useState(false);

  const lastStatusRef = React.useRef<string>("");
  const autoTrackedRef = React.useRef(false);

  const applyBookingUpdate = React.useCallback((incoming: BookingRecord, notifyOnChange: boolean) => {
    setBooking((prev) => {
      const merged: BookingRecord = {
        ...incoming,
        qr_svg: incoming.qr_svg || prev?.qr_svg,
      };
      if (notifyOnChange && lastStatusRef.current && lastStatusRef.current !== incoming.status) {
        toast.success(`Live Update: Order is now "${incoming.status}"`);
      }
      lastStatusRef.current = incoming.status;
      return merged;
    });
    setLastSyncedAt(new Date().toISOString());
    setError("");
  }, []);

  const fetchBooking = React.useCallback(
    async (bId: string, mob: string, silent = false) => {
      const cleanedId = bId.trim().toUpperCase();
      const cleanedMob = mob.trim();
      if (!cleanedId) {
        if (!silent) setError("Please enter your Booking ID (e.g. DW-2612-XXXXXX).");
        return false;
      }
      if (!silent) setLoading(true);
      try {
        const qs = new URLSearchParams({ booking_id: cleanedId });
        if (cleanedMob) qs.set("mobile", cleanedMob);
        const res = await apiFetch<{ booking: BookingRecord }>(`/api/track?${qs.toString()}`);
        applyBookingUpdate(res.booking, silent);
        return true;
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Could not locate booking.";
        if (!silent) {
          setError(msg);
          setBooking(null);
          toast.error(msg);
        }
        return false;
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [applyBookingUpdate]
  );

  // Auto-track when URL query params are present
  React.useEffect(() => {
    if (!metaLoaded || autoTrackedRef.current) return;
    const paramId = (searchParams.get("booking_id") || "").trim().toUpperCase();
    const paramMob = (searchParams.get("mobile") || "").trim();
    if (paramId && (paramMob || meta.customer)) {
      autoTrackedRef.current = true;
      setBookingIdInput(paramId);
      setMobileInput(paramMob);
      lastStatusRef.current = "";
      fetchBooking(paramId, paramMob, false).then((ok) => {
        if (ok) {
          setActiveQuery({ bookingId: paramId, mobile: paramMob });
        }
      });
    }
  }, [metaLoaded, meta.customer, searchParams, fetchBooking]);

  // Live SSE EventSource + 8-second fallback polling
  React.useEffect(() => {
    if (!activeQuery) {
      setLiveSyncState("idle");
      return;
    }

    let closed = false;
    let source: EventSource | null = null;
    const streamQs = activeQuery.mobile
      ? `?mobile=${encodeURIComponent(activeQuery.mobile)}`
      : "";
    const streamUrl = `/api/track/stream/${encodeURIComponent(activeQuery.bookingId)}${streamQs}`;

    if (typeof EventSource !== "undefined") {
      try {
        source = new EventSource(streamUrl);
        source.onopen = () => {
          if (!closed) setLiveSyncState("sse");
        };
        source.onmessage = (ev) => {
          if (closed || !ev.data) return;
          try {
            const payload = JSON.parse(ev.data) as { booking?: BookingRecord };
            if (payload.booking) {
              setLiveSyncState("sse");
              applyBookingUpdate(payload.booking, true);
            }
          } catch {
            // ignore malformed keepalive payload
          }
        };
        source.onerror = () => {
          if (!closed) setLiveSyncState("polling");
        };
      } catch {
        setLiveSyncState("polling");
      }
    } else {
      setLiveSyncState("polling");
    }

    // Reliable 8-second fallback polling
    const pollTimer = window.setInterval(() => {
      if (!closed) {
        fetchBooking(activeQuery.bookingId, activeQuery.mobile, true);
      }
    }, 8000);

    return () => {
      closed = true;
      window.clearInterval(pollTimer);
      source?.close();
    };
  }, [activeQuery, applyBookingUpdate, fetchBooking]);

  async function handleTrackSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanedId = bookingIdInput.trim().toUpperCase();
    const cleanedMob = mobileInput.trim();
    if (!cleanedId) {
      setError("Enter your DW- Booking ID.");
      return;
    }
    if (!cleanedMob && !meta.customer) {
      setError("Enter your registered mobile number (or sign in to your account).");
      return;
    }
    lastStatusRef.current = "";
    const ok = await fetchBooking(cleanedId, cleanedMob, false);
    if (ok) {
      setActiveQuery({ bookingId: cleanedId, mobile: cleanedMob });
      const nextParams = new URLSearchParams();
      nextParams.set("booking_id", cleanedId);
      if (cleanedMob) nextParams.set("mobile", cleanedMob);
      setSearchParams(nextParams, { replace: true });
    } else {
      setActiveQuery(null);
    }
  }

  async function handleManualRefresh() {
    if (!activeQuery) return;
    await fetchBooking(activeQuery.bookingId, activeQuery.mobile, true);
    toast.success("Tracking status refreshed.");
  }

  async function handleCancelBooking() {
    if (!booking) return;
    setCancelling(true);
    try {
      const res = await apiFetch<{ message: string; booking: BookingRecord }>(
        `/api/bookings/${encodeURIComponent(booking.booking_id)}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({
            mobile: activeQuery?.mobile || booking.mobile,
            reason: cancelReason.trim() || "Cancelled by customer",
          }),
        }
      );
      applyBookingUpdate(res.booking, false);
      setCancelOpen(false);
      setCancelReason("");
      toast.success(res.message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel booking.");
    } finally {
      setCancelling(false);
    }
  }

  const loadPaymentIntent = React.useCallback(
    async (method: string) => {
      if (!booking) return;
      setLoadingIntent(true);
      try {
        const res = await apiFetch<PaymentIntentResponse>("/api/payments/create-intent", {
          method: "POST",
          body: JSON.stringify({
            booking_id: booking.booking_id,
            mobile: activeQuery?.mobile || booking.mobile,
            payment_method: method,
          }),
        });
        setPayIntent(res);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not generate UPI QR.");
      } finally {
        setLoadingIntent(false);
      }
    },
    [booking, activeQuery]
  );

  function openPayDialog() {
    if (!booking) return;
    const defaultMethod = DIGITAL_METHODS.includes(booking.payment_method)
      ? booking.payment_method
      : "UPI";
    setPayMethod(defaultMethod);
    setTxnRef("");
    setPayOpen(true);
    void loadPaymentIntent(defaultMethod);
  }

  async function handleConfirmPayment() {
    if (!booking) return;
    setConfirmingPay(true);
    try {
      const res = await apiFetch<{ message: string; booking: BookingRecord }>(
        "/api/payments/confirm",
        {
          method: "POST",
          body: JSON.stringify({
            booking_id: booking.booking_id,
            mobile: activeQuery?.mobile || booking.mobile,
            payment_method: payMethod,
            transaction_ref: txnRef.trim(),
          }),
        }
      );
      applyBookingUpdate(res.booking, false);
      setPayOpen(false);
      toast.success(res.message);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Payment confirmation failed.");
    } finally {
      setConfirmingPay(false);
    }
  }

  const isCancelled = booking?.status === "Cancelled";
  const currentStageIdx = booking
    ? ORDER_STAGES.indexOf(booking.status as (typeof ORDER_STAGES)[number])
    : -1;
  const progressPercent =
    !booking || isCancelled
      ? 0
      : Math.max(12, Math.round(((currentStageIdx + 1) / ORDER_STAGES.length) * 100));

  const stagesDisplay = React.useMemo(() => {
    if (!booking) return [];
    if (booking.stages && booking.stages.length === ORDER_STAGES.length) {
      return booking.stages;
    }
    return ORDER_STAGES.map((name, idx) => ({
      name,
      completed: !isCancelled && idx <= currentStageIdx,
      is_current: !isCancelled && name === booking.status,
      timestamp: "",
    }));
  }, [booking, isCancelled, currentStageIdx]);

  return (
    <div className="min-h-screen pb-20">
      {/* Header Banner */}
      <section className="bg-[#051230] text-[#f5f4f0] border-b border-[#f5f4f0]/10">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-3">
              <h1 className="ts-title text-3xl sm:text-4xl text-[#f5f4f0]">
                Track an order
              </h1>
              <p className="max-w-2xl text-sm text-[#f5f4f0]/80 sm:text-base leading-relaxed">
                Status updates from our Sector 107 shop appear here automatically through live
                sync and 8-second refresh checks.
              </p>
            </div>

            {activeQuery && (
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full border border-[#b4cdc2]/45 bg-[#112f2c]/60 px-3.5 py-1.5 text-xs font-semibold text-[#d5e6de]">
                  <span className="relative flex size-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#b4cdc2] opacity-75" />
                    <span className="relative inline-flex size-2.5 rounded-full bg-[#b4cdc2]" />
                  </span>
                  {liveSyncState === "sse" ? "Live updates on" : "Auto-refresh on"}
                </span>
                <Button
                  type="button"
                  variant="outlineLight"
                  size="sm"
                  onClick={handleManualRefresh}
                >
                  <RefreshCw className="size-3.5" />
                  Refresh
                </Button>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 -mt-6 space-y-8 sm:px-6 lg:px-8 relative z-10">
        {/* Lookup Card */}
        <Card className="shadow-sm border-border">
          <CardContent className="p-6">
            <form
              onSubmit={handleTrackSubmit}
              className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end"
            >
              <div className="space-y-1.5">
                <Label htmlFor="track-booking-id">Booking ID</Label>
                <Input
                  id="track-booking-id"
                  placeholder="e.g. DW-2612-ABC123"
                  value={bookingIdInput}
                  onChange={(e) => setBookingIdInput(e.target.value.toUpperCase())}
                  className="font-mono"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="track-mobile">
                  Registered Mobile {meta.customer ? "(Optional while signed in)" : "*"}
                </Label>
                <Input
                  id="track-mobile"
                  type="tel"
                  placeholder="10-digit mobile number"
                  value={mobileInput}
                  onChange={(e) => setMobileInput(e.target.value)}
                />
              </div>
              <Button type="submit" variant="aqua" size="default" disabled={loading} className="h-10">
                {loading ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Search className="size-4" />
                )}
                Track an order
              </Button>
            </form>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
              >
                <AlertTriangle className="size-4 shrink-0" />
                {error}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
              <span>
                {meta.customer
                  ? `Signed in as ${meta.customer.name}. You can track your orders using just the Booking ID.`
                  : "Enter the Booking ID & mobile number from your booking confirmation or WhatsApp receipt."}
              </span>
              {lastSyncedAt && (
                <span className="font-mono text-[11px]">
                  Last synced: {formatDateTime(lastSyncedAt)}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Empty State */}
        {!booking && !loading && (
          <Card className="border-dashed">
            <CardContent className="flex flex-col items-center justify-center gap-4 py-14 text-center">
              <span className="flex size-14 items-center justify-center rounded-2xl bg-secondary text-[#006d7a] dark:text-[#b5d1cc]">
                <Package className="size-7" />
              </span>
              <div className="space-y-1">
                <h2 className="font-display text-lg font-bold">Enter a Booking ID to track</h2>
                <p className="max-w-md text-sm text-muted-foreground">
                  Paste your <span className="font-mono font-semibold text-foreground">DW-</span>{" "}
                  reference above to monitor pickup, eco-cleaning, quality inspection, and doorstep
                  delivery in real time.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-3">
                <Button asChild variant="outline" size="sm">
                  <Link to="/orders">View order history</Link>
                </Button>
                <Button asChild variant="aqua" size="sm">
                  <Link to="/book">Book a pickup</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Active Booking Tracking View */}
        {booking && (
          <div className="space-y-6">
            {/* Cancelled Banner */}
            {isCancelled && (
              <div
                role="alert"
                className="flex flex-col gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 p-5 text-destructive sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-start gap-3">
                  <XCircle className="mt-0.5 size-6 shrink-0" />
                  <div>
                    <h2 className="font-display text-base font-bold">
                      This booking is cancelled
                    </h2>
                    <p className="text-sm opacity-90">
                      {(booking as BookingRecord & { cancellation_reason?: string })
                        .cancellation_reason ||
                        "This pickup request is cancelled. No garments will be collected."}
                    </p>
                  </div>
                </div>
                <Button asChild variant="outline" size="sm" className="border-destructive/40 text-destructive shrink-0">
                  <Link to="/book">Book a pickup</Link>
                </Button>
              </div>
            )}

            {/* 7-Stage Stepper Card */}
            <Card className="overflow-hidden">
              <CardHeader className="border-b border-border bg-muted/40 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-lg font-bold tracking-wide text-[#051230] dark:text-[#b5d1cc]">
                      {booking.booking_id}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label="Copy Booking ID"
                      className="size-7"
                      onClick={() => {
                        navigator.clipboard?.writeText(booking.booking_id);
                        toast.success(`Copied ${booking.booking_id}`);
                      }}
                    >
                      <Copy className="size-3.5" />
                    </Button>
                    <OrderStatusBadge status={booking.status} />
                    <PaymentStatusBadge status={booking.payment_status} />
                  </div>

                  {!isCancelled && (
                    <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground tabular-nums">
                      <span>Stage Progress</span>
                      <span className="font-display text-sm font-bold text-foreground">
                        {currentStageIdx + 1} / {ORDER_STAGES.length}
                      </span>
                    </div>
                  )}
                </div>
                {!isCancelled && (
                  <div className="mt-3">
                    <Progress value={progressPercent} className="[&>div]:bg-none [&>div]:bg-[#006d7a] dark:[&>div]:bg-[#0093a5]" />
                  </div>
                )}
              </CardHeader>

              <CardContent className="p-6">
                {/* Horizontal on lg+, Vertical on mobile/tablet */}
                <ol className="grid grid-cols-1 gap-4 lg:grid-cols-7 lg:gap-2">
                  {stagesDisplay.map((stage, idx) => {
                    const completed = stage.completed;
                    const isCurrent = stage.is_current;
                    return (
                      <li
                        key={stage.name}
                        className={cn(
                          "relative flex items-start gap-3 rounded-xl p-2.5 transition-all lg:flex-col lg:items-center lg:text-center",
                          isCurrent && "bg-[#e4ecea]/75 dark:bg-[#152544]"
                        )}
                      >
                        <div className="relative flex flex-col items-center lg:w-full">
                          {/* Connector line (desktop) */}
                          {idx < stagesDisplay.length - 1 && (
                            <span
                              aria-hidden="true"
                              className={cn(
                                "hidden lg:block absolute left-1/2 top-4 h-0.5 w-full -z-0",
                                completed && stagesDisplay[idx + 1]?.completed
                                  ? "bg-[#006d7a] dark:bg-[#0093a5]"
                                  : completed
                                    ? "bg-[#006d7a] dark:bg-[#0093a5]/50"
                                    : "bg-border"
                              )}
                            />
                          )}
                          {/* Circle icon */}
                          <span
                            className={cn(
                              "relative z-10 flex size-8 shrink-0 items-center justify-center rounded-full border-2 text-xs font-bold transition-all",
                              isCancelled && !completed
                                ? "border-border bg-muted text-muted-foreground"
                                : isCurrent
                                  ? "border-[#006d7a] dark:border-[#0093a5] bg-[#006d7a] dark:bg-[#0093a5] text-[#f5f4f0] dark:text-[#051230] ring-2 ring-[#006d7a]/25 dark:ring-[#0093a5]/30"
                                  : completed
                                    ? "border-[#112f2c] dark:border-[#b4cdc2] bg-[#112f2c] dark:bg-[#b4cdc2] text-[#f5f4f0] dark:text-[#051230]"
                                    : "border-border bg-card text-muted-foreground"
                            )}
                          >
                            {completed && !isCurrent ? (
                              <Check className="size-4" />
                            ) : (
                              <span className="tabular-nums">{idx + 1}</span>
                            )}
                          </span>
                        </div>

                        <div className="min-w-0 flex-1 lg:mt-1">
                          <div
                            className={cn(
                              "text-xs font-bold leading-tight",
                              isCurrent
                                ? "text-[#006d7a] dark:text-[#b5d1cc]"
                                : completed
                                  ? "text-foreground"
                                  : "text-muted-foreground"
                            )}
                          >
                            {stage.name}
                          </div>
                          <div className="mt-0.5 text-[10px] text-muted-foreground tabular-nums">
                            {stage.timestamp
                              ? formatDateTime(stage.timestamp)
                              : isCurrent
                                ? "In progress"
                                : "Pending"}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ol>
              </CardContent>
            </Card>

            {/* Two-Column Details Grid */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              {/* Left: Order & Valet Card */}
              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Package className="size-5 text-[#006d7a] dark:text-[#0093a5]" />
                    Order and pickup details
                  </CardTitle>
                  <CardDescription>
                    Invoice{" "}
                    <span className="font-mono font-medium text-foreground">
                      {booking.invoice_number || "Pending"}
                    </span>{" "}
                    • Placed {formatDateTime(booking.created_at)}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-5">
                  {/* Valet & Schedule Summary */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <CalendarClock className="size-3.5 text-[#006d7a] dark:text-[#0093a5]" />
                        Pickup Slot
                      </div>
                      <div className="mt-1 text-sm font-semibold">{booking.pickup_date}</div>
                      <div className="text-xs text-muted-foreground">
                        {booking.pickup_slot_confirmed || booking.pickup_time}
                      </div>
                    </div>

                    <div className="rounded-xl border border-border bg-muted/35 p-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <UserCheck className="size-3.5 text-[#112f2c] dark:text-[#b4cdc2]" />
                        Assigned Valet
                      </div>
                      <div className="mt-1 text-sm font-semibold">
                        {booking.assigned_staff || "Awaiting assignment"}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {booking.delivery_slot_confirmed
                          ? `Delivery: ${booking.delivery_slot_confirmed}`
                          : booking.delivery_preference}
                      </div>
                    </div>
                  </div>

                  {/* Addresses */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1 font-medium text-muted-foreground">
                        <MapPin className="size-3.5 text-[#006d7a] dark:text-[#0093a5]" />
                        Pickup Address
                      </div>
                      <p className="text-foreground leading-relaxed">{booking.pickup_address}</p>
                    </div>
                    <div className="space-y-1">
                      <div className="inline-flex items-center gap-1 font-medium text-muted-foreground">
                        <MapPin className="size-3.5 text-[#112f2c] dark:text-[#b4cdc2]" />
                        Delivery Address
                      </div>
                      <p className="text-foreground leading-relaxed">{booking.delivery_address}</p>
                    </div>
                  </div>

                  {booking.special_instructions && (
                    <div className="rounded-lg border border-border bg-muted/30 px-3.5 py-2.5 text-xs">
                      <span className="font-semibold text-foreground">Instructions: </span>
                      <span className="text-muted-foreground">{booking.special_instructions}</span>
                    </div>
                  )}

                  <Separator />

                  {/* Line Items */}
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-muted-foreground">
                      Garment &amp; Service Breakdown ({booking.total_quantity} items)
                    </div>
                    <div className="space-y-1.5 text-sm tabular-nums">
                      {booking.items.map((item) => (
                        <div key={item.id} className="flex justify-between gap-2">
                          <span>
                            {item.service_name}{" "}
                            <span className="text-xs text-muted-foreground">
                              × {item.quantity} {item.unit} @ {formatCurrency(item.unit_price)}
                            </span>
                          </span>
                          <span className="font-semibold">{formatCurrency(item.line_total)}</span>
                        </div>
                      ))}
                    </div>
                    <Separator className="my-2" />
                    <div className="space-y-1 text-xs tabular-nums text-muted-foreground">
                      <div className="flex justify-between">
                        <span>Subtotal</span>
                        <span>{formatCurrency(booking.subtotal)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span>Delivery ({booking.delivery_preference})</span>
                        <span>
                          {booking.delivery_fee === 0
                            ? "FREE"
                            : formatCurrency(booking.delivery_fee)}
                        </span>
                      </div>
                      {booking.discount_amount > 0 && (
                        <div className="flex justify-between text-[#112f2c] dark:text-[#b4cdc2]">
                          <span>Discount ({booking.coupon_code})</span>
                          <span>−{formatCurrency(booking.discount_amount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span>GST ({meta.tax_rate_percent}%)</span>
                        <span>{formatCurrency(booking.tax_amount)}</span>
                      </div>
                    </div>
                    <div className="flex items-baseline justify-between border-t border-border pt-2.5">
                      <div>
                        <span className="font-display text-base font-bold">Total</span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          ({booking.payment_method}
                          {booking.payment_reference ? ` • ${booking.payment_reference}` : ""})
                        </span>
                      </div>
                      <span className="font-display text-xl font-semibold text-[#051230] dark:text-[#b5d1cc] tabular-nums">
                        {formatCurrency(booking.total_amount)}
                      </span>
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap gap-2.5 pt-2">
                    {booking.payment_status !== "Paid" && !isCancelled && (
                      <Button type="button" variant="aqua" onClick={openPayDialog}>
                        <QrCode className="size-4" />
                        Pay with UPI or QR
                      </Button>
                    )}
                    <Button asChild variant="outline">
                      <a href={booking.invoice_url} target="_blank" rel="noreferrer">
                        <FileText className="size-4" />
                        Download invoice
                        <ExternalLink className="size-3" />
                      </a>
                    </Button>
                    <Button asChild variant="whatsapp">
                      <a href={booking.whatsapp_url} target="_blank" rel="noreferrer">
                        <MessageCircle className="size-4" />
                        Message on WhatsApp
                      </a>
                    </Button>
                    {booking.can_cancel ? (
                      <Button
                        type="button"
                        variant="outline"
                        className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive hover:border-destructive"
                        onClick={() => setCancelOpen(true)}
                      >
                        <XCircle className="size-4" />
                        Cancel booking
                      </Button>
                    ) : !isCancelled ? (
                      <div className="flex w-full items-center gap-1.5 text-xs text-muted-foreground pt-1">
                        <ShieldAlert className="size-3.5 shrink-0" />
                        Cancellation policy: Unavailable once clothes are collected from your doorstep.
                      </div>
                    ) : null}
                  </div>
                </CardContent>
              </Card>

              {/* Right: Status history */}
              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <History className="size-5 text-[#112f2c] dark:text-[#b4cdc2]" />
                    Status history
                  </CardTitle>
                  <CardDescription>
                    Every status update logged by our shop team.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {booking.history && booking.history.length > 0 ? (
                    <ol className="relative space-y-5 border-l-2 border-border pl-5 ml-2">
                      {[...booking.history].reverse().map((entry, idx) => (
                        <li key={entry.id} className="relative">
                          <span
                            className={cn(
                              "absolute -left-[27px] top-1 flex size-3.5 items-center justify-center rounded-full border-2 bg-card",
                              idx === 0
                                ? "border-[#006d7a] dark:border-[#0093a5] ring-4 ring-[#006d7a]/15 dark:ring-[#0093a5]/25"
                                : "border-[#112f2c] dark:border-[#b4cdc2]"
                            )}
                          >
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                idx === 0 ? "bg-[#006d7a] dark:bg-[#0093a5]" : "bg-[#112f2c] dark:bg-[#b4cdc2]"
                              )}
                            />
                          </span>
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <OrderStatusBadge status={entry.status} showIcon={false} />
                              <span className="text-[11px] font-mono text-muted-foreground">
                                {formatDateTime(entry.created_at)}
                              </span>
                            </div>
                            {entry.note && (
                              <p className="text-xs text-foreground leading-relaxed">
                                {entry.note}
                              </p>
                            )}
                            <p className="text-[11px] text-muted-foreground">
                              Updated by: {entry.updated_by || "DRY WASH"}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ol>
                  ) : (
                    <p className="text-sm text-muted-foreground">No status updates recorded yet.</p>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}
      </div>

      {/* Cancel Confirmation Dialog */}
      <Dialog open={cancelOpen} onOpenChange={setCancelOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel booking {booking?.booking_id}?</DialogTitle>
            <DialogDescription>
              Cancellations are free before your clothes are collected. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="cancel-reason">Reason (optional)</Label>
            <Textarea
              id="cancel-reason"
              placeholder="Schedule changed, need a different pickup slot..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCancelOpen(false)}>
              Keep booking
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleCancelBooking}
              disabled={cancelling}
            >
              {cancelling ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <XCircle className="size-4" />
              )}
              Cancel booking
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Pay Now UPI / QR Dialog */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Complete Payment</DialogTitle>
            <DialogDescription>
              Order{" "}
              <span className="font-mono font-semibold text-foreground">
                {booking?.booking_id}
              </span>{" "}
              — Amount due:{" "}
              <span className="font-semibold text-foreground tabular-nums">
                {formatCurrency(booking?.total_amount)}
              </span>
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="pay-method-select">Payment Method</Label>
              <NativeSelect
                id="pay-method-select"
                value={payMethod}
                onChange={(e) => {
                  const next = e.target.value;
                  setPayMethod(next);
                  void loadPaymentIntent(next);
                }}
              >
                {DIGITAL_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
                <option value="Cash on Delivery">Cash on Delivery</option>
              </NativeSelect>
            </div>

            {payMethod === "Cash on Delivery" ? (
              <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/40 p-4 text-sm">
                <Banknote className="mt-0.5 size-5 shrink-0 text-[#112f2c] dark:text-[#b4cdc2]" />
                <p className="text-muted-foreground">
                  Cash on Delivery remains marked <strong className="text-foreground">Unpaid</strong>{" "}
                  until physical collection by our valet at pickup or delivery.
                </p>
              </div>
            ) : loadingIntent ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="size-6 animate-spin text-[#006d7a] dark:text-[#0093a5]" />
              </div>
            ) : payIntent ? (
              <div className="space-y-4 rounded-xl border border-[#b5d1cc] dark:border-[#2e456e] bg-[#e4ecea]/50 p-4 dark:bg-[#152544]/55">
                <div className="flex flex-col items-center gap-3 text-center">
                  <div className="rounded-xl border border-border bg-white p-3 shadow-sm">
                    <img
                      src={qrSvgToDataUri(payIntent.qr_svg)}
                      alt={`UPI QR for ${payIntent.booking_id}`}
                      className="size-44 block"
                    />
                  </div>
                  <div className="space-y-1">
                    <p className="text-xs text-muted-foreground">
                      Scan with any UPI app or pay to{" "}
                      <span className="font-mono font-semibold text-foreground">
                        {payIntent.upi_vpa}
                      </span>
                    </p>
                    {payIntent.gateway_test_mode && payMethod === "Online Payment Gateway" && (
                      <Badge variant="warning" className="text-[10px]">
                        <CreditCard className="mr-1 size-3" />
                        Test Mode — No real card details collected
                      </Badge>
                    )}
                  </div>
                  <Button asChild variant="outline" size="sm">
                    <a href={payIntent.upi_uri}>
                      <Smartphone className="size-3.5" />
                      Open UPI app
                    </a>
                  </Button>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="pay-utr">UTR / Transaction Reference (optional)</Label>
                  <Input
                    id="pay-utr"
                    placeholder="e.g. 436123456789"
                    value={txnRef}
                    onChange={(e) => setTxnRef(e.target.value)}
                    className="font-mono text-xs"
                  />
                </div>
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setPayOpen(false)}>
              Close
            </Button>
            <Button
              type="button"
              variant="aqua"
              onClick={handleConfirmPayment}
              disabled={confirmingPay}
            >
              {confirmingPay ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <CheckCircle2 className="size-4" />
              )}
              Confirm payment
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
