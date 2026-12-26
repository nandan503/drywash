import * as React from "react";
import { apiFetch, setCsrfToken, type PublicMeta } from "@/lib/api";
import { BRAND } from "@/lib/constants";

export type ThemeMode = "light" | "dark";
export type InstallResult = "accepted" | "dismissed" | "ios" | "unavailable";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
  prompt(): Promise<void>;
}

export const DEFAULT_META: PublicMeta = {
  brand_name: BRAND.name,
  owner_name: BRAND.owner,
  business_email: BRAND.email,
  business_phone: BRAND.phone,
  whatsapp_url: BRAND.whatsappUrl,
  business_address: BRAND.address,
  google_maps_url: BRAND.mapsUrl,
  operating_hours: BRAND.hours,
  tax_rate_percent: 5,
  upi_vpa: "8447482005@upi",
  owner_initialized: false,
  customer: null,
  admin: null,
  csrf_token: "",
};

const THEME_STORAGE_KEY = "drywash_theme";

function getInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "light";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
  if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
    return "dark";
  }
  return "light";
}

function detectStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const displayStandalone = window.matchMedia?.("(display-mode: standalone)").matches ?? false;
  const iosStandalone = Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
  return displayStandalone || iosStandalone;
}

function detectIosSafari(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  const isIosDevice =
    /iphone|ipad|ipod/i.test(ua) ||
    (window.navigator.platform === "MacIntel" && window.navigator.maxTouchPoints > 1);
  if (!isIosDevice) return false;
  // Safari on iOS (exclude third-party wrappers that do not support the Share -> Add to Home Screen flow).
  const isExcluded = /crios|fxios|edgios|opios/i.test(ua);
  const isSafari = /safari/i.test(ua);
  return isSafari && !isExcluded;
}

export interface AppContextValue {
  meta: PublicMeta;
  metaLoaded: boolean;
  refreshMeta: () => Promise<PublicMeta>;
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  isInstalled: boolean;
  isIosSafari: boolean;
  hasNativeInstallPrompt: boolean;
  canInstallPwa: boolean;
  installPwa: () => Promise<InstallResult>;
  iosInstallOpen: boolean;
  setIosInstallOpen: (open: boolean) => void;
}

const AppContext = React.createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [meta, setMeta] = React.useState<PublicMeta>(DEFAULT_META);
  const [metaLoaded, setMetaLoaded] = React.useState(false);
  const [theme, setThemeState] = React.useState<ThemeMode>(getInitialTheme);
  const [deferredPrompt, setDeferredPrompt] = React.useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = React.useState<boolean>(detectStandalone);
  const [isIosSafari] = React.useState<boolean>(detectIosSafari);
  const [iosInstallOpen, setIosInstallOpen] = React.useState(false);

  const applyTheme = React.useCallback((next: ThemeMode) => {
    setThemeState(next);
    if (typeof document !== "undefined") {
      document.documentElement.classList.toggle("dark", next === "dark");
      document.documentElement.setAttribute("data-theme", next);
    }
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Ignore storage access errors in restricted contexts.
    }
  }, []);

  React.useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    document.documentElement.setAttribute("data-theme", theme);
  }, [theme]);

  const toggleTheme = React.useCallback(() => {
    applyTheme(theme === "dark" ? "light" : "dark");
  }, [applyTheme, theme]);

  const refreshMeta = React.useCallback(async (): Promise<PublicMeta> => {
    try {
      const data = await apiFetch<Partial<PublicMeta>>("/api/public/meta", { method: "GET" });
      if (typeof data.csrf_token === "string" && data.csrf_token) {
        setCsrfToken(data.csrf_token);
      }
      const merged: PublicMeta = {
        ...DEFAULT_META,
        ...data,
        tax_rate_percent:
          typeof data.tax_rate_percent === "number" && Number.isFinite(data.tax_rate_percent)
            ? data.tax_rate_percent
            : DEFAULT_META.tax_rate_percent,
        customer: data.customer ?? null,
        admin: data.admin ?? null,
      };
      setMeta(merged);
      setMetaLoaded(true);
      return merged;
    } catch {
      setMetaLoaded(true);
      return DEFAULT_META;
    }
  }, []);

  React.useEffect(() => {
    void refreshMeta();
  }, [refreshMeta]);

  React.useEffect(() => {
    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setIosInstallOpen(false);
    };

    const standaloneQuery = window.matchMedia?.("(display-mode: standalone)");
    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      if (event.matches) {
        setIsInstalled(true);
        setDeferredPrompt(null);
      }
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    standaloneQuery?.addEventListener?.("change", handleDisplayModeChange);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
      standaloneQuery?.removeEventListener?.("change", handleDisplayModeChange);
    };
  }, []);

  const installPwa = React.useCallback(async (): Promise<InstallResult> => {
    if (isInstalled) return "unavailable";
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      if (choice.outcome === "accepted") {
        setIsInstalled(true);
      }
      return choice.outcome;
    }
    if (isIosSafari) {
      setIosInstallOpen(true);
      return "ios";
    }
    return "unavailable";
  }, [deferredPrompt, isInstalled, isIosSafari]);

  const hasNativeInstallPrompt = Boolean(deferredPrompt);
  const canInstallPwa = !isInstalled && (hasNativeInstallPrompt || isIosSafari);

  const value = React.useMemo<AppContextValue>(
    () => ({
      meta,
      metaLoaded,
      refreshMeta,
      theme,
      setTheme: applyTheme,
      toggleTheme,
      isInstalled,
      isIosSafari,
      hasNativeInstallPrompt,
      canInstallPwa,
      installPwa,
      iosInstallOpen,
      setIosInstallOpen,
    }),
    [
      meta,
      metaLoaded,
      refreshMeta,
      theme,
      applyTheme,
      toggleTheme,
      isInstalled,
      isIosSafari,
      hasNativeInstallPrompt,
      canInstallPwa,
      installPwa,
      iosInstallOpen,
    ]
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = React.useContext(AppContext);
  if (!ctx) {
    throw new Error("useApp must be used inside <AppProvider>");
  }
  return ctx;
}
