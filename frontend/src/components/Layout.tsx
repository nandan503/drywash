import * as React from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import {
  Clock,
  Download,
  ExternalLink,
  Mail,
  MapPin,
  Menu,
  MessageCircle,
  Moon,
  Navigation,
  Phone,
  PlusSquare,
  Share,
  Shield,
  Sun,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/AppContext";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/controls";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { BRAND } from "@/lib/constants";
import { cn } from "@/lib/utils";

interface NavItem {
  label: string;
  to: string;
  end?: boolean;
}

function BrandMark({ sizeClass = "size-9", forceDark = false }: { sizeClass?: string; forceDark?: boolean }) {
  if (forceDark) {
    return (
      <img
        src="/images/logo-dark.svg"
        alt="DRY WASH logo"
        className={cn(sizeClass, "shrink-0")}
      />
    );
  }
  return (
    <>
      <img
        src="/images/logo.svg"
        alt="DRY WASH logo"
        className={cn(sizeClass, "shrink-0 dark:hidden")}
      />
      <img
        src="/images/logo-dark.svg"
        alt="DRY WASH logo"
        className={cn(sizeClass, "shrink-0 hidden dark:block")}
      />
    </>
  );
}

export function Layout({ children }: { children?: React.ReactNode }) {
  const {
    meta,
    theme,
    toggleTheme,
    canInstallPwa,
    isInstalled,
    installPwa,
    iosInstallOpen,
    setIosInstallOpen,
  } = useApp();
  const [drawerOpen, setDrawerOpen] = React.useState(false);
  const { pathname } = useLocation();

  React.useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  const navItems: NavItem[] = [
    { label: "Services", to: "/services" },
    { label: "Pricing", to: "/pricing" },
    { label: "Track an order", to: "/track" },
    { label: "About", to: "/about" },
    { label: "Contact", to: "/contact" },
    meta.customer
      ? { label: "Dashboard", to: "/dashboard" }
      : { label: "Log in", to: "/account" },
  ];

  const brandName = meta.brand_name || BRAND.name;
  const ownerName = meta.owner_name || BRAND.owner;
  const phone = meta.business_phone || BRAND.phone;
  const email = meta.business_email || BRAND.email;
  const address = meta.business_address || BRAND.address;
  const hours = meta.operating_hours || BRAND.hours;
  const adminHref = meta.admin ? "/admin" : "/admin/login";
  const adminLabel = meta.admin ? "Admin console" : "Admin";

  const handleInstallClick = async () => {
    const result = await installPwa();
    if (result === "accepted") {
      toast.success("DRY WASH is installed on your device.");
    } else if (result === "unavailable") {
      toast.info("Open your browser menu and choose Add to Home Screen.");
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* Slim Shop Utility Bar */}
      <div className="bg-[#051230] text-[#f5f4f0]/90 border-b border-[#f5f4f0]/10 text-xs">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-9 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <span className="inline-flex items-center gap-1.5 truncate">
              <MapPin className="size-3.5 text-[#b5d1cc] shrink-0" />
              <span className="truncate font-medium">Sector 107, Noida</span>
              <span className="hidden md:inline text-[#f5f4f0]/55">Shop No. 4, Lotus 300</span>
            </span>
            <a
              href={`tel:${phone}`}
              className="hidden sm:inline-flex items-center gap-1.5 hover:text-[#b5d1cc] transition-colors font-mono tabular-nums shrink-0"
            >
              <Phone className="size-3.5 text-[#b5d1cc]" />
              <span>{phone}</span>
            </a>
            <span className="hidden lg:inline-flex items-center gap-1.5 text-[#f5f4f0]/75 shrink-0">
              <Clock className="size-3.5 text-[#97acc8]" />
              <span>{hours}</span>
            </span>
          </div>

          <div className="flex items-center gap-3.5 shrink-0">
            <a
              href={BRAND.whatsappPrefilled}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#f5f4f0]/90 hover:text-[#b4cdc2] transition-colors"
            >
              <MessageCircle className="size-3.5 text-[#b4cdc2]" />
              <span className="hidden sm:inline">WhatsApp</span>
            </a>
            <a
              href={BRAND.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[#f5f4f0]/90 hover:text-[#b5d1cc] transition-colors"
            >
              <Navigation className="size-3.5 text-[#b5d1cc]" />
              <span className="hidden sm:inline">Directions</span>
            </a>
            <span className="h-3.5 w-px bg-[#f5f4f0]/20" aria-hidden="true" />
            <Link
              to={adminHref}
              className="inline-flex items-center gap-1 font-medium text-[#f5f4f0]/90 hover:text-[#b5d1cc] transition-colors"
            >
              <Shield className="size-3.5 text-[#97acc8]" />
              <span>{adminLabel}</span>
            </Link>
          </div>
        </div>
      </div>

      {/* Sticky Header */}
      <header className="sticky top-0 z-40 glass-surface border-b border-border">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-3">
          {/* Hanko Seal + Wordmark */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0 whitespace-nowrap">
            <BrandMark sizeClass="size-9 sm:size-10" />
            <span className="font-display text-lg font-semibold tracking-tight text-foreground">
              {brandName}
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
            {navItems.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    "px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap transition-colors",
                    isActive
                      ? "bg-secondary text-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right Controls */}
          <div className="flex items-center gap-2 shrink-0">
            {canInstallPwa && !isInstalled ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void handleInstallClick()}
                className="hidden sm:inline-flex gap-1.5"
              >
                <Download className="size-3.5" />
                <span className="hidden xl:inline">Install app</span>
                <span className="xl:hidden">Install</span>
              </Button>
            ) : null}

            {/* Light / Dark Toggle */}
            <div
              className="hidden sm:inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 h-9"
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            >
              <Sun
                className={cn(
                  "size-3.5 transition-colors",
                  theme === "light" ? "text-[#762c19]" : "text-muted-foreground"
                )}
              />
              <Switch
                checked={theme === "dark"}
                onCheckedChange={toggleTheme}
                aria-label="Toggle dark mode"
                className="data-[state=checked]:bg-[#006d7a] dark:data-[state=checked]:bg-[#0093a5]"
              />
              <Moon
                className={cn(
                  "size-3.5 transition-colors",
                  theme === "dark" ? "text-[#b5d1cc]" : "text-muted-foreground"
                )}
              />
            </div>

            <Button asChild variant="aqua" size="sm" className="h-9 px-3.5 sm:px-4">
              <Link to="/book">Book a pickup</Link>
            </Button>

            {/* Mobile Drawer Trigger */}
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="lg:hidden border border-border size-9"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
            >
              <Menu className="size-5" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col">{children ?? <Outlet />}</main>

      {/* Deep Indigo Footer */}
      <footer className="bg-[#051230] text-[#f5f4f0] mt-auto border-t border-[#f5f4f0]/10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10">
            {/* Brand & Owner */}
            <div className="lg:col-span-4 space-y-4">
              <Link to="/" className="inline-flex items-center gap-3">
                <BrandMark sizeClass="size-10" forceDark />
                <span className="font-display text-xl font-semibold tracking-tight text-[#f5f4f0]">
                  {brandName}
                </span>
              </Link>
              <p className="text-sm text-[#f5f4f0]/80 leading-relaxed max-w-sm">
                Doorstep laundry pickup, dry cleaning, steam pressing, and shoe, blanket, and
                curtain care in Sector 107, Noida.
              </p>
              <p className="text-xs text-[#f5f4f0]/70">
                Owner: <span className="font-medium text-[#f5f4f0]">{ownerName}</span>
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1">
                <Button asChild variant="whatsapp" size="sm">
                  <a href={BRAND.whatsappPrefilled} target="_blank" rel="noopener noreferrer">
                    <MessageCircle className="size-3.5" />
                    Message on WhatsApp
                  </a>
                </Button>
                <Button asChild variant="outlineLight" size="sm">
                  <a href={BRAND.mapsUrl} target="_blank" rel="noopener noreferrer">
                    <Navigation className="size-3.5" />
                    Get directions
                  </a>
                </Button>
              </div>
            </div>

            {/* Explore */}
            <div className="lg:col-span-2 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#f5f4f0]">Explore</h3>
              <ul className="space-y-2 text-sm text-[#f5f4f0]/78">
                <li>
                  <Link to="/" className="hover:text-[#b5d1cc] transition-colors">
                    Home
                  </Link>
                </li>
                <li>
                  <Link to="/services" className="hover:text-[#b5d1cc] transition-colors">
                    Services
                  </Link>
                </li>
                <li>
                  <Link to="/pricing" className="hover:text-[#b5d1cc] transition-colors">
                    Pricing
                  </Link>
                </li>
                <li>
                  <Link to="/book" className="hover:text-[#b5d1cc] transition-colors">
                    Book a pickup
                  </Link>
                </li>
                <li>
                  <Link to="/track" className="hover:text-[#b5d1cc] transition-colors">
                    Track an order
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="hover:text-[#b5d1cc] transition-colors">
                    About
                  </Link>
                </li>
              </ul>
            </div>

            {/* Customer Help */}
            <div className="lg:col-span-2 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#f5f4f0]">Customer help</h3>
              <ul className="space-y-2 text-sm text-[#f5f4f0]/78">
                <li>
                  <Link to="/orders" className="hover:text-[#b5d1cc] transition-colors">
                    Order history
                  </Link>
                </li>
                <li>
                  <Link
                    to={meta.customer ? "/dashboard" : "/account"}
                    className="hover:text-[#b5d1cc] transition-colors"
                  >
                    {meta.customer ? "My dashboard" : "Log in"}
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-[#b5d1cc] transition-colors">
                    Contact
                  </Link>
                </li>
                <li>
                  <Link to="/faqs" className="hover:text-[#b5d1cc] transition-colors">
                    FAQs
                  </Link>
                </li>
                <li>
                  <Link to={adminHref} className="hover:text-[#b5d1cc] transition-colors">
                    Admin portal
                  </Link>
                </li>
              </ul>
            </div>

            {/* Shop Details */}
            <div className="lg:col-span-4 space-y-3">
              <h3 className="font-display text-sm font-semibold text-[#f5f4f0]">Shop details</h3>
              <ul className="space-y-3 text-sm text-[#f5f4f0]/80">
                <li className="flex items-start gap-2.5">
                  <MapPin className="size-4 text-[#b5d1cc] shrink-0 mt-0.5" />
                  <span>{address}</span>
                </li>
                <li className="flex items-center gap-2.5">
                  <Phone className="size-4 text-[#b5d1cc] shrink-0" />
                  <a
                    href={`tel:${phone}`}
                    className="hover:text-[#b5d1cc] transition-colors font-mono tabular-nums"
                  >
                    {phone}
                  </a>
                </li>
                <li className="flex items-center gap-2.5">
                  <Mail className="size-4 text-[#b5d1cc] shrink-0" />
                  <a
                    href={`mailto:${email}`}
                    className="hover:text-[#b5d1cc] transition-colors break-all"
                  >
                    {email}
                  </a>
                </li>
                <li className="flex items-center gap-2.5">
                  <Clock className="size-4 text-[#97acc8] shrink-0" />
                  <span>{hours}</span>
                </li>
              </ul>

              <div className="pt-2 flex flex-wrap gap-4 text-xs">
                <a
                  href={BRAND.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#b5d1cc] hover:underline"
                >
                  Open Google Maps
                  <ExternalLink className="size-3" />
                </a>
                {canInstallPwa && !isInstalled ? (
                  <button
                    type="button"
                    onClick={() => void handleInstallClick()}
                    className="inline-flex items-center gap-1 text-[#b4cdc2] hover:underline cursor-pointer"
                  >
                    <Download className="size-3" />
                    Install app
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className="mt-12 pt-6 border-t border-[#f5f4f0]/10 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#f5f4f0]/65">
            <p>
              &copy; {new Date().getFullYear()} {brandName}. Owner:{" "}
              <span className="text-[#f5f4f0]/90 font-medium">{ownerName}</span>.
            </p>
            <p>Shop No. 4, Lotus 300, Sector 107, Noida</p>
          </div>
        </div>
      </footer>

      {/* Mobile Slide-Out Drawer Menu */}
      <DialogPrimitive.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-[#051230]/65 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
          <DialogPrimitive.Content
            aria-label="Mobile menu"
            className="fixed inset-y-0 right-0 z-50 flex w-[86%] max-w-sm flex-col bg-card text-card-foreground border-l border-border shadow-atelier-lg outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:slide-in-from-right data-[state=closed]:slide-out-to-right duration-200"
          >
            <div className="flex items-center justify-between px-5 h-16 border-b border-border">
              <div className="flex items-center gap-2.5">
                <BrandMark sizeClass="size-9" />
                <div>
                  <DialogPrimitive.Title className="font-display text-base font-semibold tracking-tight text-foreground leading-none">
                    {brandName}
                  </DialogPrimitive.Title>
                  <DialogPrimitive.Description className="text-xs text-muted-foreground mt-0.5">
                    Sector 107, Noida
                  </DialogPrimitive.Description>
                </div>
              </div>
              <DialogPrimitive.Close
                aria-label="Close menu"
                className="rounded-md p-2 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors cursor-pointer"
              >
                <X className="size-5" />
              </DialogPrimitive.Close>
            </div>

            <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5">
              <nav aria-label="Mobile navigation" className="flex flex-col gap-1">
                <NavLink
                  to="/"
                  end
                  onClick={() => setDrawerOpen(false)}
                  className={({ isActive }) =>
                    cn(
                      "rounded-md px-3.5 py-2.5 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-secondary text-foreground font-semibold"
                        : "text-foreground/85 hover:bg-muted"
                    )
                  }
                >
                  Home
                </NavLink>
                {navItems.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        "rounded-md px-3.5 py-2.5 text-sm font-medium transition-colors",
                        isActive
                          ? "bg-secondary text-foreground font-semibold"
                          : "text-foreground/85 hover:bg-muted"
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
                <Link
                  to="/orders"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-md px-3.5 py-2.5 text-sm font-medium text-foreground/85 hover:bg-muted transition-colors"
                >
                  Order history
                </Link>
                <Link
                  to="/faqs"
                  onClick={() => setDrawerOpen(false)}
                  className="rounded-md px-3.5 py-2.5 text-sm font-medium text-foreground/85 hover:bg-muted transition-colors"
                >
                  FAQs
                </Link>
              </nav>

              <div className="space-y-2.5 pt-3 border-t border-border">
                <Button asChild variant="aqua" className="w-full" size="lg">
                  <Link to="/book" onClick={() => setDrawerOpen(false)}>
                    Book a pickup
                  </Link>
                </Button>
                {canInstallPwa && !isInstalled ? (
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setDrawerOpen(false);
                      void handleInstallClick();
                    }}
                  >
                    <Download className="size-4" />
                    Install app
                  </Button>
                ) : null}
              </div>

              {/* Light / Dark Switch Row */}
              <div className="flex items-center justify-between rounded-md border border-border bg-muted/60 px-4 py-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  {theme === "dark" ? (
                    <Moon className="size-4 text-[#b5d1cc]" />
                  ) : (
                    <Sun className="size-4 text-[#762c19]" />
                  )}
                  <span>{theme === "dark" ? "Dark mode" : "Light mode"}</span>
                </div>
                <Switch
                  checked={theme === "dark"}
                  onCheckedChange={toggleTheme}
                  aria-label="Toggle dark mode"
                  className="data-[state=checked]:bg-[#006d7a] dark:data-[state=checked]:bg-[#0093a5]"
                />
              </div>

              {/* Shop Contact & Admin */}
              <div className="space-y-1.5 pt-3 border-t border-border text-sm">
                <a
                  href={`tel:${phone}`}
                  className="flex items-center gap-2.5 rounded-md px-3 py-2 hover:bg-muted transition-colors font-mono tabular-nums"
                >
                  <Phone className="size-4 text-[#006d7a] dark:text-[#97acc8]" />
                  <span>{phone}</span>
                </a>
                <a
                  href={BRAND.whatsappPrefilled}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 rounded-md px-3 py-2 hover:bg-muted transition-colors"
                >
                  <MessageCircle className="size-4 text-[#112f2c] dark:text-[#b4cdc2]" />
                  <span>Message on WhatsApp</span>
                </a>
                <a
                  href={BRAND.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-2.5 rounded-md px-3 py-2 hover:bg-muted transition-colors"
                >
                  <Navigation className="size-4 text-[#006d7a] dark:text-[#97acc8]" />
                  <span>Get directions</span>
                </a>
                <Link
                  to={adminHref}
                  onClick={() => setDrawerOpen(false)}
                  className="flex items-center gap-2.5 rounded-md px-3 py-2 hover:bg-muted transition-colors"
                >
                  <Shield className="size-4 text-foreground" />
                  <span>{adminLabel}</span>
                </Link>
              </div>
            </div>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>

      {/* iOS Safari Add to Home Screen Instructions */}
      <Dialog open={iosInstallOpen} onOpenChange={setIosInstallOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2.5">
              <BrandMark sizeClass="size-8" />
              Install {brandName} on iPhone
            </DialogTitle>
            <DialogDescription>
              Add {brandName} to your Home Screen for quick pickup booking and order tracking.
            </DialogDescription>
          </DialogHeader>
          <ol className="space-y-3 text-sm py-2">
            <li className="flex items-start gap-3 rounded-md border border-border bg-muted/60 p-3">
              <Share className="size-4 text-[#006d7a] dark:text-[#97acc8] shrink-0 mt-0.5" />
              <span>
                Tap the <strong>Share</strong> icon in Safari.
              </span>
            </li>
            <li className="flex items-start gap-3 rounded-md border border-border bg-muted/60 p-3">
              <PlusSquare className="size-4 text-[#006d7a] dark:text-[#97acc8] shrink-0 mt-0.5" />
              <span>
                Choose <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
              </span>
            </li>
          </ol>
          <DialogFooter>
            <Button type="button" variant="aqua" onClick={() => setIosInstallOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default Layout;
