import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/controls";
import { useApp } from "@/components/AppContext";
import { apiFetch, type CouponItem, type ServiceItem } from "@/lib/api";
import { BRAND, ORDER_STAGES, resolveServiceImage } from "@/lib/constants";
import { formatCurrencyCompact } from "@/lib/utils";

const STAGE_DETAILS: Record<string, { detail: string; image: string; alt: string }> = {
  "Booking Received": {
    detail:
      "You pick the services, pickup date, and two-hour slot. We save your booking with a DW- reference ID you can track right away.",
    image: "/images/hero-atelier.jpg",
    alt: "Sorted garments ready for pickup processing at DRY WASH",
  },
  "Pickup Scheduled": {
    detail:
      "Our Sector 107 staff confirms your slot and visits Shop No. 4 nearby streets or Lotus 300 towers to collect your bag.",
    image: "/images/service-wash-fold.jpg",
    alt: "Folded everyday cotton garments prepared in stacks",
  },
  "Clothes Received": {
    detail:
      "We count every item, check pockets and care labels, and note any stains before washing or dry cleaning begins.",
    image: "/images/about-atelier.jpg",
    alt: "DRY WASH intake desk and garment sorting area in Sector 107",
  },
  "Cleaning in Progress": {
    detail:
      "Your order runs in its own drum batch using softened water or perc-free solvent, kept separate from other households.",
    image: "/images/service-dry-clean.jpg",
    alt: "Pressed wool suit jacket during dry cleaning care",
  },
  "Quality Check": {
    detail:
      "After cleaning and steam finishing, staff inspect seams, collars, and cuffs under bright light before packing.",
    image: "/images/service-steam-iron.jpg",
    alt: "Shirt collar smoothed with a steam press on a padded board",
  },
  "Ready for Delivery": {
    detail:
      "Clean clothes are folded or hung in breathable covers. Your final invoice and UPI QR code appear in Track an order.",
    image: "/images/service-blanket-care.jpg",
    alt: "Freshly laundered and folded cotton bedding and blanket",
  },
  Delivered: {
    detail:
      "We drop off your order at the delivery address you entered and mark the final stage with a timestamp.",
    image: "/images/service-curtain-care.jpg",
    alt: "Pressed linen curtains hanging neatly after cleaning",
  },
};

