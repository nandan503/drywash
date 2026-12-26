import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  HelpCircle,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Phone,
  RefreshCw,
  Search,
  Send,
  User,
  WifiOff,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { useApp } from "@/components/AppContext";
import { ApiError, apiFetch } from "@/lib/api";
import { BRAND, ORDER_STAGES } from "@/lib/constants";

const EMAIL_RE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;

interface ContactFormState {
  name: string;
  email: string;
  mobile: string;
  subject: string;
  message: string;
}

const EMPTY_CONTACT: ContactFormState = {
  name: "",
  email: "",
  mobile: "",
  subject: "",
  message: "",
};

export function ContactPage() {
  const { meta } = useApp();
  const [form, setForm] = useState<ContactFormState>(EMPTY_CONTACT);
  const [errors, setErrors] = useState<Partial<Record<keyof ContactFormState, string>>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<number | null>(null);

  const owner = meta?.owner_name || BRAND.owner;
  const address = meta?.business_address || BRAND.address;
  const phone = meta?.business_phone || BRAND.phone;
  const email = meta?.business_email || BRAND.email;
  const hours = meta?.operating_hours || BRAND.hours;
  const mapsUrl = meta?.google_maps_url || BRAND.mapsUrl;

  const updateField = (key: keyof ContactFormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    if (submittedId) setSubmittedId(null);
  };

  const validateClient = (): boolean => {
    const next: Partial<Record<keyof ContactFormState, string>> = {};
    if (form.name.trim().length < 2) next.name = "Please enter your full name.";
    if (!EMAIL_RE.test(form.email.trim())) next.email = "Please enter a valid email address.";
    if (form.mobile.trim()) {
      const digits = form.mobile.replace(/\D/g, "");
      if (digits.length < 10 || digits.length > 15) {
        next.mobile = "Enter a valid 10–15 digit mobile number.";
      }
    }
    if (form.subject.trim().length < 3) next.subject = "Please enter a short subject.";
    if (form.message.trim().length < 10) {
      next.message = "Please write at least 10 characters so our team can help you.";
    }
    setErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateClient()) {
      toast.error("Please review the highlighted fields.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string; id: number }>("/api/contact", {
        method: "POST",
        body: JSON.stringify({
          name: form.name.trim(),
          email: form.email.trim(),
          mobile: form.mobile.trim(),
          subject: form.subject.trim(),
          message: form.message.trim(),
        }),
      });
      setSubmittedId(res.id);
      setForm(EMPTY_CONTACT);
      setErrors({});
      toast.success("Inquiry sent successfully", {
        description: res.message || "Our Sector 107 concierge team will reply shortly.",
      });
    } catch (err) {
      if (err instanceof ApiError) {
        const fields = err.data.fields as Partial<Record<keyof ContactFormState, string>> | undefined;
        if (fields) setErrors(fields);
        toast.error(err.message);
      } else {
        toast.error("Unable to send inquiry right now. Please try WhatsApp or call us.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col">
      {/* Banner */}
      <section className="border-b border-border bg-background py-14 sm:py-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h1 className="ts-title text-4xl text-foreground sm:text-5xl">
            Contact DRY WASH
          </h1>
          <p className="mt-3 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Ask about stain removal, curtain or blanket care, bulk household laundry, or an active
            booking at our Sector 107 shop.
          </p>
        </div>
      </section>

      <section className="bg-surface-low py-12 sm:py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid gap-8 lg:grid-cols-12">
            {/* Inquiry Form */}
            <Card className="lg:col-span-7">
              <CardHeader>
                <CardTitle className="text-2xl text-navy dark:text-white">
                  Send an Inquiry
                </CardTitle>
                <CardDescription>
                  Messages go directly to the shop inbox.
                </CardDescription>
              </CardHeader>
              <CardContent>
                {submittedId ? (
                  <div className="mb-6 flex items-start gap-3 rounded-lg border border-[#112f2c]/25 bg-[#b4cdc2]/45 p-4 text-sm text-[#112f2c] dark:border-[#b4cdc2]/30 dark:bg-[#112f2c]/70 dark:text-[#e4ecea]">
                    <CheckCircle2 className="mt-0.5 size-5 shrink-0" />
                    <div>
                      <p className="font-semibold">Message saved (Ref #{submittedId})</p>
                      <p className="mt-0.5 text-xs opacity-90">
                        Thank you for contacting DRY WASH. Our team will reply soon.
                      </p>
                    </div>
                  </div>
                ) : null}

                <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="contact-name">Full Name *</Label>
                      <Input
                        id="contact-name"
                        placeholder="Your full name"
                        value={form.name}
                        onChange={(e) => updateField("name", e.target.value)}
                        aria-invalid={Boolean(errors.name)}
                      />
                      {errors.name ? (
                        <p className="text-xs font-medium text-destructive">{errors.name}</p>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="contact-email">Email Address *</Label>
                      <Input
                        id="contact-email"
                        type="email"
                        placeholder="you@example.com"
                        value={form.email}
                        onChange={(e) => updateField("email", e.target.value)}
                        aria-invalid={Boolean(errors.email)}
                      />
                      {errors.email ? (
                        <p className="text-xs font-medium text-destructive">{errors.email}</p>
                      ) : null}
                    </div>
                  </div>

                  <div className="grid gap-5 sm:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="contact-mobile">Mobile Number (Optional)</Label>
                      <Input
                        id="contact-mobile"
                        type="tel"
                        placeholder="10-digit mobile number"
                        value={form.mobile}
                        onChange={(e) => updateField("mobile", e.target.value)}
                        aria-invalid={Boolean(errors.mobile)}
                      />
                      {errors.mobile ? (
                        <p className="text-xs font-medium text-destructive">{errors.mobile}</p>
                      ) : null}
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="contact-subject">Subject *</Label>
                      <Input
                        id="contact-subject"
                        placeholder="e.g. Bridal lehenga care inquiry"
                        value={form.subject}
                        onChange={(e) => updateField("subject", e.target.value)}
                        aria-invalid={Boolean(errors.subject)}
                      />
                      {errors.subject ? (
                        <p className="text-xs font-medium text-destructive">{errors.subject}</p>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="contact-message">Message *</Label>
                    <Textarea
                      id="contact-message"
                      rows={5}
                      placeholder="Tell us about your garments, booking ID, or pickup request..."
                      value={form.message}
                      onChange={(e) => updateField("message", e.target.value)}
                      aria-invalid={Boolean(errors.message)}
                    />
                    {errors.message ? (
                      <p className="text-xs font-medium text-destructive">{errors.message}</p>
                    ) : null}
                  </div>

                  <Button type="submit" size="lg" disabled={submitting}>
                    <Send className="size-4" />
                    {submitting ? "Sending..." : "Send message"}
                  </Button>
                </form>
              </CardContent>
            </Card>

            {/* Official Contact Card */}
            <div className="flex flex-col gap-6 lg:col-span-5">
              <Card className="border-[#051230] bg-[#051230] text-[#f5f4f0]">
                <CardHeader>
                  <CardTitle className="ts-title text-2xl text-[#f5f4f0]">DRY WASH shop details</CardTitle>
                  <CardDescription className="text-[#b5d1cc]">
                    Sector 107 &amp; Lotus 300, Noida.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#f5f4f0]/10 text-[#b5d1cc]">
                      <User className="size-4" />
                    </div>
                    <div>
                      <p className="text-xs text-[#97acc8]">Owner</p>
                      <p className="text-sm font-semibold text-[#f5f4f0]">{owner}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#f5f4f0]/10 text-[#b5d1cc]">
                      <MapPin className="size-4" />
                    </div>
                    <div>
                      <p className="text-xs text-[#97acc8]">Address</p>
                      <p className="text-sm text-[#f5f4f0]">{address}</p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#f5f4f0]/10 text-[#b5d1cc]">
                      <Phone className="size-4" />
                    </div>
                    <div>
                      <p className="text-xs text-[#97acc8]">Phone</p>
                      <a
                        href={`tel:${phone}`}
                        className="font-mono text-sm font-semibold tabular-nums text-[#b5d1cc] hover:underline"
                      >
                        {phone}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#f5f4f0]/10 text-[#b5d1cc]">
                      <Mail className="size-4" />
                    </div>
                    <div>
                      <p className="text-xs text-[#97acc8]">Email</p>
                      <a
                        href={`mailto:${email}`}
                        className="text-sm font-medium text-[#b5d1cc] hover:underline"
                      >
                        {email}
                      </a>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-[#f5f4f0]/10 text-[#b5d1cc]">
                      <Clock className="size-4" />
                    </div>
                    <div>
                      <p className="text-xs text-[#97acc8]">Hours</p>
                      <p className="text-sm text-[#f5f4f0]">{hours}</p>
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-3 pt-4">
                    <Button variant="outlineLight" size="sm" asChild className="flex-1">
                      <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                        <Navigation className="size-4" />
                        Get directions
                        <ExternalLink className="size-3 opacity-70" />
                      </a>
                    </Button>
                    <Button variant="whatsapp" size="sm" asChild className="flex-1">
                      <a href={BRAND.whatsappPrefilled} target="_blank" rel="noopener noreferrer">
                        <MessageCircle className="size-4" />
                        Message on WhatsApp
                      </a>
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="p-5">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-display text-sm font-bold text-navy dark:text-white">
                      Looking for instant answers?
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Check cancellations, UPI/QR, PWA install &amp; tracking FAQs.
                    </p>
                  </div>
                  <Button variant="outline" size="sm" asChild>
                    <Link to="/faqs">
                      FAQs
                      <ArrowRight className="size-3.5" />
                    </Link>
                  </Button>
                </div>
              </Card>
            </div>
          </div>

          {/* Google Maps Embed */}
          <div className="mt-10 overflow-hidden rounded-lg border border-border bg-card">
            <iframe
              title="DRY WASH Store Map — Shop No. 4, Lotus 300, Sector 107, Noida"
              src={BRAND.mapsEmbedUrl}
              className="h-[360px] w-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>
      </section>
    </div>
  );
}

interface FaqEntry {
  id: string;
  category: string;
  question: string;
  keywords: string;
  answer: React.ReactNode;
}

const FAQ_ENTRIES: FaqEntry[] = [
  {
    id: "cancellation",
    category: "Bookings",
    question: "What is the DRY WASH booking cancellation policy?",
    keywords: "cancel cancellation rules refund booking received pickup scheduled lock",
    answer: (
      <p className="leading-relaxed">
        You can cancel any booking directly from <strong>Track Order</strong> or{" "}
        <strong>Order History</strong> while the order is in <em>Booking Received</em> or{" "}
        <em>Pickup Scheduled</em> status. Once your clothes are collected (
        <em>Clothes Received</em> or later), online cancellation is locked to protect garments
        already tagged and in active processing. Need urgent assistance after collection? Call or
        WhatsApp our Sector 107 concierge team.
      </p>
    ),
  },
  {
    id: "payments",
    category: "Payments",
    question: "How do UPI, QR Code, Online Payment Gateway, and Cash on Delivery work?",
    keywords: "upi qr code online payment gateway cash on delivery cod invoice pay card security",
    answer: (
      <p className="leading-relaxed">
        Choose your preferred payment method during booking or settle anytime later from{" "}
        <strong>Track Order</strong> or <strong>Order History</strong>. DRY WASH generates a live
        UPI QR code and direct payment intent linked to your unique{" "}
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">DW-</code> booking ID —
        we never store raw credit or debit card numbers on our servers. Every order includes a
        downloadable digital GST invoice.
      </p>
    ),
  },
  {
    id: "pwa-install",
    category: "App & PWA",
    question: "How do I install DRY WASH as an app on Android, iPhone, Windows, or Mac?",
    keywords: "pwa install app android iphone ipad ios safari chrome edge desktop windows mac home screen",
    answer: (
      <div className="space-y-2 leading-relaxed">
        <p>DRY WASH is a full Progressive Web App (PWA) with offline fallback support:</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong>Android (Chrome / Edge):</strong> Tap <em>Install App</em> in the top
            navigation bar or open browser menu → <em>Add to Home screen</em>.
          </li>
          <li>
            <strong>iPhone / iPad (Safari):</strong> Tap the <em>Share</em> icon and choose{" "}
            <em>Add to Home Screen</em>.
          </li>
          <li>
            <strong>Desktop (Windows / macOS):</strong> Click the install icon in the Chrome or Edge
            address bar, or use the <em>Install App</em> button in our navigation bar.
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: "tracking",
    category: "Tracking",
    question: "How do the 7 live order tracking stages work?",
    keywords: "track tracking 7 stage live sse progress status booking id dw- history timestamps",
    answer: (
      <div className="space-y-3 leading-relaxed">
        <p>
          Enter your{" "}
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">DW-</code> Booking ID
          and mobile number on <strong>Track Order</strong> for real-time timestamped updates
          across all 7 checkpoints:
        </p>
        <div className="flex flex-wrap gap-1.5">
          {ORDER_STAGES.map((stage, idx) => (
            <Badge key={stage} variant="outline" className="text-[10px]">
              {idx + 1}. {stage}
            </Badge>
          ))}
        </div>
      </div>
    ),
  },
  {
    id: "blanket-curtain",
    category: "Home Care",
    question: "Do you offer separate Blanket Cleaning and Curtain Cleaning?",
    keywords: "blanket quilt duvet comforter curtain drapery panel home care allergen sanitization",
    answer: (
      <p className="leading-relaxed">
        Yes! <strong>Blanket Cleaning</strong> (for comforters, quilts, duvets, and throws) and{" "}
        <strong>Curtain Cleaning</strong> (pleat-safe drapery restoration) are dedicated services
        run in large-drum sanitization cycles with allergen extraction and humidity-controlled
        drying so pleats, lining, and loft stay intact.
      </p>
    ),
  },
  {
    id: "hygiene",
    category: "Garment Care",
    question: "Are my clothes washed separately from other customers' orders?",
    keywords: "single batch hygiene perc free ro water separate detergent allergy silk wool",
    answer: (
      <p className="leading-relaxed">
        Always. Every customer load is processed in an isolated single-customer batch using
        triple-filtered RO-softened water and 100% perc-free biodegradable solvents — ideal for
        sensitive skin, children&apos;s clothing, silks, and couture weaves.
      </p>
    ),
  },
  {
    id: "express",
    category: "Turnaround",
    question: "How fast is Express Laundry and Same-Day Delivery?",
    keywords: "express same day 6 hour 24 hour turnaround urgent priority delivery fee",
    answer: (
      <p className="leading-relaxed">
        Standard Wash &amp; Fold and Dry Cleaning complete in 48 hours with complimentary doorstep
        delivery. Steam Ironing completes in 24 hours, and our dedicated{" "}
        <strong>Express Laundry</strong> option delivers crisp, ready-to-wear garments in as
        little as 6 hours.
      </p>
    ),
  },
];

export function FaqsPage() {
  const [query, setQuery] = useState("");
  const [openValues, setOpenValues] = useState<string[]>(["cancellation"]);

  const filteredFaqs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return FAQ_ENTRIES;
    return FAQ_ENTRIES.filter(
      (item) =>
        item.question.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [query]);

  useEffect(() => {
    if (query.trim()) {
      setOpenValues(filteredFaqs.map((f) => f.id));
    }
  }, [query, filteredFaqs]);

  return (
    <div className="flex flex-col">
      {/* Banner */}
      <section className="border-b border-border bg-background py-14 sm:py-18">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          <h1 className="ts-title text-4xl text-foreground sm:text-5xl">
            Frequently asked questions
          </h1>
          <p className="mt-3 max-w-2xl text-base text-muted-foreground sm:text-lg">
            Answers on cancellations, UPI and QR payments, installing the app, live tracking, and
            specialty care.
          </p>

          <div className="relative mt-8 max-w-xl">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              aria-label="Search FAQs"
              placeholder="Search cancel, UPI, QR, install, iPhone, tracking, curtain..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="h-12 pl-10 pr-10 text-sm"
            />
            {query ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" />
              </button>
            ) : null}
          </div>
          {query.trim() ? (
            <p className="mt-2.5 text-xs font-medium text-muted-foreground">
              Showing <span className="tabular-nums font-bold">{filteredFaqs.length}</span>{" "}
              matching {filteredFaqs.length === 1 ? "answer" : "answers"}
            </p>
          ) : null}
        </div>
      </section>

      <section className="bg-surface-low py-12 sm:py-16">
        <div className="mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
          {filteredFaqs.length === 0 ? (
            <Card className="border-dashed p-10 text-center">
              <HelpCircle className="mx-auto size-8 text-muted-foreground" />
              <p className="mt-3 font-display text-lg font-bold text-navy dark:text-white">
                No matching FAQs found
              </p>
              <p className="mt-1 text-sm text-muted-foreground">
                Try a different keyword or reach out to our concierge directly.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => setQuery("")}
              >
                Reset Search
              </Button>
            </Card>
          ) : (
            <Accordion
              type="multiple"
              value={openValues}
              onValueChange={setOpenValues}
              className="w-full"
            >
              {filteredFaqs.map((faq) => (
                <AccordionItem key={faq.id} value={faq.id}>
                  <AccordionTrigger className="gap-3">
                    <span className="flex flex-col items-start gap-1 text-left sm:flex-row sm:items-center sm:gap-3">
                      <Badge variant="outline" className="shrink-0 text-[10px]">
                        {faq.category}
                      </Badge>
                      <span>{faq.question}</span>
                    </span>
                  </AccordionTrigger>
                  <AccordionContent>{faq.answer}</AccordionContent>
                </AccordionItem>
              ))}
            </Accordion>
          )}

          {/* Still Need Help Card */}
          <Card className="mt-10 border-[#051230] bg-[#051230] text-[#f5f4f0]">
            <CardContent className="flex flex-col items-start justify-between gap-5 p-7 sm:flex-row sm:items-center">
              <div>
                <h2 className="ts-title text-xl text-[#f5f4f0]">Still have a question?</h2>
                <p className="mt-1 text-sm text-[#b5d1cc]">
                  Reach the Sector 107 shop on WhatsApp, by phone, or through the contact form.
                </p>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Button variant="whatsapp" size="sm" asChild>
                  <a href={BRAND.whatsappPrefilled} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="size-4" />
                    Message on WhatsApp
                  </a>
                </Button>
                <Button variant="aqua" size="sm" asChild>
                  <Link to="/contact">
                    Contact shop
                    <ArrowRight className="size-3.5" />
                  </Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}

export function OfflinePage() {
  const [online, setOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  return (
    <div className="flex min-h-[70vh] items-center justify-center bg-surface-low px-4 py-16">
      <Card className="w-full max-w-md text-center">
        <CardHeader className="items-center pb-3">
          <div className="mb-2 flex size-16 items-center justify-center rounded-lg bg-secondary text-secondary-foreground">
            <WifiOff className="size-8" />
          </div>
          <Badge variant={online ? "success" : "warning"}>
            {online ? "Connection restored" : "Offline mode"}
          </Badge>
          <CardTitle className="ts-title mt-3 text-2xl text-foreground">
            {online ? "You are back online" : "You are offline"}
          </CardTitle>
          <CardDescription className="max-w-xs leading-relaxed">
            {online
              ? "Your internet connection is active again. Reload to resume live booking and tracking."
              : "DRY WASH cannot reach the server right now. Check your connection and try again."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button
            variant="aqua"
            size="lg"
            className="w-full"
            onClick={() => window.location.reload()}
          >
            <RefreshCw className="size-4" />
            Retry Connection
          </Button>
          <div className="flex justify-center gap-3 text-xs">
            <Button variant="outline" size="sm" asChild>
              <Link to="/">Home</Link>
            </Button>
            <Button variant="ghost" size="sm" asChild>
              <Link to="/faqs">View FAQs</Link>
            </Button>
          </div>
          <p className="pt-2 text-xs text-muted-foreground">
            Urgent pickup? Call{" "}
            <a
              href={`tel:${BRAND.phone}`}
              className="font-mono font-semibold tabular-nums text-foreground hover:underline"
            >
              {BRAND.phone}
            </a>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
