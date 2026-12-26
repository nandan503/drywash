import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowRight,
  Calculator,
  Check,
  Clock,
  Copy,
  Minus,
  Plus,
  Tag,
  Truck,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { NativeSelect, Separator, Skeleton } from "@/components/ui/controls";
import { useApp } from "@/components/AppContext";
import { ApiError, apiFetch, type CouponItem, type ServiceItem } from "@/lib/api";
import { resolveServiceImage } from "@/lib/constants";
import { formatCurrency, formatCurrencyCompact } from "@/lib/utils";

const SERVICE_TABS = [
  { id: "All", label: "All" },
  { id: "Everyday", label: "Everyday" },
  { id: "Tailored", label: "Tailored" },
  { id: "Footwear", label: "Footwear" },
  { id: "Home Care", label: "Home Care" },
  { id: "Express", label: "Express" },
] as const;

type ServiceTabId = (typeof SERVICE_TABS)[number]["id"];

function matchesCategoryTab(service: ServiceItem, tab: ServiceTabId): boolean {
  if (tab === "All") return true;
  const hay = `${service.slug} ${service.category} ${service.name} ${service.badge}`.toLowerCase();
  switch (tab) {
    case "Everyday":
      return hay.includes("wash") || hay.includes("everyday") || hay.includes("iron") || hay.includes("crisp");
    case "Tailored":
      return hay.includes("dry") || hay.includes("tailored") || hay.includes("formal") || hay.includes("couture") || hay.includes("premium") || hay.includes("heritage");
    case "Footwear":
      return hay.includes("shoe") || hay.includes("footwear") || hay.includes("sneaker");
    case "Home Care":
      return hay.includes("blanket") || hay.includes("quilt") || hay.includes("bedding") || hay.includes("curtain") || hay.includes("drapery") || hay.includes("home");
    case "Express":
      return hay.includes("express") || hay.includes("priority") || hay.includes("same-day") || service.turnaround.toLowerCase().includes("6 hour");
    default:
      return true;
  }
}

interface ServicesResponse {
  services: ServiceItem[];
  delivery_options?: Record<string, number>;
}

interface CouponValidationResponse {
  valid: boolean;
  code: string;
  title: string;
  discount_amount: number;
  message: string;
}

function copyCode(code: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(code);
  }
  return new Promise((resolve, reject) => {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = code;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(textarea);
      if (ok) resolve();
      else reject(new Error("Copy failed"));
    } catch (err) {
      reject(err);
    }
  });
}