function copyText(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    try {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.focus();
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

function formatCouponDiscount(coupon: CouponItem): string {
  if (coupon.discount_type === "percent") {
    return `${coupon.discount_value}% off`;
  }
  return `${formatCurrencyCompact(coupon.discount_value)} off`;
}

export function HomePage() {
  const { meta } = useApp();
  const navigate = useNavigate();
  const [services, setServices] = useState<ServiceItem[]>([]);
  const [servicesLoading, setServicesLoading] = useState(true);
  const [servicesError, setServicesError] = useState("");
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [copiedCode, setCopiedCode] = useState("");
  const [activeStage, setActiveStage] = useState<string>(ORDER_STAGES[0]);
  const [quickBookingId, setQuickBookingId] = useState("");

  useEffect(() => {
    let active = true;
    apiFetch<{ services: ServiceItem[] }>("/api/services")
      .then((res) => {
        if (!active) return;
        setServices(res.services || []);
        setServicesError("");
      })
      .catch(() => {
        if (!active) return;
        setServicesError("Could not load live service prices right now.");
      })
      .finally(() => {
        if (active) setServicesLoading(false);
      });

    apiFetch<{ coupons: CouponItem[] }>("/api/coupons")
      .then((res) => {
        if (!active) return;
        setCoupons(res.coupons || []);
      })
      .catch(() => {
        if (!active) return;
        setCoupons([]);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleCopyCoupon = async (code: string) => {
    try {
      await copyText(code);
      setCopiedCode(code);
      toast.success(`Copied ${code}`, {
        description: "Paste it at checkout or open Book a pickup to apply it.",
      });
      window.setTimeout(() => {
        setCopiedCode((prev) => (prev === code ? "" : prev));
      }, 2200);
    } catch {
      toast.error("Could not copy code automatically", {
        description: `Code: ${code}`,
      });
    }
  };

  const handleQuickTrack = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = quickBookingId.trim().toUpperCase();
    navigate(cleaned ? `/track?booking_id=${encodeURIComponent(cleaned)}` : "/track");
  };

  const owner = meta?.owner_name || BRAND.owner;
  const phone = meta?.business_phone || BRAND.phone;
  const email = meta?.business_email || BRAND.email;
  const address = meta?.business_address || BRAND.address;
  const hours = meta?.operating_hours || BRAND.hours;
  const mapsUrl = meta?.google_maps_url || BRAND.mapsUrl;
  const taxRate = Number(meta?.tax_rate_percent ?? 5);

  const stageInfo = STAGE_DETAILS[activeStage] || STAGE_DETAILS[ORDER_STAGES[0]];
  const everydayHighlight = services.filter((s) =>
    ["dry-cleaning", "steam-ironing", "wash-and-fold"].includes(s.slug)
  );
  const displayHighlights = everydayHighlight.length > 0 ? everydayHighlight : services.slice(0, 3);

  return (
    <div className="flex flex-col">
      {/* 1. Opening — Taste Skill salon grid on Washi Paper (#f5f4f0) */}
      <section className="bg-background text-foreground">
        <div className="mx-auto max-w-[1440px]">
          <div className="ts-salon">
            <div className="ts-index flex flex-col gap-2 text-sm text-muted-foreground">
              <p className="font-semibold text-foreground">Sector 107, Noida</p>
              <p>{hours}</p>
              <a
                href={`tel:${phone}`}
                className="font-mono tabular-nums text-foreground underline-offset-4 hover:underline"
              >
                {phone}
              </a>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm lg:flex-col lg:gap-1">
                <a href="#process" className="hover:text-foreground hover:underline underline-offset-4">
                  How a pickup works
                </a>
                <a href="#rates" className="hover:text-foreground hover:underline underline-offset-4">
                  Full price list
                </a>
                <a href="#shop" className="hover:text-foreground hover:underline underline-offset-4">
                  Find the shop
                </a>
              </div>
            </div>

            <div className="other">
              <div className="overflow-hidden rounded-lg border border-border bg-card">
                <img
                  src="/images/service-wash-fold.jpg"
                  alt="Neatly folded cotton garments stacked after wash and fold care"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            </div>

            <div className="work">
              <div className="overflow-hidden rounded-lg border border-border bg-card shadow-atelier">
                <img
                  src="/images/hero-atelier.jpg"
                  alt="Cleaned shirts and coats hanging inside DRY WASH at Lotus 300, Sector 107, Noida"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
            </div>

            <h1 className="title ts-title text-foreground">
              Doorstep laundry and dry cleaning in Sector 107
            </h1>

            <div className="context space-y-5">
              <p className="text-base text-muted-foreground sm:text-lg">
                Wash &amp; Fold, perc-free dry cleaning, steam ironing, shoes, blankets, and
                curtains picked up from your door at Lotus 300 and nearby Noida streets.
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Button size="lg" asChild>
                  <Link to="/book">
                    Book a pickup
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button variant="outline" size="lg" asChild>
                  <Link to="/track">Track an order</Link>
                </Button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="ts-flow">
        {/* 2. Piece-2 — Neutral Gray Mist (#e4ecea): Interactive 7-stage process explorer */}
        <section id="process" className="bg-surface-low text-foreground">
          <div className="ts-flow-band ts-piece-2 mx-auto max-w-[1440px]">
            <h2 className="heading ts-title">Follow every order through seven stages</h2>

            <div className="work grid gap-6 lg:grid-cols-12 lg:items-start">
              <div className="divide-y divide-border border-y border-border lg:col-span-5">
                {ORDER_STAGES.map((stage) => {
                  const selected = stage === activeStage;
                  return (
                    <button
                      key={stage}
                      type="button"
                      onClick={() => setActiveStage(stage)}
                      className={`flex w-full cursor-pointer items-center justify-between px-3 py-3.5 text-left text-sm transition-colors sm:text-base ${
                        selected
                          ? "bg-[#051230] font-semibold text-[#f5f4f0] dark:bg-[#b5d1cc] dark:text-[#051230]"
                          : "text-foreground hover:bg-background/60"
                      }`}
                    >
                      <span>{stage}</span>
                      {selected ? <Check className="size-4 shrink-0" /> : null}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-4 lg:col-span-7">
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                  <img
                    src={stageInfo.image}
                    alt={stageInfo.alt}
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover"
                  />
                </div>
                <div className="space-y-2">
                  <h3 className="ts-title text-2xl text-foreground">{activeStage}</h3>
                  <p className="max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                    {stageInfo.detail}
                  </p>
                </div>
                <Button variant="outline" size="sm" asChild>
                  <Link to="/track">Track an order</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* 3. Piece-3 — Washi Paper (#f5f4f0): Everyday care spread */}
        <section className="bg-background text-foreground">
          <div className="ts-flow-band ts-piece-3 mx-auto max-w-[1440px]">
            <h2 className="heading ts-title">Daily laundry, suits, and steam pressing</h2>

            <div className="other space-y-5">
              <div className="overflow-hidden rounded-lg border border-border bg-card">
                <img
                  src="/images/service-steam-iron.jpg"
                  alt="Garment receiving steam pressing on a padded table"
                  loading="lazy"
                  className="aspect-[4/5] w-full object-cover"
                />
              </div>
              <div className="divide-y divide-border border-y border-border">
                {displayHighlights.map((service) => (
                  <div
                    key={service.id}
                    className="flex items-baseline justify-between gap-4 py-3 text-sm"
                  >
                    <Link
                      to={`/book?service=${encodeURIComponent(service.slug)}`}
                      className="font-medium text-foreground underline-offset-4 hover:underline"
                    >
                      {service.name}
                    </Link>
                    <span className="font-mono tabular-nums text-muted-foreground">
                      {formatCurrencyCompact(service.price)} / {service.unit}
                    </span>
                  </div>
                ))}
              </div>
              <Button variant="outline" size="sm" asChild>
                <Link to="/services">See all services</Link>
              </Button>
            </div>

            <div className="work space-y-4">
              <div className="overflow-hidden rounded-lg border border-border bg-card">
                <img
                  src="/images/service-dry-clean.jpg"
                  alt="Tailored jacket freshly pressed after perc-free dry cleaning"
                  loading="lazy"
                  className="aspect-[16/11] w-full object-cover"
                />
              </div>
              <p className="max-w-lg text-sm leading-relaxed text-muted-foreground sm:text-base">
                Every household order washes in its own drum using softened water or perc-free
                solvent, never mixed with clothes from another customer.
              </p>
            </div>
          </div>
        </section>

        {/* 4. Piece-4 — Deep Indigo (#051230): Full live service list */}
        <section id="rates" className="bg-[#051230] text-[#f5f4f0]">
          <div className="ts-flow-band ts-piece-4 mx-auto max-w-[1440px]">
            <div className="records space-y-6">
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <h2 className="ts-title text-3xl text-[#f5f4f0] sm:text-5xl">
                  Current service rates
                </h2>
                <p className="max-w-md text-sm text-[#b5d1cc]">
                  Live prices from the shop rate card before delivery options and {taxRate}% GST.
                </p>
              </div>

              {servicesLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <Skeleton key={i} className="h-12 w-full bg-[#f5f4f0]/10" />
                  ))}
                </div>
              ) : servicesError ? (
                <div className="rounded-lg border border-[#f5f4f0]/20 p-6 text-sm text-[#b5d1cc]">
                  <p>{servicesError}</p>
                  <Button
                    variant="outlineLight"
                    size="sm"
                    className="mt-4"
                    onClick={() => window.location.reload()}
                  >
                    Reload prices
                  </Button>
                </div>
              ) : (
                <div className="divide-y divide-[#f5f4f0]/15 border-y border-[#f5f4f0]/15">
                  {services.map((service) => (
                    <div
                      key={service.id}
                      className="grid items-center gap-3 py-4 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-5">
                        <p className="font-semibold text-[#f5f4f0]">{service.name}</p>
                        <p className="text-xs text-[#97acc8]">{service.tagline}</p>
                      </div>
                      <p className="text-xs text-[#b5d1cc] sm:col-span-2">{service.turnaround}</p>
                      <p className="font-mono text-sm font-medium tabular-nums text-[#f5f4f0] sm:col-span-3 sm:text-right">
                        {formatCurrencyCompact(service.price)}{" "}
                        <span className="font-sans text-xs text-[#97acc8]">{service.unit}</span>
                      </p>
                      <div className="sm:col-span-2 sm:text-right">
                        <Button variant="outlineLight" size="sm" asChild>
                          <Link to={`/book?service=${encodeURIComponent(service.slug)}`}>
                            Book now
                          </Link>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="work grid gap-4 sm:grid-cols-12 sm:items-end">
              <div className="overflow-hidden rounded-lg border border-[#f5f4f0]/15 sm:col-span-8">
                <img
                  src="/images/service-shoe-care.jpg"
                  alt="Cleaned sneakers and leather loafers after footwear restoration"
                  loading="lazy"
                  className="aspect-[16/10] w-full object-cover"
                />
              </div>
              <div className="space-y-3 sm:col-span-4">
                <p className="text-sm text-[#b5d1cc]">
                  Need an estimate with delivery tier and coupon discount before you book?
                </p>
                <Button variant="aqua" size="sm" asChild>
                  <Link to="/pricing">Estimate cost</Link>
                </Button>
              </div>
            </div>
          </div>
        </section>

        {/* 5. Piece-5 — Ivory Buff soft tint (#ebd3a2 / 35%): Active coupon notice */}
        <section className="bg-[#f3e8ce] text-[#051230] dark:bg-[#1e1a12] dark:text-[#f5f4f0]">
          <div className="ts-flow-band ts-piece-5 mx-auto max-w-[1440px]">
            <h2 className="heading ts-title">
              {coupons.length > 0 ? "Active discount codes" : "Clear billing on every invoice"}
            </h2>

            <div className="context space-y-5">
              {coupons.length === 0 ? (
                <p className="text-sm leading-relaxed text-[#34454c] dark:text-[#ebd3a2]/85 sm:text-base">
                  No coupon codes are active right now. Open the pricing calculator to check live
                  service totals with {taxRate}% GST before confirming a pickup.
                </p>
              ) : (
                <div className="divide-y divide-[#051230]/15 border-y border-[#051230]/15 dark:divide-[#ebd3a2]/20 dark:border-[#ebd3a2]/20">
                  {coupons.map((coupon) => (
                    <div key={coupon.id} className="space-y-2 py-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="font-mono text-base font-semibold tabular-nums">
                          {coupon.code}
                        </span>
                        <span className="text-sm font-semibold">
                          {formatCouponDiscount(coupon)}
                        </span>
                      </div>
                      <p className="text-sm text-[#34454c] dark:text-[#d8ccb2]">
                        {coupon.title} — minimum order{" "}
                        <span className="font-mono tabular-nums">
                          {formatCurrencyCompact(coupon.min_order_amount)}
                        </span>
                        {coupon.max_discount > 0 ? (
                          <>
                            , max saving{" "}
                            <span className="font-mono tabular-nums">
                              {formatCurrencyCompact(coupon.max_discount)}
                            </span>
                          </>
                        ) : null}
                        .
                      </p>
                      <div className="flex flex-wrap gap-2 pt-1">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className="border-[#051230]/30 bg-transparent text-[#051230] hover:bg-[#051230]/10 dark:border-[#ebd3a2]/35 dark:text-[#f5f4f0]"
                          onClick={() => handleCopyCoupon(coupon.code)}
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
                        <Button size="sm" asChild>
                          <Link to={`/book?coupon=${encodeURIComponent(coupon.code)}`}>
                            Use code
                          </Link>
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* 6. Piece-6 — Washi Paper (#f5f4f0): Verifiable shop standards & home textiles */}
        <section className="bg-background text-foreground">
          <div className="ts-flow-band ts-piece-6 mx-auto max-w-[1440px]">
            <h2 className="heading ts-title">How we handle garments and home linens</h2>

            <div className="records space-y-10">
              <div className="grid gap-8 md:grid-cols-2">
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                  <img
                    src="/images/service-blanket-care.jpg"
                    alt="Clean folded winter blanket and duvet on a linen surface"
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover"
                  />
                  <div className="p-5">
                    <h3 className="ts-title text-xl">Blankets, duvets, and curtains</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                      Heavy bedding and full-length drapes run in large-drum cycles and dry flat or
                      hung so stitching and pleats hold their shape.
                    </p>
                  </div>
                </div>
                <div className="overflow-hidden rounded-lg border border-border bg-card">
                  <img
                    src="/images/service-curtain-care.jpg"
                    alt="Pressed household curtains hanging evenly in daylight"
                    loading="lazy"
                    className="aspect-[16/10] w-full object-cover"
                  />
                  <div className="p-5">
                    <h3 className="ts-title text-xl">Written total before cleaning</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                      Every booking saves a digital GST invoice with item rates, delivery fee,
                      discount, and payment status linked to your DW- number.
                    </p>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-border border-y border-border">
                {[
                  [
                    "Separate customer batches",
                    "Your clothes wash in their own machine load rather than mixed with other homes.",
                  ],
                  [
                    "Item tags at intake",
                    "Staff count and tag pieces against your booking ID so shirts, suits, and pairs stay matched.",
                  ],
                  [
                    "Flexible cancellation window",
                    "Cancel online while status is Booking Received or Pickup Scheduled. After clothes are collected, call the shop.",
                  ],
                  [
                    "Payment options without storing cards",
                    "Pay via UPI, QR code, cash on delivery, or gateway. Card numbers are never saved on our server.",
                  ],
                ].map(([title, body]) => (
                  <div key={title} className="grid gap-2 py-4 sm:grid-cols-12 sm:gap-6">
                    <p className="font-semibold text-foreground sm:col-span-4">{title}</p>
                    <p className="text-sm leading-relaxed text-muted-foreground sm:col-span-8">
                      {body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* 7. Piece-7 — Neutral Gray Mist (#e4ecea): Sector 107 shop location */}
        <section id="shop" className="bg-surface-low text-foreground">
          <div className="ts-flow-band ts-piece-7 mx-auto max-w-[1440px]">
            <div className="work overflow-hidden rounded-lg border border-border bg-card">
              <iframe
                title="DRY WASH Shop No. 4, Lotus 300, Sector 107, Noida Location Map"
                src={BRAND.mapsEmbedUrl}
                className="h-[340px] w-full border-0 sm:h-[400px]"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>

            <div className="context space-y-4">
              <h2 className="ts-title text-3xl sm:text-4xl">Visit the shop in Sector 107</h2>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p className="flex items-start gap-2 text-foreground">
                  <MapPin className="mt-0.5 size-4 shrink-0 text-[#006d7a] dark:text-[#97acc8]" />
                  <span>{address}</span>
                </p>
                <p>Owner: {owner}</p>
                <p>Hours: {hours}</p>
                <p>
                  Phone:{" "}
                  <a
                    href={`tel:${phone}`}
                    className="font-mono tabular-nums text-foreground hover:underline"
                  >
                    +91 {phone}
                  </a>
                </p>
                <p>
                  Email:{" "}
                  <a href={`mailto:${email}`} className="text-foreground hover:underline">
                    {email}
                  </a>
                </p>
              </div>
              <div className="flex flex-wrap gap-3 pt-2">
                <Button asChild>
                  <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                    <Navigation className="size-4" />
                    Get directions
                    <ExternalLink className="size-3.5 opacity-70" />
                  </a>
                </Button>
                <Button variant="whatsapp" asChild>
                  <a href={BRAND.whatsappPrefilled} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="size-4" />
                    Message on WhatsApp
                  </a>
                </Button>
              </div>
            </div>

            <div className="other space-y-3">
              <div className="overflow-hidden rounded-lg border border-border bg-card">
                <img
                  src="/images/about-atelier.jpg"
                  alt="Inside the DRY WASH counter at Shop No. 4, Lotus 300, Sector 107"
                  loading="lazy"
                  className="aspect-[4/3] w-full object-cover"
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Drop off garments directly or schedule a doorstep collection online.
              </p>
            </div>
          </div>
        </section>

        {/* 8. Piece-8 — Deep Indigo (#051230): Quick track & final booking step */}
        <section className="bg-[#051230] text-[#f5f4f0]">
          <div className="ts-flow-band ts-piece-8 mx-auto max-w-[1440px]">
            <div className="work overflow-hidden rounded-lg border border-[#f5f4f0]/15">
              <img
                src="/images/hero-atelier.jpg"
                alt="Pressed shirts on hangers ready for doorstep return"
                loading="lazy"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>

            <div className="context space-y-3">
              <h2 className="ts-title text-3xl text-[#f5f4f0] sm:text-5xl">
                Ready to book or check an order?
              </h2>
              <p className="text-sm text-[#b5d1cc] sm:text-base">
                Schedule a pickup slot in Sector 107 or enter your DW- booking ID to open live
                status updates and your invoice.
              </p>
            </div>

            <div className="action space-y-5">
              <form
                onSubmit={handleQuickTrack}
                className="flex flex-col gap-2.5 sm:flex-row sm:items-center"
              >
                <div className="relative flex-1">
                  <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[#97acc8]" />
                  <Input
                    aria-label="Booking ID"
                    placeholder="DW-XXXX-XXXX"
                    value={quickBookingId}
                    onChange={(e) => setQuickBookingId(e.target.value)}
                    className="h-11 border-[#f5f4f0]/25 bg-[#0d182e] pl-9 font-mono text-[#f5f4f0] placeholder:text-[#97acc8]/70"
                  />
                </div>
                <Button type="submit" variant="outlineLight" size="lg">
                  Track an order
                </Button>
              </form>

              <div className="flex flex-wrap gap-3">
                <Button variant="aqua" size="lg" asChild>
                  <Link to="/book">
                    Book a pickup
                    <ArrowRight className="size-4" />
                  </Link>
                </Button>
                <Button variant="outlineLight" size="lg" asChild>
                  <a href={`tel:${phone}`}>
                    <Phone className="size-4" />
                    Call shop
                  </a>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
