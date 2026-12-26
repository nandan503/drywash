import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Eye,
  EyeOff,
  KeyRound,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/AppContext";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiFetch } from "@/lib/api";
import { BRAND } from "@/lib/constants";

export function AdminLoginPage() {
  const { meta, refreshMeta, theme } = useApp();
  const navigate = useNavigate();

  const [ownerInitialized, setOwnerInitialized] = useState<boolean>(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);
  const [forgotResult, setForgotResult] = useState<{
    message: string;
    configured?: boolean;
  } | null>(null);

  useEffect(() => {
    if (meta.admin) {
      navigate("/admin", { replace: true });
    }
  }, [meta.admin, navigate]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ initialized: boolean }>("/api/owner/status");
        if (active) setOwnerInitialized(Boolean(res.initialized));
      } catch {
        if (active) setOwnerInitialized(Boolean(meta.owner_initialized));
      }
    })();
    return () => {
      active = false;
    };
  }, [meta.owner_initialized]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg("");
    if (!username.trim() || !password) {
      setErrorMsg("Enter your email, mobile number, or UID and password.");
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ username: username.trim(), password }),
      });
      await refreshMeta();
      toast.success("Signed in to admin console.");
      navigate("/admin", { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg("Sign in failed. Please check your details.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleForgot(e: React.FormEvent) {
    e.preventDefault();
    if (!forgotEmail.trim()) return;
    setForgotBusy(true);
    setForgotResult(null);
    try {
      const res = await apiFetch<{
        message: string;
        email_provider_configured?: boolean;
      }>("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: forgotEmail.trim() }),
      });
      setForgotResult({
        message: res.message,
        configured: res.email_provider_configured,
      });
      toast.success("Password reset request sent.");
    } catch (err) {
      setForgotResult({
        message: err instanceof ApiError ? err.message : "Could not process reset request.",
        configured: false,
      });
    } finally {
      setForgotBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="w-full max-w-6xl mx-auto px-6 py-5 flex items-center justify-between border-b border-border/60">
        <Link to="/" className="inline-flex items-center gap-3">
          <img
            src={theme === "dark" ? "/images/logo-dark.svg" : "/images/logo.svg"}
            alt="DRY WASH"
            className="size-9 rounded-sm shrink-0"
          />
          <div className="leading-tight">
            <div className="font-display font-semibold tracking-tight text-base text-foreground">
              {meta.brand_name || BRAND.name}
            </div>
            <div className="text-xs text-muted-foreground">Admin portal</div>
          </div>
        </Link>
        <Button variant="outline" size="sm" asChild>
          <Link to="/">
            <ArrowLeft className="size-3.5" />
            Back to shop
          </Link>
        </Button>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10">
        <div className="w-full max-w-4xl grid lg:grid-cols-12 rounded-xl overflow-hidden border border-border bg-card">
          {/* Left Deep Indigo panel */}
          <div className="lg:col-span-5 bg-[#051230] text-[#f5f4f0] p-8 flex flex-col justify-between gap-8 border-b lg:border-b-0 lg:border-r border-[#1a2b4f]">
            <div className="space-y-4">
              <img
                src="/images/logo-dark.svg"
                alt="DRY WASH"
                className="size-11 rounded-sm"
              />
              <h1 className="ts-title text-3xl text-[#f5f4f0]">
                Sector 107 staff sign in
              </h1>
              <p className="text-sm text-[#c8d4de] leading-relaxed">
                Manage pickups, order stages, payments, invoices, prices, coupons, and staff access
                from one place.
              </p>
            </div>
            <div className="space-y-2 text-xs text-[#b5c4d1] border-t border-[#f5f4f0]/15 pt-4">
              <div className="flex items-center gap-2 text-[#f5f4f0] font-medium">
                <ShieldCheck className="size-4 text-[#b5d1cc]" />
                Argon2id · CSRF · Role access
              </div>
              <div>{meta.business_address || BRAND.address}</div>
            </div>
          </div>

          {/* Right login form */}
          <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 bg-card text-card-foreground space-y-5">
            {!ownerInitialized && (
              <Card className="border-[#b89758]/45 bg-[#ebd3a2]/35 dark:bg-[#3a2f1a]/60 dark:border-[#ebd3a2]/30 shadow-none">
                <CardContent className="p-4 flex items-start gap-3">
                  <AlertTriangle className="size-5 text-[#762c19] dark:text-[#ebd3a2] mt-0.5 shrink-0" />
                  <div className="space-y-2 text-sm flex-1">
                    <div className="font-semibold text-foreground">
                      Owner setup required
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      No <span className="font-mono font-medium">SUPER_ADMIN</span> owner account
                      exists yet. Complete the one-time setup before signing in.
                    </p>
                    <Button variant="aqua" size="sm" asChild>
                      <Link to="/owner/register">
                        Set up owner account
                        <ArrowRight className="size-3.5" />
                      </Link>
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}

            <CardHeader className="p-0 space-y-1">
              <CardTitle className="ts-title text-2xl">Admin sign in</CardTitle>
              <CardDescription>
                Use your email, mobile number, or unique UID to continue.
              </CardDescription>
            </CardHeader>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-md border border-[#762c19]/30 bg-[#f4dfd6] dark:bg-[#3d1c13] dark:border-[#d96629]/40 px-4 py-3 text-sm text-[#762c19] dark:text-[#f0a580]"
              >
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="admin-username">Email, mobile, or UID</Label>
                <Input
                  id="admin-username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="nandanhimanshu89@gmail.com or 8447482005"
                  autoComplete="username"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="admin-password">Password</Label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(username.includes("@") ? username : "");
                      setForgotResult(null);
                      setForgotOpen(true);
                    }}
                    className="text-xs font-semibold text-[#006d7a] dark:text-[#97acc8] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Input
                    id="admin-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                variant="aqua"
                size="lg"
                className="w-full"
                disabled={submitting}
              >
                {submitting ? "Signing in..." : "Sign in"}
              </Button>
            </form>

            <p className="text-xs text-muted-foreground text-center pt-1">
              Checking a laundry order?{" "}
              <Link
                to="/track"
                className="font-semibold text-[#006d7a] dark:text-[#97acc8] hover:underline"
              >
                Track an order
              </Link>
            </p>
          </div>
        </div>
      </main>

      <Dialog open={forgotOpen} onOpenChange={setForgotOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound className="size-5 text-[#006d7a] dark:text-[#b5d1cc]" />
              Reset password
            </DialogTitle>
            <DialogDescription>
              Enter your registered email address to request a 15-minute reset link.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleForgot} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="forgot-email">Registered email</Label>
              <Input
                id="forgot-email"
                type="email"
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="you@example.com"
                required
              />
            </div>

            {forgotResult && (
              <div
                className={`rounded-md border px-3.5 py-2.5 text-xs leading-relaxed ${
                  forgotResult.configured === false
                    ? "border-[#b89758]/40 bg-[#ebd3a2]/40 text-[#051230] dark:bg-[#3a2f1a] dark:text-[#ebd3a2]"
                    : "border-[#112f2c]/25 bg-[#b4cdc2]/55 text-[#112f2c] dark:bg-[#112f2c]/70 dark:text-[#cfe2da]"
                }`}
              >
                {forgotResult.message}
              </div>
            )}

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setForgotOpen(false)}>
                Close
              </Button>
              <Button type="submit" variant="aqua" disabled={forgotBusy}>
                {forgotBusy ? "Sending..." : "Send reset link"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