export function ServicesPage() {
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState<ServiceTabId>("All");

  useEffect(() => {
    let active = true;
    apiFetch<ServicesResponse>("/api/services")
      .then((res) => {
        if (!active) return;
        setServices(res.services || []);
        setError("");
      })
      .catch(() => {
        if (!active) return;
        setError("Unable to load services from the server. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="flex flex-col">
      {/* Banner */}
      <section className="border-b border-border bg-background py-14 sm:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h1 className="ts-title text-4xl text-foreground sm:text-5xl">
            Laundry and cleaning services
          </h1>
          <p className="mt-3 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Browse every service from the DRY WASH rate card. Each order washes in its own drum
            batch with listed turnaround times.
          </p>
        </div>
      </section>

      {/* Filter Tabs + Grid */}
      <section className="bg-surface-low py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(value as ServiceTabId)}
            className="w-full"
          >
            <div className="overflow-x-auto pb-2">
              <TabsList className="h-auto w-max min-w-full justify-start gap-1 p-1.5 sm:w-auto sm:min-w-0">
                {SERVICE_TABS.map((tab) => {
                  const count = services.filter((s) => matchesCategoryTab(s, tab.id)).length;
                  return (
                    <TabsTrigger key={tab.id} value={tab.id} className="gap-2 px-4 py-2">
                      <span>{tab.label}</span>
                      {!loading ? (
                        <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums text-muted-foreground">
                          {count}
                        </span>
                      ) : null}
                    </TabsTrigger>
                  );
                })}
              </TabsList>
            </div>

            {SERVICE_TABS.map((tab) => {
              const filtered = services.filter((s) => matchesCategoryTab(s, tab.id));
              return (
                <TabsContent key={tab.id} value={tab.id} className="mt-8">
                  {loading ? (
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                      {Array.from({ length: 6 }).map((_, idx) => (
                        <Card key={idx} className="overflow-hidden">
                          <Skeleton className="aspect-[16/10] w-full rounded-none" />
                          <CardContent className="space-y-3 p-6">
                            <Skeleton className="h-4 w-28" />
                            <Skeleton className="h-6 w-2/3" />
                            <Skeleton className="h-12 w-full" />
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  ) : error ? (
                    <Card className="p-8 text-center">
                      <p className="text-sm text-muted-foreground">{error}</p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-4"
                        onClick={() => window.location.reload()}
                      >
                        Retry
                      </Button>
                    </Card>
                  ) : filtered.length === 0 ? (
                    <Card className="border-dashed p-10 text-center">
                      <p className="font-display text-lg font-semibold text-navy dark:text-white">
                        No services in {tab.label}
                      </p>
                      <p className="mt-1 text-sm text-muted-foreground">
                        Try selecting All to view every active treatment.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-4"
                        onClick={() => setActiveTab("All")}
                      >
                        View All Services
                      </Button>
                    </Card>
                  ) : (
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                      {filtered.map((service) => (
                        <Card
                          key={service.id}
                          className="group flex flex-col overflow-hidden hover:border-[#051230]/40 dark:hover:border-[#97acc8]/50"
                        >
                          <div className="relative aspect-[16/10] overflow-hidden bg-muted">
                            <img
                              src={resolveServiceImage(service.slug, service.image_url)}
                              alt={service.name}
                              loading="lazy"
                              className="size-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                            />
                            <div className="absolute left-3.5 top-3.5">
                              <Badge
                                variant="aqua"
                                className="bg-card/95 text-foreground"
                              >
                                <Clock className="mr-1 size-3" />
                                {service.turnaround}
                              </Badge>
                            </div>
                          </div>

                          <CardContent className="flex flex-1 flex-col p-6">
                            <p className="text-xs font-medium text-muted-foreground">
                              {service.category}
                            </p>
                            <h2 className="ts-title mt-1 text-xl text-foreground">
                              {service.name}
                            </h2>
                            <p className="mt-2 text-sm font-medium text-foreground/90">
                              {service.tagline}
                            </p>
                            <p className="mt-2 flex-1 text-xs leading-relaxed text-muted-foreground">
                              {service.description}
                            </p>

                            <div className="mt-6 flex items-end justify-between gap-3 border-t border-border pt-4">
                              <div>
                                <p className="font-mono text-xl font-semibold tabular-nums text-foreground">
                                  {formatCurrencyCompact(service.price)}
                                </p>
                                <p className="text-xs text-muted-foreground">{service.unit}</p>
                              </div>
                              <Button size="sm" asChild>
                                <Link to={`/book?service=${encodeURIComponent(service.slug)}`}>
                                  Book service
                                  <ArrowRight className="size-3.5" />
                                </Link>
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  )}
                </TabsContent>
              );
            })}
          </Tabs>

          {/* Bottom Helper Banner */}
          <Card className="mt-12 border-[#051230] bg-[#051230] text-[#f5f4f0]">
            <CardContent className="flex flex-col items-start justify-between gap-6 p-7 sm:flex-row sm:items-center sm:p-9">
              <div>
                <h3 className="ts-title text-2xl text-[#f5f4f0]">
                  Want a GST-inclusive total before booking?
                </h3>
                <p className="mt-1.5 text-sm text-[#b5d1cc]">
                  Compare delivery options, test coupon codes, and read the full rate table.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button variant="aqua" asChild>
                  <Link to="/pricing">
                    Estimate cost
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button variant="outlineLight" asChild>
                  <Link to="/book">Book a pickup</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}

export function PricingPage() {
  const { meta } = useApp();
  const taxRate = Number(meta?.tax_rate_percent ?? 5);

  const [services, setServices] = useState<ServiceItem[]>([]);
  const [deliveryOptions, setDeliveryOptions] = useState<Record<string, number>>({});
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Cost estimator state
  const [selectedSlug, setSelectedSlug] = useState("");
  const [quantity, setQuantity] = useState<number>(4);
  const [selectedDelivery, setSelectedDelivery] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    title: string;
    discountAmount: number;
  } | null>(null);
  const [couponStatus, setCouponStatus] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [copiedCode, setCopiedCode] = useState("");
  const lastValidatedRef = useRef<{ code: string; subtotal: number } | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      apiFetch<ServicesResponse>("/api/services"),
      apiFetch<{ coupons: CouponItem[] }>("/api/coupons").catch(() => ({ coupons: [] })),
    ])
      .then(([svcRes, cpnRes]) => {
        if (!active) return;
        const list = svcRes.services || [];
        const tiers = svcRes.delivery_options || { "Standard (48h Doorstep)": 0 };
        setServices(list);
        setDeliveryOptions(tiers);
        setCoupons(cpnRes.coupons || []);
        if (list.length > 0) setSelectedSlug(list[0].slug);
        const tierKeys = Object.keys(tiers);
        if (tierKeys.length > 0) setSelectedDelivery(tierKeys[0]);
        setError("");
      })
      .catch(() => {
        if (!active) return;
        setError("Unable to load live pricing data. Please try again.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const selectedService = useMemo(
    () => services.find((s) => s.slug === selectedSlug) || services[0] || null,
    [services, selectedSlug]
  );

  const safeQty = Math.max(1, Number.isFinite(quantity) ? Math.floor(quantity) : 1);
  const subtotal = selectedService ? Number((selectedService.price * safeQty).toFixed(2)) : 0;
  const deliveryFee = selectedDelivery ? Number(deliveryOptions[selectedDelivery] ?? 0) : 0;
  const discountAmount = appliedCoupon ? appliedCoupon.discountAmount : 0;
  // Matches backend POST /api/bookings taxable formula: max(0, subtotal - discount + delivery_fee)
  const taxable = Math.max(0, subtotal - discountAmount + deliveryFee);
  const gstAmount = Number((taxable * (taxRate / 100)).toFixed(2));
  const totalAmount = Number((taxable + gstAmount).toFixed(2));

  // Re-validate applied coupon only when subtotal changes after validation
  useEffect(() => {
    if (!appliedCoupon) return;
    if (
      lastValidatedRef.current &&
      lastValidatedRef.current.code === appliedCoupon.code &&
      lastValidatedRef.current.subtotal === subtotal
    ) {
      return;
    }
    let cancelled = false;
    apiFetch<CouponValidationResponse>("/api/coupons/validate", {
      method: "POST",
      body: JSON.stringify({ code: appliedCoupon.code, subtotal }),
    })
      .then((res) => {
        if (cancelled) return;
        if (res.valid) {
          lastValidatedRef.current = { code: res.code, subtotal };
          setAppliedCoupon({
            code: res.code,
            title: res.title,
            discountAmount: res.discount_amount,
          });
          setCouponStatus({ type: "success", message: res.message });
        }
      })
      .catch((err) => {
        if (cancelled) return;
        lastValidatedRef.current = null;
        setAppliedCoupon(null);
        const msg = err instanceof ApiError ? err.message : "Coupon no longer applies to this subtotal.";
        setCouponStatus({ type: "error", message: msg });
      });
    return () => {
      cancelled = true;
    };
  }, [subtotal, appliedCoupon?.code]);

  const validateCouponCode = async (rawCode: string) => {
    const code = rawCode.trim().toUpperCase();
    if (!code) {
      setCouponStatus({ type: "error", message: "Please enter a coupon code." });
      return;
    }
    setValidatingCoupon(true);
    try {
      const res = await apiFetch<CouponValidationResponse>("/api/coupons/validate", {
        method: "POST",
        body: JSON.stringify({ code, subtotal }),
      });
      if (res.valid) {
        lastValidatedRef.current = { code: res.code, subtotal };
        setCouponInput(res.code);
        setAppliedCoupon({
          code: res.code,
          title: res.title,
          discountAmount: res.discount_amount,
        });
        setCouponStatus({ type: "success", message: res.message });
        toast.success(`Coupon ${res.code} applied`);
      }
    } catch (err) {
      lastValidatedRef.current = null;
      setAppliedCoupon(null);
      const msg = err instanceof ApiError ? err.message : "Could not validate coupon.";
      setCouponStatus({ type: "error", message: msg });
      toast.error(msg);
    } finally {
      setValidatingCoupon(false);
    }
  };

  const clearCoupon = () => {
    lastValidatedRef.current = null;
    setAppliedCoupon(null);
    setCouponInput("");
    setCouponStatus(null);
  };

  const handleCopyCoupon = async (code: string) => {
    try {
      await copyCode(code);
      setCopiedCode(code);
      toast.success(`Copied ${code}`);
      window.setTimeout(() => setCopiedCode((p) => (p === code ? "" : p)), 2000);
    } catch {
      toast.error(`Code: ${code}`);
    }
  };

  const bookHref = useMemo(() => {
    const params = new URLSearchParams();
    if (selectedService) params.set("service", selectedService.slug);
    if (appliedCoupon) params.set("coupon", appliedCoupon.code);
    const qs = params.toString();
    return qs ? `/book?${qs}` : "/book";
  }, [selectedService, appliedCoupon]);

  const deliveryEntries = Object.entries(deliveryOptions);

  return (
    <div className="flex flex-col">
      {/* Banner */}
      <section className="border-b border-border bg-background py-14 sm:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h1 className="ts-title text-4xl text-foreground sm:text-5xl">
            Pricing and cost estimator
          </h1>
          <p className="mt-3 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Live shop rates with {taxRate}% GST, delivery fee comparison, and coupon validation
            before you book a pickup.
          </p>
        </div>
      </section>

      <section className="bg-surface-low py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {error ? (
            <Card className="p-8 text-center">
              <p className="text-sm text-muted-foreground">{error}</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => window.location.reload()}
              >
                Retry
              </Button>
            </Card>
          ) : (
            <div className="grid gap-8 lg:grid-cols-12">
              {/* Left Column: Live Tariff Table + Delivery Tiers */}
              <div className="space-y-8 lg:col-span-7">
                <div>
                  <div className="mb-4 flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-2xl font-bold text-navy dark:text-white">
                        Live Service Tariff
                      </h2>
                      <p className="text-sm text-muted-foreground">
                        Base unit rates before delivery options and {taxRate}% GST.
                      </p>
                    </div>
                  </div>

                  {loading ? (
                    <Card className="space-y-3 p-6">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <Skeleton key={i} className="h-9 w-full" />
                      ))}
                    </Card>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Service</TableHead>
                          <TableHead className="hidden sm:table-cell">Turnaround</TableHead>
                          <TableHead className="text-right">Rate</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {services.map((service) => (
                          <TableRow key={service.id}>
                            <TableCell>
                              <div className="font-semibold text-navy dark:text-white">
                                {service.name}
                              </div>
                              <div className="text-xs text-muted-foreground">{service.category}</div>
                            </TableCell>
                            <TableCell className="hidden sm:table-cell">
                              <Badge variant="outline" className="text-[10px]">
                                {service.turnaround}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right font-mono font-semibold tabular-nums text-navy dark:text-white">
                              {formatCurrencyCompact(service.price)}
                              <span className="block font-sans text-[11px] font-normal text-muted-foreground">
                                {service.unit}
                              </span>
                            </TableCell>
                            <TableCell className="text-right">
                              <Button variant="ghost" size="sm" asChild>
                                <Link to={`/book?service=${encodeURIComponent(service.slug)}`}>
                                  Book
                                  <ArrowRight className="size-3.5" />
                                </Link>
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>

                {/* Delivery Tiers Table */}
                <div>
                  <div className="mb-4 flex items-center gap-2">
                    <Truck className="size-5 text-[#006d7a] dark:text-[#97acc8]" />
                    <h2 className="ts-title text-2xl text-foreground">
                      Delivery options
                    </h2>
                  </div>
                  {loading ? (
                    <Card className="p-6">
                      <Skeleton className="h-28 w-full" />
                    </Card>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Delivery Preference</TableHead>
                          <TableHead className="text-right">Fee</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {deliveryEntries.map(([label, fee]) => (
                          <TableRow key={label}>
                            <TableCell className="font-medium text-foreground">{label}</TableCell>
                            <TableCell className="text-right font-mono font-semibold tabular-nums">
                              {fee === 0 ? (
                                <Badge variant="teal">Complimentary</Badge>
                              ) : (
                                formatCurrency(fee)
                              )}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              </div>

              {/* Right Column: Sticky Cost Estimator */}
              <div className="lg:col-span-5">
                <Card className="sticky top-24 border-border">
                  <CardHeader className="pb-4">
                    <div className="flex items-center gap-2.5">
                      <div className="flex size-10 items-center justify-center rounded-md bg-[#051230] text-[#f5f4f0] dark:bg-[#b5d1cc] dark:text-[#051230]">
                        <Calculator className="size-5" />
                      </div>
                      <div>
                        <CardTitle className="ts-title text-xl text-foreground">
                          Cost estimator
                        </CardTitle>
                        <CardDescription>
                          Includes {taxRate}% GST and coupon check
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-5">
                    <div className="space-y-2">
                      <Label htmlFor="estimator-service">Select Service</Label>
                      <NativeSelect
                        id="estimator-service"
                        value={selectedSlug}
                        onChange={(e) => setSelectedSlug(e.target.value)}
                        disabled={loading}
                      >
                        {services.map((s) => (
                          <option key={s.id} value={s.slug}>
                            {s.name} — {formatCurrencyCompact(s.price)} {s.unit}
                          </option>
                        ))}
                      </NativeSelect>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-2">
                        <Label htmlFor="estimator-qty">
                          Quantity{" "}
                          {selectedService ? (
                            <span className="font-normal text-muted-foreground">
                              ({selectedService.unit})
                            </span>
                          ) : null}
                        </Label>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            aria-label="Decrease quantity"
                            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                          >
                            <Minus className="size-4" />
                          </Button>
                          <Input
                            id="estimator-qty"
                            type="number"
                            min={1}
                            max={999}
                            value={quantity}
                            onChange={(e) => {
                              const parsed = parseInt(e.target.value, 10);
                              setQuantity(Number.isNaN(parsed) ? 1 : Math.max(1, Math.min(999, parsed)));
                            }}
                            className="text-center font-mono font-semibold tabular-nums"
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            aria-label="Increase quantity"
                            onClick={() => setQuantity((q) => Math.min(999, q + 1))}
                          >
                            <Plus className="size-4" />
                          </Button>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label htmlFor="estimator-delivery">Delivery Tier</Label>
                        <NativeSelect
                          id="estimator-delivery"
                          value={selectedDelivery}
                          onChange={(e) => setSelectedDelivery(e.target.value)}
                          disabled={loading}
                        >
                          {deliveryEntries.map(([label, fee]) => (
                            <option key={label} value={label}>
                              {label} ({fee === 0 ? "Free" : formatCurrencyCompact(fee)})
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                    </div>

                    {/* Coupon Validation */}
                    <div className="space-y-2">
                      <Label htmlFor="estimator-coupon">Promotional Coupon</Label>
                      <div className="flex gap-2">
                        <Input
                          id="estimator-coupon"
                          placeholder="e.g. DRYWASH15"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void validateCouponCode(couponInput);
                            }
                          }}
                          className="font-mono uppercase tracking-wider"
                        />
                        {appliedCoupon ? (
                          <Button
                            type="button"
                            variant="outline"
                            onClick={clearCoupon}
                            title="Remove coupon"
                          >
                            <X className="size-4" />
                            Clear
                          </Button>
                        ) : (
                          <Button
                            type="button"
                            variant="default"
                            disabled={validatingCoupon || loading}
                            onClick={() => void validateCouponCode(couponInput)}
                          >
                            {validatingCoupon ? "Checking..." : "Apply"}
                          </Button>
                        )}
                      </div>
                      {couponStatus ? (
                        <p
                          className={`text-xs font-medium ${
                            couponStatus.type === "success"
                              ? "text-[#112f2c] dark:text-[#b4cdc2]"
                              : "text-destructive"
                          }`}
                        >
                          {couponStatus.message}
                        </p>
                      ) : null}
                    </div>

                    <Separator />

                    {/* Itemized Live Breakdown */}
                    <div className="space-y-2.5 text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">
                          Subtotal ({safeQty} × {formatCurrency(selectedService?.price || 0)})
                        </span>
                        <span className="font-mono font-medium tabular-nums">
                          {formatCurrency(subtotal)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Delivery Fee</span>
                        <span className="font-mono font-medium tabular-nums">
                          {deliveryFee === 0 ? "₹0.00" : formatCurrency(deliveryFee)}
                        </span>
                      </div>
                      {discountAmount > 0 ? (
                        <div className="flex items-center justify-between text-[#112f2c] dark:text-[#b4cdc2]">
                          <span className="inline-flex items-center gap-1.5 font-medium">
                            <Tag className="size-3.5" />
                            Discount ({appliedCoupon?.code})
                          </span>
                          <span className="font-mono font-semibold tabular-nums">
                            −{formatCurrency(discountAmount)}
                          </span>
                        </div>
                      ) : null}
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">GST ({taxRate}%)</span>
                        <span className="font-mono font-medium tabular-nums">
                          {formatCurrency(gstAmount)}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-md bg-surface-low p-4">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-semibold text-muted-foreground">
                          Estimated total
                        </span>
                        <span className="font-mono text-2xl font-semibold tabular-nums text-foreground">
                          {formatCurrency(totalAmount)}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Final total is verified server-side when you confirm pickup.
                      </p>
                    </div>

                    <Button size="lg" className="w-full" asChild>
                      <Link to={bookHref}>
                        Book a pickup
                        <ArrowRight className="size-4" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {/* Active Coupons Section */}
          {coupons.length > 0 ? (
            <div className="mt-16">
              <div className="mb-6">
                <h2 className="ts-title text-2xl text-foreground sm:text-3xl">
                  Active discount codes
                </h2>
              </div>

              <div className="grid gap-5 md:grid-cols-2">
                {coupons.map((coupon) => (
                  <Card
                    key={coupon.id}
                    className="flex flex-col justify-between p-6 hover:border-[#051230]/40 dark:hover:border-[#97acc8]/50"
                  >
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center rounded-md border border-dashed border-[#051230]/40 bg-secondary px-3 py-1 font-mono text-sm font-semibold tabular-nums text-secondary-foreground dark:border-[#97acc8]/50">
                          {coupon.code}
                        </span>
                        <Badge variant="teal">
                          {coupon.discount_type === "percent"
                            ? `${coupon.discount_value}% off`
                            : `${formatCurrencyCompact(coupon.discount_value)} off`}
                        </Badge>
                      </div>
                      <h3 className="ts-title mt-4 text-lg text-foreground">
                        {coupon.title}
                      </h3>
                      <p className="mt-1 text-sm text-muted-foreground">{coupon.description}</p>
                      <p className="mt-2 text-xs font-medium tabular-nums text-muted-foreground">
                        Minimum order {formatCurrencyCompact(coupon.min_order_amount)}
                        {coupon.max_discount > 0
                          ? ` • Max discount ${formatCurrencyCompact(coupon.max_discount)}`
                          : ""}
                      </p>
                    </div>
                    <div className="mt-5 flex flex-wrap gap-2.5 border-t border-border pt-4">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void handleCopyCoupon(coupon.code)}
                      >
                        {copiedCode === coupon.code ? (
                          <>
                            <Check className="size-3.5" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="size-3.5" />
                            Copy code
                          </>
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => void validateCouponCode(coupon.code)}
                      >
                        Apply in estimator
                      </Button>
                      <Button size="sm" asChild>
                        <Link to={`/book?coupon=${encodeURIComponent(coupon.code)}`}>
                          Use code
                          <ArrowRight className="size-3.5" />
                        </Link>
                      </Button>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
