import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center justify-center rounded-md border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap transition-colors",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-[#051230] text-[#f5f4f0] dark:bg-[#1a2e52] dark:text-[#edf2f4]",
        aqua:
          "border-[#97acc8]/60 bg-[#e4ecea] text-[#051230] dark:bg-[#142747] dark:text-[#b5d1cc] dark:border-[#97acc8]/35",
        teal:
          "border-[#112f2c]/20 bg-[#b4cdc2]/55 text-[#112f2c] dark:bg-[#112f2c]/70 dark:text-[#b4cdc2] dark:border-[#b4cdc2]/25",
        success:
          "border-[#112f2c]/25 bg-[#b4cdc2]/65 text-[#112f2c] dark:bg-[#112f2c]/80 dark:text-[#cfe2da] dark:border-[#b4cdc2]/30",
        warning:
          "border-[#b89758]/40 bg-[#ebd3a2]/55 text-[#051230] dark:bg-[#3a2f1a] dark:text-[#ebd3a2] dark:border-[#ebd3a2]/30",
        destructive:
          "border-[#762c19]/25 bg-[#f4dfd6] text-[#762c19] dark:bg-[#3d1c13] dark:text-[#f0a580] dark:border-[#d96629]/35",
        outline: "border-border text-muted-foreground",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
