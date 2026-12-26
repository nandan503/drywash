import * as React from "react";
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import {
  Bell,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  FileText,
  KeyRound,
  Loader2,
  LocateFixed,
  LogIn,
  LogOut,
  MapPin,
  Package,
  Plus,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  User,
  UserPlus,
  XCircle,
  Clock,
  ArrowRight,
  AlertCircle,
} from "lucide-react";

import { useApp } from "@/components/AppContext";
import { OrderStatusBadge, PaymentStatusBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Separator, Skeleton } from "@/components/ui/controls";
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  apiFetch,
  type BookingRecord,
  type CustomerAddress,
  type NotificationItem,
} from "@/lib/api";
import { BRAND } from "@/lib/constants";
import { cn, formatCurrency, formatDateTime } from "@/lib/utils";

interface AccountMeResponse {
  customer: {
    id: number;
    customer_uid: string;
    name: string;
    mobile: string;
    email: string;
    default_address: string;
  };
  addresses: CustomerAddress[];
  orders: BookingRecord[];
  active_orders: BookingRecord[];
  notifications: NotificationItem[];
}

/* ============================================================================
 * 1. AccountPage (/account, /login, /register)
 * ==========================================================================*/
export function AccountPage() {
  const { meta, metaLoaded, refreshMeta } = useApp();
  const location = useLocation();
  const navigate = useNavigate();

  const defaultTab = location.pathname === "/register" ? "register" : "login";
  const [tab, setTab] = React.useState<string>(defaultTab);

  React.useEffect(() => {
    if (location.pathname === "/register") setTab("register");
    else if (location.pathname === "/login") setTab("login");
  }, [location.pathname]);

  // Log in state
  const [loginIdentifier, setLoginIdentifier] = React.useState("");
  const [loginPassword, setLoginPassword] = React.useState("");
  const [loggingIn, setLoggingIn] = React.useState(false);

  // Register state
  const [regName, setRegName] = React.useState("");
  const [regMobile, setRegMobile] = React.useState("");
  const [regEmail, setRegEmail] = React.useState("");
  const [regAddress, setRegAddress] = React.useState("");
  const [regPassword, setRegPassword] = React.useState("");
  const [regConfirm, setRegConfirm] = React.useState("");
  const [registering, setRegistering] = React.useState(false);

  // Forgot password dialog
  const [forgotOpen, setForgotOpen] = React.useState(false);
  const [forgotEmail, setForgotEmail] = React.useState("");
  const [forgotSubmitting, setForgotSubmitting] = React.useState(false);
  const [forgotResult, setForgotResult] = React.useState<string>("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!loginIdentifier.trim() || !loginPassword) {
      toast.error("Enter your email/mobile and password.");
      return;
    }
    setLoggingIn(true);
    try {
      await apiFetch("/api/account/login", {
        method: "POST",
        body: JSON.stringify({
          identifier: loginIdentifier.trim(),
          password: loginPassword,
        }),
      });
      await refreshMeta();
      toast.success("Welcome back to DRY WASH!");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Invalid credentials.");
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    if (regPassword !== regConfirm) {
      toast.error("Passwords do not match.");
      return;
    }
    setRegistering(true);
    try {
      await apiFetch("/api/account/register", {
        method: "POST",
        body: JSON.stringify({
          name: regName.trim(),
          mobile: regMobile.trim(),
          email: regEmail.trim(),
          default_address: regAddress.trim(),
          password: regPassword,
          confirm_password: regConfirm,
        }),
      });
      await refreshMeta();
      toast.success("Your DRY WASH account is ready!");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not create account.");
    } finally {
      setRegistering(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    if (!forgotEmail.trim()) {
      toast.error("Enter your registered email address.");
      return;
    }
    setForgotSubmitting(true);
    setForgotResult("");
    try {
      const res = await apiFetch<{ message: string }>("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      setForgotResult(res.message);
      toast.success("Password reset request processed.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Request failed.");
    } finally {
      setForgotSubmitting(false);
    }
  }

  async function handleLogout() {
    try {
      await apiFetch("/api/account/logout", { method: "POST" });
      await refreshMeta();
      toast.success("Signed out.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sign out.");
    }
  }

  return (
    <div className="min-h-screen pb-20">
      <section className="bg-[#051230] text-[#f5f4f0] border-b border-[#f5f4f0]/10">
        <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 text-center space-y-3">
          <h1 className="ts-title text-3xl sm:text-4xl text-[#f5f4f0]">
            Your account
          </h1>
          <p className="mx-auto max-w-xl text-sm text-[#f5f4f0]/80 sm:text-base leading-relaxed">
            Save pickup addresses, follow active orders, and download GST invoices from one place.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-xl px-4 -mt-6 relative z-10 sm:px-6">
        {!metaLoaded ? (
          <Card className="p-8">
            <div className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-1/2" />
            </div>
          </Card>
        ) : meta.customer ? (
          <Card className="shadow-sm border-border">
            <CardHeader className="text-center items-center pb-4">
              <span className="flex size-14 items-center justify-center rounded-full bg-[#b4cdc2]/50 text-[#112f2c] dark:bg-[#112f2c]/70 dark:text-[#b4cdc2]">
                <CheckCircle2 className="size-7" />
              </span>
              <CardTitle className="mt-2 text-2xl">
                Signed in as {meta.customer.name}
              </CardTitle>
              <CardDescription>
                Your customer session is active. Manage your pickups, addresses, and invoices on your
                dashboard.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <Button asChild variant="aqua" size="lg" className="w-full">
                <Link to="/dashboard">
                  Open dashboard
                  <ArrowRight className="size-4" />
                </Link>
              </Button>
              <div className="grid grid-cols-2 gap-2.5">
                <Button asChild variant="outline">
                  <Link to="/book">Book a pickup</Link>
                </Button>
                <Button type="button" variant="ghost" onClick={handleLogout}>
                  <LogOut className="size-4" />
                  Log out
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="shadow-sm border-border">
            <CardContent className="p-6">
              <Tabs value={tab} onValueChange={setTab} className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="login" className="gap-1.5">
                    <LogIn className="size-3.5" />
                    Log in
                  </TabsTrigger>
                  <TabsTrigger value="register" className="gap-1.5">
                    <UserPlus className="size-3.5" />
                    Create account
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="login">
                  <form onSubmit={handleLogin} className="space-y-4 pt-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="login-identifier">Email or Mobile Number</Label>
                      <Input
                        id="login-identifier"
                        placeholder="you@example.com or 10-digit mobile"
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        autoComplete="username"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="login-password">Password</Label>
                        <button
                          type="button"
                          onClick={() => {
                            setForgotEmail(
                              loginIdentifier.includes("@") ? loginIdentifier : ""
                            );
                            setForgotResult("");
                            setForgotOpen(true);
                          }}
                          className="text-xs font-semibold text-[#006d7a] hover:underline dark:text-[#b5d1cc] cursor-pointer"
                        >
                          Forgot password?
                        </button>
                      </div>
                      <Input
                        id="login-password"
                        type="password"
                        placeholder="Enter your password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        autoComplete="current-password"
                      />
                    </div>
                    <Button
                      type="submit"
                      variant="aqua"
                      size="lg"
                      className="w-full"
                      disabled={loggingIn}
                    >
                      {loggingIn ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <LogIn className="size-4" />
                      )}
                      Log in
                    </Button>
                  </form>
                </TabsContent>

                <TabsContent value="register">
                  <form onSubmit={handleRegister} className="space-y-4 pt-2">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-name">Full Name *</Label>
                        <Input
                          id="reg-name"
                          placeholder="e.g. Priya Verma"
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          autoComplete="name"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-mobile">Mobile Number *</Label>
                        <Input
                          id="reg-mobile"
                          type="tel"
                          placeholder="10-digit mobile"
                          value={regMobile}
                          onChange={(e) => setRegMobile(e.target.value)}
                          autoComplete="tel"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-email">Email Address *</Label>
                      <Input
                        id="reg-email"
                        type="email"
                        placeholder="you@example.com"
                        value={regEmail}
                        onChange={(e) => setRegEmail(e.target.value)}
                        autoComplete="email"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-address">Default Pickup Address (Optional)</Label>
                      <Textarea
                        id="reg-address"
                        placeholder="Tower / Flat, Lotus 300, Sector 107, Noida"
                        value={regAddress}
                        onChange={(e) => setRegAddress(e.target.value)}
                        className="min-h-[68px]"
                      />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-password">Password *</Label>
                        <Input
                          id="reg-password"
                          type="password"
                          placeholder="8+ chars, letters & numbers"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          autoComplete="new-password"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-confirm">Confirm Password *</Label>
                        <Input
                          id="reg-confirm"
                          type="password"
                          placeholder="Repeat password"
                          value={regConfirm}
                          onChange={(e) => setRegConfirm(e.target.value)}
                          autoComplete="new-password"
                        />
                      </div>
                    </div>

                    <p className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                      <ShieldCheck className="size-3.5 text-[#112f2c] dark:text-[#b4cdc2] shrink-0" />
                      Passwords are hashed with Argon2id. Minimum 8 characters with letters &amp; numbers.
                    </p>

                    <Button
                      type="submit"
                      variant="aqua"
                      size="lg"
                      className="w-full"
                      disabled={registering}
                    >
                      {registering ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <UserPlus className="size-4" />
                      )}
                      Create account
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>

              <Separator className="my-5" />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>Just want to look up an order?</span>
                <div className="flex gap-3">
                  <Link
                    to="/track"
                    className="font-semibold text-[#006d7a] hover:underline dark:text-[#b5d1cc]"
                  >
                    Track an order
                  </Link>
                  <Link
                    to="/orders"
                    className="font-semibold text-[#006d7a] hover:underline dark:text-[#b5d1cc]"
                  >
                    Order history
                  </Link>
                </div>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Forgot Password Dialog */}
      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-5 text-[#006d7a] dark:text-[#0093a5]" />
              Reset password
            </DialogTitle>
            <DialogDescription>
              Enter your registered email address to request a 15-minute password reset link.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleForgot} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="forgot-email">Registered Email</Label>
              <Input
                id="forgot-email"
                type="email"
                placeholder="you@example.com"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
              />
            </div>
            {forgotResult && (
              <div className="rounded-lg border border-[#b5d1cc] dark:border-[#2e456e] bg-[#e4ecea]/60 p-3 text-xs text-foreground dark:bg-[#152544]/65">
                {forgotResult}
              </div>
            )}
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setForgotOpen(false)}>
                Close
              </Button>
              <Button type="submit" variant="aqua" disabled={forgotSubmitting}>
                {forgotSubmitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <KeyRound className="size-4" />
                )}
                Send reset link
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ============================================================================
 * 2. ResetPasswordPage (/reset-password)
 * ==========================================================================*/
export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = (searchParams.get("token") || "").trim();

  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [success, setSuccess] = React.useState(false);
  const [error, setError] = React.useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password.length < 8 || !/[a-zA-Z]/.test(password) || !/\d/.test(password)) {
      setError("Password must be at least 8 characters and include both letters and numbers.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({
          token,
          password,
          confirm_password: confirm,
        }),
      });
      setSuccess(true);
      toast.success("Password reset successfully!");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not reset password.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-[75vh] px-4 py-16 flex items-center justify-center">
      <Card className="w-full max-w-md shadow-sm">
        <CardHeader className="text-center items-center">
          <span className="flex size-12 items-center justify-center rounded-xl bg-secondary text-[#006d7a] dark:text-[#b5d1cc]">
            <KeyRound className="size-6" />
          </span>
          <CardTitle className="mt-2 text-2xl">Set new password</CardTitle>
          <CardDescription>
            Choose a strong password for your DRY WASH account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {!token ? (
            <div className="space-y-4 text-center">
              <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive text-left">
                <AlertCircle className="size-4 shrink-0" />
                Missing or invalid password reset token. Please request a fresh reset link.
              </div>
              <Button asChild variant="aqua" className="w-full">
                <Link to="/account">Back to log in</Link>
              </Button>
            </div>
          ) : success ? (
            <div className="space-y-4 text-center">
              <div className="flex items-center gap-2 rounded-lg border border-[#112f2c]/25 bg-[#b4cdc2]/40 dark:border-[#b4cdc2]/30 dark:bg-[#112f2c]/65 p-3 text-sm text-[#112f2c] dark:text-[#cfe2da] text-left">
                <CheckCircle2 className="size-4 shrink-0" />
                Your password has been updated. You can now sign in securely.
              </div>
              <Button asChild variant="aqua" className="w-full">
                <Link to="/account">Log in</Link>
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="rp-password">New Password</Label>
                <Input
                  id="rp-password"
                  type="password"
                  placeholder="8+ chars, letters & numbers"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rp-confirm">Confirm New Password</Label>
                <Input
                  id="rp-confirm"
                  type="password"
                  placeholder="Repeat new password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              </div>
              {error && (
                <p className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                  {error}
                </p>
              )}
              <Button type="submit" variant="aqua" size="lg" className="w-full" disabled={submitting}>
                {submitting ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="size-4" />
                )}
                Save password
              </Button>
            </form>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

/* ============================================================================
 * 3. CustomerDashboardPage (/dashboard)
 * ==========================================================================*/
export function CustomerDashboardPage() {
  const { meta, metaLoaded, refreshMeta } = useApp();
  const navigate = useNavigate();

  const [data, setData] = React.useState<AccountMeResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState("");

  // Add address state
  const [addrLabel, setAddrLabel] = React.useState("Home");
  const [addrLine, setAddrLine] = React.useState("");
  const [addrLat, setAddrLat] = React.useState<number | null>(null);
  const [addrLng, setAddrLng] = React.useState<number | null>(null);
  const [addrDefault, setAddrDefault] = React.useState(false);
  const [savingAddr, setSavingAddr] = React.useState(false);
  const [gpsLoading, setGpsLoading] = React.useState(false);

  // Profile edit state
  const [profName, setProfName] = React.useState("");
  const [profEmail, setProfEmail] = React.useState("");
  const [profAddress, setProfAddress] = React.useState("");
  const [savingProfile, setSavingProfile] = React.useState(false);
  const profileSeededRef = React.useRef(false);

  // Cancel dialog
  const [cancelTarget, setCancelTarget] = React.useState<BookingRecord | null>(null);
  const [cancelReason, setCancelReason] = React.useState("");
  const [cancelling, setCancelling] = React.useState(false);

  const loadDashboard = React.useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiFetch<AccountMeResponse>("/api/account/me");
      setData(res);
      setError("");
      if (!profileSeededRef.current) {
        profileSeededRef.current = true;
        setProfName(res.customer.name || "");
        setProfEmail(res.customer.email || "");
        setProfAddress(res.customer.default_address || "");
      }
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : "Failed to load dashboard.");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (!metaLoaded || !meta.customer) return;
    void loadDashboard(false);
    const interval = window.setInterval(() => {
      void loadDashboard(true);
    }, 10000);
    return () => window.clearInterval(interval);
  }, [metaLoaded, meta.customer, loadDashboard]);

  if (metaLoaded && !meta.customer) {
    return <Navigate to="/account" replace />;
  }

  async function handleSignOut() {
    try {
      await apiFetch("/api/account/logout", { method: "POST" });
      await refreshMeta();
      toast.success("Signed out safely.");
      navigate("/", { replace: true });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not sign out.");
    }
  }

  async function handleMarkAllRead() {
    try {
      await apiFetch("/api/account/notifications/read", { method: "POST" });
      setData((prev) =>
        prev
          ? {
              ...prev,
              notifications: prev.notifications.map((n) => ({ ...n, is_read: 1 })),
            }
          : prev
      );
      toast.success("All notifications marked as read.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.");
    }
  }

  function handleAttachGps() {
    if (!navigator.geolocation) {
      toast.error("Geolocation is unavailable on this browser.");
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        setAddrLat(lat);
        setAddrLng(lng);
        if (!addrLine.trim()) {
          setAddrLine(`GPS Pin (${lat.toFixed(5)}, ${lng.toFixed(5)}) — Sector 107, Noida`);
        }
        toast.success(`GPS attached (${lat.toFixed(4)}, ${lng.toFixed(4)}).`);
        setGpsLoading(false);
      },
      () => {
        toast.info("Location permission declined. Enter address manually.");
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    if (addrLine.trim().length < 8) {
      toast.error("Enter a complete address (at least 8 characters).");
      return;
    }
    setSavingAddr(true);
    try {
      await apiFetch("/api/account/addresses", {
        method: "POST",
        body: JSON.stringify({
          label: addrLabel.trim() || "Home",
          address_line: addrLine.trim(),
          latitude: addrLat,
          longitude: addrLng,
          is_default: addrDefault,
        }),
      });
      setAddrLine("");
      setAddrLat(null);
      setAddrLng(null);
      setAddrDefault(false);
      toast.success("Saved address added.");
      await loadDashboard(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save address.");
    } finally {
      setSavingAddr(false);
    }
  }

  async function handleDeleteAddress(id: number) {
    try {
      await apiFetch(`/api/account/addresses/${id}`, { method: "DELETE" });
      toast.success("Address deleted.");
      await loadDashboard(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete address.");
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiFetch("/api/account/profile", {
        method: "PATCH",
        body: JSON.stringify({
          name: profName.trim(),
          email: profEmail.trim(),
          default_address: profAddress.trim(),
        }),
      });
      await refreshMeta();
      await loadDashboard(true);
      toast.success("Profile updated.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not update profile.");
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleCancelOrder() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await apiFetch<{ message: string }>(
        `/api/bookings/${encodeURIComponent(cancelTarget.booking_id)}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({
            mobile: cancelTarget.mobile,
            reason: cancelReason.trim() || "Cancelled from dashboard",
          }),
        }
      );
      toast.success(res.message);
      setCancelTarget(null);
      setCancelReason("");
      await loadDashboard(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel booking.");
    } finally {
      setCancelling(false);
    }
  }

  const unreadCount = data ? data.notifications.filter((n) => !n.is_read).length : 0;

  return (
    <div className="min-h-screen pb-20">
      {/* Dashboard Header */}
      <section className="bg-[#051230] text-[#f5f4f0] border-b border-[#f5f4f0]/10">
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1.5">
              <h1 className="ts-title text-2xl sm:text-3xl text-[#f5f4f0]">
                Welcome back, {data?.customer.name || meta.customer?.name || "Member"}
              </h1>
              {data?.customer && (
                <p className="text-xs text-[#f5f4f0]/75 sm:text-sm">
                  {data.customer.email} • {data.customer.mobile} •{" "}
                  <span className="font-mono text-[#b5d1cc]">{data.customer.customer_uid}</span>
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <Button asChild variant="aqua">
                <Link to="/book">
                  <Plus className="size-4" />
                  Book a pickup
                </Link>
              </Button>
              <Button type="button" variant="outlineLight" onClick={handleSignOut}>
                <LogOut className="size-4" />
                Log out
              </Button>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 -mt-6 space-y-6 sm:px-6 lg:px-8 relative z-10">
        {/* 3 KPI Cards */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Card className="shadow-sm">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Active orders
                </p>
                <div className="mt-1 font-display text-3xl font-semibold tabular-nums text-[#051230] dark:text-[#b5d1cc]">
                  {loading ? "—" : data?.active_orders.length ?? 0}
                </div>
              </div>
              <span className="flex size-12 items-center justify-center rounded-xl bg-secondary text-[#006d7a] dark:text-[#b5d1cc]">
                <Clock className="size-6" />
              </span>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Total bookings
                </p>
                <div className="mt-1 font-display text-3xl font-semibold tabular-nums text-[#051230] dark:text-foreground">
                  {loading ? "—" : data?.orders.length ?? 0}
                </div>
              </div>
              <span className="flex size-12 items-center justify-center rounded-xl bg-[#b4cdc2]/55 text-[#112f2c] dark:bg-[#112f2c]/70 dark:text-[#b4cdc2] dark:text-[#b4cdc2]">
                <Package className="size-6" />
              </span>
            </CardContent>
          </Card>

          <Card className="shadow-sm">
            <CardContent className="flex items-center justify-between p-5">
              <div>
                <p className="text-xs font-medium text-muted-foreground">
                  Saved addresses
                </p>
                <div className="mt-1 font-display text-3xl font-semibold tabular-nums text-[#051230] dark:text-foreground">
                  {loading ? "—" : data?.addresses.length ?? 0}
                </div>
              </div>
              <span className="flex size-12 items-center justify-center rounded-xl bg-muted text-foreground">
                <MapPin className="size-6" />
              </span>
            </CardContent>
          </Card>
        </div>

        {error && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            {error}
          </div>
        )}

        {/* Main Workspace Tabs */}
        <Tabs defaultValue="bookings" className="space-y-4">
          <TabsList className="w-full justify-start overflow-x-auto h-auto flex-wrap sm:w-auto">
            <TabsTrigger value="bookings" className="gap-1.5">
              <Package className="size-3.5" />
              Recent bookings
            </TabsTrigger>
            <TabsTrigger value="notifications" className="gap-1.5">
              <Bell className="size-3.5" />
              Notifications
              {unreadCount > 0 && (
                <Badge variant="aqua" className="ml-1 px-1.5 py-0 text-[10px] tabular-nums">
                  {unreadCount}
                </Badge>
              )}
            </TabsTrigger>
            <TabsTrigger value="addresses" className="gap-1.5">
              <MapPin className="size-3.5" />
              Saved addresses
            </TabsTrigger>
            <TabsTrigger value="profile" className="gap-1.5">
              <User className="size-3.5" />
              Profile
            </TabsTrigger>
          </TabsList>

          {/* Recent bookings Tab */}
          <TabsContent value="bookings">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Recent bookings</CardTitle>
                  <CardDescription>Auto-refreshes every 10 seconds with live order progress.</CardDescription>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link to="/orders">View order history</Link>
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {loading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-24 w-full" />
                    <Skeleton className="h-24 w-full" />
                  </div>
                ) : !data || data.orders.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border py-12 text-center space-y-3">
                    <Package className="mx-auto size-8 text-muted-foreground" />
                    <div>
                      <p className="font-semibold">No pickups yet</p>
                      <p className="text-xs text-muted-foreground">
                        Schedule your first doorstep pickup in under a minute.
                      </p>
                    </div>
                    <Button asChild variant="aqua" size="sm">
                      <Link to="/book">Book a pickup</Link>
                    </Button>
                  </div>
                ) : (
                  data.orders.map((order) => (
                    <div
                      key={order.booking_id}
                      className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 transition-colors hover:border-[#006d7a] md:flex-row md:items-center md:justify-between"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-bold text-[#051230] dark:text-[#b5d1cc]">
                            {order.booking_id}
                          </span>
                          <OrderStatusBadge status={order.status} />
                          <PaymentStatusBadge status={order.payment_status} />
                        </div>
                        <p className="text-sm font-semibold truncate">
                          {order.service_summary} ({order.total_quantity} items)
                        </p>
                        <p className="text-xs text-muted-foreground flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex items-center gap-1">
                            <CalendarClock className="size-3.5 text-[#006d7a] dark:text-[#0093a5]" />
                            {order.pickup_date} • {order.pickup_time}
                          </span>
                          <span>{order.payment_method}</span>
                        </p>
                      </div>

                      <div className="flex flex-col items-start gap-2.5 sm:flex-row sm:items-center md:flex-col md:items-end lg:flex-row lg:items-center shrink-0">
                        <span className="font-display text-lg font-semibold tabular-nums">
                          {formatCurrency(order.total_amount)}
                        </span>
                        <div className="flex flex-wrap gap-2">
                          <Button asChild variant="aqua" size="sm">
                            <Link
                              to={`/track?booking_id=${encodeURIComponent(order.booking_id)}&mobile=${encodeURIComponent(order.mobile)}`}
                            >
                              Track an order
                            </Link>
                          </Button>
                          <Button asChild variant="outline" size="sm">
                            <a href={order.invoice_url} target="_blank" rel="noreferrer">
                              <FileText className="size-3.5" />
                              Invoice
                            </a>
                          </Button>
                          {order.can_cancel && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="border-destructive/40 text-destructive hover:bg-destructive/10"
                              onClick={() => setCancelTarget(order)}
                            >
                              <XCircle className="size-3.5" />
                              Cancel
                            </Button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Notifications Tab */}
          <TabsContent value="notifications">
            <Card>
              <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Notifications</CardTitle>
                  <CardDescription>Real-time alerts for pickups, status changes, and payments.</CardDescription>
                </div>
                {unreadCount > 0 && (
                  <Button type="button" variant="outline" size="sm" onClick={handleMarkAllRead}>
                    <CheckCheck className="size-3.5" />
                    Mark all read
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-2.5">
                {!data || data.notifications.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                    You have no notifications yet.
                  </div>
                ) : (
                  data.notifications.map((n) => (
                    <div
                      key={n.id}
                      className={cn(
                        "flex items-start gap-3 rounded-xl border p-3.5 transition-colors",
                        n.is_read
                          ? "border-border bg-card"
                          : "border-[#006d7a]/45 bg-[#e4ecea]/60 dark:bg-[#152544]/65"
                      )}
                    >
                      <span
                        className={cn(
                          "mt-1.5 size-2 shrink-0 rounded-full",
                          n.is_read ? "bg-muted-foreground/30" : "bg-[#006d7a] dark:bg-[#0093a5]"
                        )}
                      />
                      <div className="flex-1 min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-bold">{n.title}</span>
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {formatDateTime(n.created_at)}
                          </span>
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">{n.message}</p>
                        {n.booking_id && (
                          <Link
                            to={`/track?booking_id=${encodeURIComponent(n.booking_id)}`}
                            className="inline-flex items-center gap-1 pt-1 font-mono text-[11px] font-semibold text-[#006d7a] hover:underline dark:text-[#b5d1cc]"
                          >
                            Track {n.booking_id}
                            <ExternalLink className="size-3" />
                          </Link>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Saved addresses Tab */}
          <TabsContent value="addresses">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <Card className="lg:col-span-7">
                <CardHeader>
                  <CardTitle>Saved addresses</CardTitle>
                  <CardDescription>Quick-fill any address when booking a pickup.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {!data || data.addresses.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-muted-foreground">
                      No saved addresses yet. Add your home or office address →
                    </div>
                  ) : (
                    data.addresses.map((addr) => (
                      <div
                        key={addr.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-border p-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold">{addr.label}</span>
                            {addr.is_default === 1 && <Badge variant="teal">Default</Badge>}
                            {addr.latitude != null && addr.longitude != null && (
                              <Badge variant="outline" className="font-mono text-[10px]">
                                GPS {Number(addr.latitude).toFixed(4)}, {Number(addr.longitude).toFixed(4)}
                              </Badge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            {addr.address_line}
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${addr.label}`}
                          className="text-muted-foreground hover:text-destructive shrink-0"
                          onClick={() => handleDeleteAddress(addr.id)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card className="lg:col-span-5">
                <CardHeader>
                  <CardTitle>Add address</CardTitle>
                  <CardDescription>Enter manually or attach a live GPS pin.</CardDescription>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAddAddress} className="space-y-4">
                    <div className="space-y-1.5">
                      <Label htmlFor="addr-label">Label</Label>
                      <Input
                        id="addr-label"
                        placeholder="Home, Office, Parents..."
                        value={addrLabel}
                        onChange={(e) => setAddrLabel(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between">
                        <Label htmlFor="addr-line">Complete Address</Label>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={handleAttachGps}
                          disabled={gpsLoading}
                          className="h-7 px-2.5 text-[11px]"
                        >
                          {gpsLoading ? (
                            <Loader2 className="size-3 animate-spin" />
                          ) : (
                            <LocateFixed className="size-3" />
                          )}
                          Use GPS
                        </Button>
                      </div>
                      <Textarea
                        id="addr-line"
                        placeholder="Tower / Flat, Society, Sector 107, Noida – 201304"
                        value={addrLine}
                        onChange={(e) => setAddrLine(e.target.value)}
                      />
                      {addrLat != null && addrLng != null && (
                        <p className="font-mono text-[11px] text-[#006d7a] dark:text-[#b5d1cc]">
                          GPS pinned: {addrLat.toFixed(5)}, {addrLng.toFixed(5)}
                        </p>
                      )}
                    </div>
                    <label className="flex items-center gap-2 text-xs font-medium cursor-pointer select-none">
                      <Checkbox
                        checked={addrDefault}
                        className="data-[state=checked]:bg-[#051230] data-[state=checked]:border-[#051230] dark:data-[state=checked]:bg-[#0093a5] dark:data-[state=checked]:border-[#0093a5]"
                        onCheckedChange={(checked) => setAddrDefault(Boolean(checked))}
                      />
                      Set as default pickup address
                    </label>
                    <Button type="submit" variant="aqua" className="w-full" disabled={savingAddr}>
                      {savingAddr ? (
                        <Loader2 className="size-4 animate-spin" />
                      ) : (
                        <Plus className="size-4" />
                      )}
                      Save address
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Profile Tab */}
          <TabsContent value="profile">
            <Card className="max-w-xl">
              <CardHeader>
                <CardTitle>Profile details</CardTitle>
                <CardDescription>Keep your contact details current for WhatsApp and email alerts.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleSaveProfile} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-name">Full Name</Label>
                    <Input
                      id="prof-name"
                      value={profName}
                      onChange={(e) => setProfName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-email">Email Address</Label>
                    <Input
                      id="prof-email"
                      type="email"
                      value={profEmail}
                      onChange={(e) => setProfEmail(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="prof-addr">Default Pickup Address</Label>
                    <Textarea
                      id="prof-addr"
                      value={profAddress}
                      onChange={(e) => setProfAddress(e.target.value)}
                    />
                  </div>
                  <Button type="submit" variant="aqua" disabled={savingProfile}>
                    {savingProfile ? (
                      <Loader2 className="size-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="size-4" />
                    )}
                    Save profile
                  </Button>
                </form>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Cancel Order Dialog */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel {cancelTarget?.booking_id}?</DialogTitle>
            <DialogDescription>
              Cancellations are permitted free of charge before clothes are collected.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="dash-cancel-reason">Reason (optional)</Label>
            <Textarea
              id="dash-cancel-reason"
              placeholder="Need to reschedule pickup..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>
              Keep booking
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleCancelOrder}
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
    </div>
  );
}

/* ============================================================================
 * 4. OrderHistoryPage (/orders)
 * ==========================================================================*/
export function OrderHistoryPage() {
  const { meta, metaLoaded } = useApp();

  const [mobile, setMobile] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [orders, setOrders] = React.useState<BookingRecord[]>([]);
  const [hasLoaded, setHasLoaded] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState("");

  const [cancelTarget, setCancelTarget] = React.useState<BookingRecord | null>(null);
  const [cancelReason, setCancelReason] = React.useState("");
  const [cancelling, setCancelling] = React.useState(false);

  const loadHistory = React.useCallback(async (payload: { mobile?: string; email?: string }) => {
    setLoading(true);
    setError("");
    try {
      const res = await apiFetch<{ orders: BookingRecord[] }>("/api/orders/history", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setOrders(res.orders || []);
      setHasLoaded(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load order history.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (metaLoaded && meta.customer) {
      void loadHistory({});
    }
  }, [metaLoaded, meta.customer, loadHistory]);

  async function handleLookupSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!mobile.trim() || !email.trim()) {
      setError("Enter both your registered mobile number and email address.");
      return;
    }
    await loadHistory({ mobile: mobile.trim(), email: email.trim() });
  }

  async function handleCancelOrder() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const res = await apiFetch<{ message: string; booking: BookingRecord }>(
        `/api/bookings/${encodeURIComponent(cancelTarget.booking_id)}/cancel`,
        {
          method: "POST",
          body: JSON.stringify({
            mobile: mobile.trim() || cancelTarget.mobile,
            reason: cancelReason.trim() || "Cancelled by customer",
          }),
        }
      );
      setOrders((prev) =>
        prev.map((o) => (o.booking_id === cancelTarget.booking_id ? res.booking : o))
      );
      toast.success(res.message);
      setCancelTarget(null);
      setCancelReason("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not cancel booking.");
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="min-h-screen pb-20">
      <section className="bg-[#051230] text-[#f5f4f0] border-b border-[#f5f4f0]/10">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2.5">
              <h1 className="ts-title text-3xl sm:text-4xl text-[#f5f4f0]">
                Order history
              </h1>
              <p className="max-w-xl text-sm text-[#f5f4f0]/80">
                Access every past and active booking, live tracking link, and downloadable invoice.
              </p>
            </div>
            <Button asChild variant="aqua">
              <Link to="/book">
                <Plus className="size-4" />
                Book a pickup
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-7xl px-4 -mt-6 space-y-6 sm:px-6 lg:px-8 relative z-10">
        {!meta.customer && (
          <Card className="shadow-sm border-border">
            <CardHeader>
              <CardTitle className="text-lg">Verify Your Contact Details</CardTitle>
              <CardDescription>
                Enter the mobile number and email used during booking, or{" "}
                <Link
                  to="/account"
                  className="font-semibold text-[#006d7a] hover:underline dark:text-[#b5d1cc]"
                >
                  sign in
                </Link>{" "}
                to view automatically.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={handleLookupSubmit}
                className="grid grid-cols-1 gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end"
              >
                <div className="space-y-1.5">
                  <Label htmlFor="hist-mobile">Registered Mobile *</Label>
                  <Input
                    id="hist-mobile"
                    type="tel"
                    placeholder="10-digit mobile number"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="hist-email">Registered Email *</Label>
                  <Input
                    id="hist-email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <Button type="submit" variant="aqua" disabled={loading} className="h-10">
                  {loading ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <Search className="size-4" />
                  )}
                  Show orders
                </Button>
              </form>
              {error && (
                <p className="mt-3 text-xs text-destructive flex items-center gap-1.5">
                  <AlertCircle className="size-3.5 shrink-0" />
                  {error}
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {meta.customer && error && (
          <div className="flex items-center gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
            <AlertCircle className="size-4 shrink-0" />
            {error}
          </div>
        )}

        {(loading && !hasLoaded) ? (
          <Card className="p-6 space-y-3">
            <Skeleton className="h-10 w-full" />
            <Skeleton className="h-12 w-full" />
            <Skeleton className="h-12 w-full" />
          </Card>
        ) : hasLoaded ? (
          orders.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center gap-3 py-14 text-center">
                <Package className="size-9 text-muted-foreground" />
                <div>
                  <h2 className="font-display text-lg font-bold">No Matching Orders Found</h2>
                  <p className="text-sm text-muted-foreground">
                    We couldn&apos;t find any bookings matching those details.
                  </p>
                </div>
                <Button asChild variant="aqua" size="sm">
                  <Link to="/book">Book a pickup</Link>
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card className="overflow-hidden border-0 shadow-sm bg-transparent">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Booking ID</TableHead>
                    <TableHead>Pickup Schedule</TableHead>
                    <TableHead>Services</TableHead>
                    <TableHead>Order Status</TableHead>
                    <TableHead>Payment</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((order) => (
                    <TableRow key={order.booking_id}>
                      <TableCell className="font-mono font-semibold text-[#051230] dark:text-[#b5d1cc] whitespace-nowrap">
                        {order.booking_id}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="text-sm font-medium">{order.pickup_date}</div>
                        <div className="text-xs text-muted-foreground">{order.pickup_time}</div>
                      </TableCell>
                      <TableCell>
                        <div className="text-sm font-medium max-w-[220px] truncate">
                          {order.service_summary}
                        </div>
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {order.total_quantity} items
                        </div>
                      </TableCell>
                      <TableCell>
                        <OrderStatusBadge status={order.status} />
                      </TableCell>
                      <TableCell>
                        <div className="space-y-1">
                          <PaymentStatusBadge status={order.payment_status} />
                          <div className="text-[11px] text-muted-foreground">
                            {order.payment_method}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="text-right font-display font-bold tabular-nums whitespace-nowrap">
                        {formatCurrency(order.total_amount)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                          <Button asChild variant="aqua" size="sm">
                            <Link
                              to={`/track?booking_id=${encodeURIComponent(order.booking_id)}&mobile=${encodeURIComponent(order.mobile)}`}
                            >
                              Track
                            </Link>
                          </Button>
                          <Button asChild variant="outline" size="sm">
                            <a href={order.invoice_url} target="_blank" rel="noreferrer">
                              Invoice
                            </a>
                          </Button>
                          {order.can_cancel && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="border-destructive/40 text-destructive hover:bg-destructive/10"
                              onClick={() => setCancelTarget(order)}
                            >
                              Cancel
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )
        ) : null}
      </div>

      {/* Cancel Order Dialog */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(o) => !o && setCancelTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancel {cancelTarget?.booking_id}?</DialogTitle>
            <DialogDescription>
              Cancellations are free before clothes are collected. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="hist-cancel-reason">Reason (optional)</Label>
            <Textarea
              id="hist-cancel-reason"
              placeholder="Schedule changed..."
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>
              Keep booking
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleCancelOrder}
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
    </div>
  );
}
