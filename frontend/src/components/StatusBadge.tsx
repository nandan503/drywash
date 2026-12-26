import * as React from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  Clock,
  PackageCheck,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Truck,
  XCircle,
} from "lucide-react";
import { Badge, type BadgeProps } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type BadgeVariant = NonNullable<BadgeProps["variant"]>;

interface StatusMeta {
  variant: BadgeVariant;
  icon: React.ComponentType<{ className?: string }>;
}

const ORDER_STATUS_META: Record<string, StatusMeta> = {
  "booking received": { variant: "aqua", icon: Clock },
  "pickup scheduled": { variant: "warning", icon: CalendarClock },
  "clothes received": { variant: "aqua", icon: PackageCheck },
  "cleaning in progress": { variant: "aqua", icon: Sparkles },
  "quality check": { variant: "teal", icon: ShieldCheck },
  "ready for delivery": { variant: "teal", icon: Truck },
  delivered: { variant: "success", icon: CheckCircle2 },
  cancelled: { variant: "destructive", icon: XCircle },
  pending: { variant: "warning", icon: Clock },
};

const PAYMENT_STATUS_META: Record<string, StatusMeta> = {
  paid: { variant: "success", icon: CheckCircle2 },
  unpaid: { variant: "warning", icon: Clock },
  pending: { variant: "warning", icon: Clock },
  refunded: { variant: "outline", icon: RotateCcw },
  failed: { variant: "destructive", icon: AlertCircle },
};

export function getOrderStatusVariant(status: string): BadgeVariant {
  return ORDER_STATUS_META[status.trim().toLowerCase()]?.variant ?? "outline";
}

export function getPaymentStatusVariant(status: string): BadgeVariant {
  return PAYMENT_STATUS_META[status.trim().toLowerCase()]?.variant ?? "outline";
}

export interface StatusBadgeProps extends Omit<BadgeProps, "variant"> {
  status: string;
  type?: "order" | "payment";
  showIcon?: boolean;
  variantOverride?: BadgeVariant;
}

export function StatusBadge({
  status,
  type,
  showIcon = true,
  variantOverride,
  className,
  ...props
}: StatusBadgeProps) {
  const key = (status || "").trim().toLowerCase();
  const resolved =
    type === "payment"
      ? PAYMENT_STATUS_META[key]
      : type === "order"
        ? ORDER_STATUS_META[key]
        : ORDER_STATUS_META[key] ?? PAYMENT_STATUS_META[key];

  const variant: BadgeVariant = variantOverride ?? resolved?.variant ?? "outline";
  const Icon = resolved?.icon;

  return (
    <Badge variant={variant} className={cn("gap-1.5 font-medium tracking-normal", className)} {...props}>
      {showIcon && Icon ? <Icon className="size-3 shrink-0" /> : null}
      <span>{status || "Unknown"}</span>
    </Badge>
  );
}

export function OrderStatusBadge(props: Omit<StatusBadgeProps, "type">) {
  return <StatusBadge type="order" {...props} />;
}

export function PaymentStatusBadge(props: Omit<StatusBadgeProps, "type">) {
  return <StatusBadge type="payment" {...props} />;
}

export default StatusBadge;
