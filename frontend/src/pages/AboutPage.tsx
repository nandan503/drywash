import { Link } from "react-router-dom";
import { ArrowRight, ExternalLink, MapPin, MessageCircle, Navigation, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useApp } from "@/components/AppContext";
import { BRAND } from "@/lib/constants";

const CARE_STANDARDS = [
  {
    title: "Separate batches",
    detail:
      "Every household order runs in its own machine cycle and is never combined with another customer's clothes.",
  },
  {
    title: "Perc-free dry cleaning",
    detail:
      "We use low-odor hydrocarbon solvents instead of perchloroethylene so wool, silk, and embroidery stay soft.",
  },
  {
    title: "Softened water wash",
    detail:
      "Filtered low-mineral water helps keep white cotton bright and reduces fabric stiffness over repeated washes.",
  },
  {
    title: "Steam finishing",
    detail:
      "Collars, cuffs, pleats, and coat lapels are pressed with calibrated steam on padded vacuum boards.",
  },
] as const;

const INSPECTION_STEPS = [
  {
    title: "Tag items by booking ID",
    detail: "Each piece is counted and tagged to your DW- order number before sorting starts.",
  },
  {
    title: "Empty pockets and check trims",
    detail: "Staff check pockets, loose threads, buttons, and delicate borders prior to treatment.",
  },
  {
    title: "Read care labels and dye stability",
    detail: "Fabric type and color fastness decide whether an item gets water wash or dry solvent.",
  },
  {
    title: "Pre-treat visible stains",
    detail: "Oil, tea, coffee, ink, and collar marks are spotted by hand before the main wash cycle.",
  },
  {
    title: "Run isolated cleaning cycle",
    detail: "Measured detergent or perc-free solvent cleans your batch at the suited temperature.",
  },
  {
    title: "Press and inspect under daylight",
    detail: "Finished pieces are checked for creases, residue, and buttons before marking Quality Check.",
  },
  {
    title: "Pack and schedule return",
    detail: "Garments are folded with tissue or hung in breathable covers for doorstep drop-off.",
  },
] as const;

export function AboutPage() {
  const { meta } = useApp();
  const owner = meta?.owner_name || BRAND.owner;
  const address = meta?.business_address || BRAND.address;
  const phone = meta?.business_phone || BRAND.phone;
  const email = meta?.business_email || BRAND.email;
  const mapsUrl = meta?.google_maps_url || BRAND.mapsUrl;

  return (
    <div className="flex flex-col">
      {/* Opening */}
      <section className="border-b border-border bg-background py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h1 className="ts-title max-w-3xl text-4xl text-foreground sm:text-6xl">
            Careful cleaning for everyday clothes and home linens
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            DRY WASH operates from Shop No. 4, Lotus 300 in Sector 107, Noida. We wash every order
            separately, avoid harsh perc solvents, and keep all seven status steps visible online.
          </p>
        </div>
      </section>

      {/* Shop Split */}
      <section className="bg-surface-low py-14 sm:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-lg border border-border bg-card">
              <img
                src="/images/about-atelier.jpg"
                alt="Inside the DRY WASH laundry counter in Sector 107, Noida"
                className="aspect-[4/3] w-full object-cover"
              />
            </div>
          </div>

          <div className="space-y-4 lg:col-span-6">
            <h2 className="ts-title text-3xl text-foreground sm:text-4xl">
              Clear rules instead of guesswork
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Standard dry cleaners often mix loads and rely on perchloroethylene (perc), which
              leaves a strong smell and dries out natural fibers. Our shop sorts every order by
              customer, checks care labels first, and keeps prices published online.
            </p>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              Daily wear, office shirts, wool blazers, sneakers, winter quilts, and full-length
              curtains each follow their own cleaning and drying workflow.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Button asChild>
                <Link to="/book">
                  Book a pickup
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <Button variant="outline" asChild>
                <Link to="/services">See services</Link>
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Care standards list */}
      <section className="bg-background py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <h2 className="ts-title text-3xl text-foreground sm:text-4xl">
            Standards applied to every order
          </h2>
          <div className="mt-8 divide-y divide-border border-y border-border">
            {CARE_STANDARDS.map((item) => (
              <div key={item.title} className="grid gap-2 py-5 sm:grid-cols-12 sm:gap-6">
                <h3 className="font-display text-lg font-semibold text-foreground sm:col-span-4">
                  {item.title}
                </h3>
                <p className="text-sm leading-relaxed text-muted-foreground sm:col-span-8 sm:text-base">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 7-step check sequence */}
      <section className="bg-[#051230] py-14 text-[#f5f4f0] sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <h2 className="ts-title text-3xl text-[#f5f4f0] sm:text-4xl">
              Seven checks from intake to return
            </h2>
            <Button variant="aqua" asChild>
              <Link to="/book">
                Book a pickup
                <ArrowRight className="size-4" />
              </Link>
            </Button>
          </div>
          <div className="mt-8 divide-y divide-[#f5f4f0]/15 border-y border-[#f5f4f0]/15">
            {INSPECTION_STEPS.map((item) => (
              <div key={item.title} className="grid gap-2 py-4 sm:grid-cols-12 sm:gap-6">
                <h3 className="font-semibold text-[#f5f4f0] sm:col-span-4">{item.title}</h3>
                <p className="text-sm leading-relaxed text-[#b5d1cc] sm:col-span-8">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Owner & shop details */}
      <section className="bg-background py-14 sm:py-20">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:px-6 lg:grid-cols-12 lg:items-end lg:px-8">
          <div className="space-y-3 lg:col-span-7">
            <h2 className="ts-title text-3xl text-foreground sm:text-4xl">{owner}</h2>
            <p className="text-sm font-medium text-muted-foreground">
              Owner, DRY WASH — Sector 107, Noida
            </p>
            <div className="space-y-2 pt-2 text-sm text-muted-foreground">
              <p className="flex items-start gap-2 text-foreground">
                <MapPin className="mt-0.5 size-4 shrink-0 text-[#006d7a] dark:text-[#97acc8]" />
                <span>{address}</span>
              </p>
              <div className="flex flex-wrap gap-x-6 gap-y-2">
                <a
                  href={`tel:${phone}`}
                  className="inline-flex items-center gap-1.5 font-mono tabular-nums text-foreground hover:underline"
                >
                  <Phone className="size-3.5 text-[#006d7a] dark:text-[#97acc8]" />
                  {phone}
                </a>
                <a href={`mailto:${email}`} className="text-foreground hover:underline">
                  {email}
                </a>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 lg:col-span-5 lg:justify-end">
            <Button variant="whatsapp" asChild>
              <a href={BRAND.whatsappPrefilled} target="_blank" rel="noopener noreferrer">
                <MessageCircle className="size-4" />
                Message on WhatsApp
              </a>
            </Button>
            <Button variant="outline" asChild>
              <a href={mapsUrl} target="_blank" rel="noopener noreferrer">
                <Navigation className="size-4" />
                Get directions
                <ExternalLink className="size-3.5 opacity-70" />
              </a>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
