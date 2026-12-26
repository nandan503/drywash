import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  Eye,
  EyeOff,
  Lock,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { useApp } from "@/components/AppContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/controls";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError, apiFetch } from "@/lib/api";
import { BRAND } from "@/lib/constants";

function checkPasswordRules(pw: string) {
  return {
    length: pw.length >= 8,
    hasLetter: /[A-Za-z]/.test(pw),
    hasDigit: /\d/.test(pw),
  };
}

export function OwnerRegisterPage() {
  const { meta, refreshMeta, theme } = useApp();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(true);
  const [ownerInitialized, setOwnerInitialized] = useState<boolean>(
    Boolean(meta.owner_initialized)
  );

  const [name, setName] = useState(meta.owner_name || BRAND.owner);
  const [email, setEmail] = useState(meta.business_email || BRAND.email);
  const [mobile, setMobile] = useState(meta.business_phone || BRAND.phone);
  const [businessName, setBusinessName] = useState(meta.brand_name || BRAND.name);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiFetch<{ initialized: boolean }>("/api/owner/status");
        if (active) setOwnerInitialized(Boolean(res.initialized));
      } catch {
        if (active) setOwnerInitialized(Boolean(meta.owner_initialized));
      } finally {
        if (active) setChecking(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [meta.owner_initialized]);

  useEffect(() => {
    if (meta.owner_initialized) {
      setOwnerInitialized(true);
    }
  }, [meta.owner_initialized]);

  const rules = checkPasswordRules(password);
  const passwordsMatch = password.length > 0 && password === confirmPassword;
  const score =
    (rules.length ? 1 : 0) + (rules.hasLetter ? 1 : 0) + (rules.hasDigit ? 1 : 0);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");
    setFieldErrors({});

    if (password.length < 8 || !rules.hasLetter || !rules.hasDigit) {
      setFieldErrors({
        password: "Password must be at least 8 characters and include letters and numbers.",
      });
      return;
    }
    if (password !== confirmPassword) {
      setFieldErrors({ confirm_password: "Passwords do not match." });
      return;
    }

    setSubmitting(true);
    try {
      await apiFetch("/api/owner/register", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          mobile: mobile.trim(),
          business_name: businessName.trim(),
          password,
          confirm_password: confirmPassword,
        }),
      });
      await refreshMeta();
      toast.success("Owner account created. Opening admin console.");
      navigate("/admin", { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 403) {
          setOwnerInitialized(true);
          await refreshMeta();
          toast.error("Owner setup is already locked.");
          return;
        }
        setFormError(err.message);
        const fields = err.data.fields as Record<string, string> | undefined;
        if (fields && typeof fields === "object") {
          setFieldErrors(fields);
        }
      } else {
        setFormError("Unable to create owner account. Please try again.");
      }
    } finally {
      setSubmitting(false);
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
            <div className="text-xs text-muted-foreground">Owner setup</div>
          </div>
        </Link>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to="/">
              <ArrowLeft className="size-3.5" />
              Back to shop
            </Link>
          </Button>
          <Button variant="default" size="sm" asChild>
            <Link to="/admin/login">Admin login</Link>
          </Button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 py-10">
        {checking ? (
          <Card className="w-full max-w-lg shadow-none">
            <CardHeader className="space-y-3">
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-72" />
            </CardHeader>
            <CardContent className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        ) : ownerInitialized ? (
          <Card className="w-full max-w-lg shadow-none">
            <CardHeader className="items-center text-center pb-4 pt-8">
              <div className="size-12 rounded-lg bg-[#ebd3a2]/50 border border-[#b89758]/40 dark:bg-[#3a2f1a] flex items-center justify-center mb-3">
                <Lock className="size-6 text-[#051230] dark:text-[#ebd3a2]" />
              </div>
              <Badge variant="warning" className="mb-1">
                Setup locked
              </Badge>
              <CardTitle className="ts-title text-2xl">Owner registration is locked</CardTitle>
              <CardDescription className="max-w-sm leading-relaxed">
                A <span className="font-mono font-medium text-foreground">SUPER_ADMIN</span> owner
                account has already been set up for DRY WASH. Public owner registration is closed.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 pb-8">
              <div className="rounded-lg bg-muted border border-border p-4 text-xs text-muted-foreground space-y-1">
                <div className="font-semibold text-foreground">Authorized staff only</div>
                <p>
                  Sign in with your email, mobile number, or UID on the admin login page. You can
                  add <span className="font-mono">ADMIN</span> or{" "}
                  <span className="font-mono">STAFF</span> accounts inside the console.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <Button variant="aqua" className="flex-1" asChild>
                  <Link to="/admin/login">Go to admin login</Link>
                </Button>
                <Button variant="outline" className="flex-1" asChild>
                  <Link to="/">Back to shop</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <div className="w-full max-w-5xl grid lg:grid-cols-12 rounded-xl overflow-hidden border border-border bg-card">
            {/* Left Deep Indigo panel */}
            <div className="lg:col-span-5 bg-[#051230] text-[#f5f4f0] p-8 lg:p-10 flex flex-col justify-between gap-8 border-b lg:border-b-0 lg:border-r border-[#1a2b4f]">
              <div className="space-y-5">
                <img
                  src="/images/logo-dark.svg"
                  alt="DRY WASH"
                  className="size-11 rounded-sm"
                />
                <div className="space-y-3">
                  <h1 className="ts-title text-3xl sm:text-4xl text-[#f5f4f0]">
                    Set up your owner account
                  </h1>
                  <p className="text-sm text-[#c8d4de] leading-relaxed">
                    This page creates the single{" "}
                    <span className="font-mono text-[#b5d1cc]">SUPER_ADMIN</span> login for DRY
                    WASH. After you submit it, public setup closes permanently.
                  </p>
                </div>

                <div className="space-y-3 pt-2 border-t border-[#f5f4f0]/15">
                  {[
                    "Argon2id password hashing",
                    "Database lock allows only one owner account",
                    "Role checks and CSRF protection on every update",
                    "No default passwords or sample orders stored",
                  ].map((item) => (
                    <div key={item} className="flex items-start gap-2.5 text-sm text-[#dce5ec]">
                      <ShieldCheck className="size-4 text-[#b5d1cc] mt-0.5 shrink-0" />
                      <span>{item}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#f5f4f0]/15 text-xs text-[#b5c4d1] space-y-1">
                <div className="font-semibold text-[#f5f4f0]">Shop address</div>
                <div>{meta.business_address || BRAND.address}</div>
                <div className="font-mono tabular-nums text-[#b5d1cc]">
                  {meta.business_phone || BRAND.phone} · {meta.business_email || BRAND.email}
                </div>
              </div>
            </div>

            {/* Right setup form */}
            <div className="lg:col-span-7 p-6 sm:p-8 lg:p-10 bg-card text-card-foreground">
              <div className="flex items-start justify-between gap-3 mb-6">
                <div className="space-y-1">
                  <h2 className="ts-title text-2xl">Owner registration</h2>
                  <p className="text-sm text-muted-foreground">
                    Choose a private password to finish claiming your DRY WASH account.
                  </p>
                </div>
                <Badge variant="default" className="font-mono shrink-0">
                  SUPER_ADMIN
                </Badge>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="mb-5 rounded-md border border-[#762c19]/30 bg-[#f4dfd6] dark:bg-[#3d1c13] dark:border-[#d96629]/40 px-4 py-3 text-sm text-[#762c19] dark:text-[#f0a580]"
                >
                  {formError}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="owner-name">Owner name</Label>
                    <Input
                      id="owner-name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      autoComplete="name"
                    />
                    {fieldErrors.name && (
                      <p className="text-xs text-destructive">{fieldErrors.name}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="owner-business">Business name</Label>
                    <Input
                      id="owner-business"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="owner-email">Email</Label>
                    <Input
                      id="owner-email"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      required
                      autoComplete="email"
                    />
                    {fieldErrors.email && (
                      <p className="text-xs text-destructive">{fieldErrors.email}</p>
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="owner-mobile">Mobile number</Label>
                    <Input
                      id="owner-mobile"
                      type="tel"
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      required
                      autoComplete="tel"
                    />
                    {fieldErrors.mobile && (
                      <p className="text-xs text-destructive">{fieldErrors.mobile}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="owner-role">Role</Label>
                  <Input
                    id="owner-role"
                    value="SUPER_ADMIN"
                    readOnly
                    className="font-mono bg-muted text-muted-foreground cursor-not-allowed"
                  />
                </div>

                <div className="grid sm:grid-cols-2 gap-4 pt-1">
                  <div className="space-y-1.5">
                    <Label htmlFor="owner-password">Password</Label>
                    <div className="relative">
                      <Input
                        id="owner-password"
                        type={showPassword ? "text" : "password"}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        required
                        autoComplete="new-password"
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
                    {fieldErrors.password && (
                      <p className="text-xs text-destructive">{fieldErrors.password}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="owner-confirm">Confirm password</Label>
                    <div className="relative">
                      <Input
                        id="owner-confirm"
                        type={showConfirm ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        required
                        autoComplete="new-password"
                        className="pr-10"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirm((v) => !v)}
                        aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {showConfirm ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                      </button>
                    </div>
                    {fieldErrors.confirm_password && (
                      <p className="text-xs text-destructive">{fieldErrors.confirm_password}</p>
                    )}
                  </div>
                </div>

                {/* Strength indicator */}
                <div className="rounded-lg bg-muted border border-border p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-foreground">Password strength</span>
                    <span className="font-mono text-muted-foreground">
                      {score === 0 ? "Empty" : score === 1 ? "Weak" : score === 2 ? "Fair" : "Strong"}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 h-1.5">
                    {[1, 2, 3].map((step) => (
                      <div
                        key={step}
                        className={`rounded-sm transition-colors ${
                          score >= step
                            ? score === 3
                              ? "bg-[#112f2c] dark:bg-[#b4cdc2]"
                              : score === 2
                              ? "bg-[#006d7a] dark:bg-[#0093a5]"
                              : "bg-[#d96629]"
                            : "bg-border"
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                    {[
                      { ok: rules.length, label: "8+ characters" },
                      { ok: rules.hasLetter, label: "Letters" },
                      { ok: rules.hasDigit, label: "Numbers" },
                      { ok: passwordsMatch, label: "Passwords match" },
                    ].map((rule) => (
                      <span
                        key={rule.label}
                        className={`inline-flex items-center gap-1 ${
                          rule.ok
                            ? "text-[#112f2c] dark:text-[#b4cdc2] font-medium"
                            : "text-muted-foreground"
                        }`}
                      >
                        {rule.ok ? (
                          <CheckCircle2 className="size-3" />
                        ) : (
                          <Circle className="size-3" />
                        )}
                        {rule.label}
                      </span>
                    ))}
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="aqua"
                  size="lg"
                  className="w-full"
                  disabled={submitting}
                >
                  {submitting ? "Creating account..." : "Create owner account"}
                </Button>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
