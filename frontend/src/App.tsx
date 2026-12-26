import * as React from "react";
import { BrowserRouter, Link, Route, Routes, useLocation } from "react-router-dom";
import { ArrowLeft, Search } from "lucide-react";
import { Layout } from "@/components/Layout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { HomePage } from "./pages/HomePage";
import { AboutPage } from "./pages/AboutPage";
import { ServicesPage, PricingPage } from "./pages/ServicesPricingPage";
import { ContactPage, FaqsPage, OfflinePage } from "./pages/ContactFaqsPage";
import { BookPickupPage } from "./pages/BookPickupPage";
import { TrackOrderPage } from "./pages/TrackOrderPage";
import {
  AccountPage,
  ResetPasswordPage,
  CustomerDashboardPage,
  OrderHistoryPage,
} from "./pages/AccountPages";
import { OwnerRegisterPage } from "./pages/OwnerRegisterPage";
import { AdminLoginPage } from "./pages/AdminLoginPage";
import { AdminDashboardPage } from "./pages/AdminDashboardPage";

function ScrollToTop() {
  const { pathname, hash } = useLocation();
  React.useEffect(() => {
    if (!hash) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [pathname, hash]);
  return null;
}

function NotFoundPage() {
  return (
    <section className="mx-auto flex w-full max-w-2xl flex-1 items-center justify-center px-4 py-20 sm:py-28">
      <Card className="w-full text-center border-border shadow-atelier-lg">
        <CardHeader className="items-center pb-4">
          <div className="mb-2 inline-flex items-center rounded-full border border-[#06b6d4]/30 bg-[#d8f6ff] px-3.5 py-1 font-mono text-xs font-semibold uppercase tracking-widest text-[#003640] dark:bg-[#004e5c] dark:text-[#7de8fb]">
            Error 404
          </div>
          <CardTitle className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-navy dark:text-white">
            Page Not Found
          </CardTitle>
          <CardDescription className="max-w-md text-sm sm:text-base pt-1">
            We couldn&apos;t locate that page. Return to the DRY WASH atelier or track an existing
            pickup order below.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col sm:flex-row items-center justify-center gap-3 pb-8">
          <Button asChild variant="aqua">
            <Link to="/">
              <ArrowLeft className="size-4" />
              Back to Home
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/track">
              <Search className="size-4" />
              Track Order
            </Link>
          </Button>
          <Button asChild variant="ghost">
            <Link to="/services">Browse Services</Link>
          </Button>
        </CardContent>
      </Card>
    </section>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        {/* Standalone Console & Auth Setup Routes */}
        <Route path="/owner/register" element={<OwnerRegisterPage />} />
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route path="/admin" element={<AdminDashboardPage />} />

        {/* Customer-Facing Atelier Shell */}
        <Route element={<Layout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/services" element={<ServicesPage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/book" element={<BookPickupPage />} />
          <Route path="/track" element={<TrackOrderPage />} />
          <Route path="/account" element={<AccountPage />} />
          <Route path="/login" element={<AccountPage />} />
          <Route path="/register" element={<AccountPage />} />
          <Route path="/dashboard" element={<CustomerDashboardPage />} />
          <Route path="/orders" element={<OrderHistoryPage />} />
          <Route path="/contact" element={<ContactPage />} />
          <Route path="/faqs" element={<FaqsPage />} />
          <Route path="/offline" element={<OfflinePage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

export default App;
