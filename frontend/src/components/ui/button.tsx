import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold transition-colors duration-150 ease-out disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
  {
    variants: {
      variant: {
        default:
          "bg-[#051230] text-[#f5f4f0] hover:bg-[#11244d] dark:bg-[#b5d1cc] dark:text-[#051230] dark:hover:bg-[#d2e5e2]",
        aqua:
          "bg-[#006d7a] text-white hover:bg-[#005560] dark:bg-[#0093a5] dark:text-[#051230] dark:hover:bg-[#22adc0]",
        destructive:
          "bg-[#762c19] text-[#fbfaf7] hover:bg-[#5d2213] dark:bg-[#d96629] dark:text-[#050c1d] dark:hover:bg-[#e37d47]",
        outline:
          "border border-border bg-card text-foreground hover:border-[#051230] hover:bg-secondary dark:hover:border-[#97acc8]",
        outlineLight:
          "border border-[#f5f4f0]/35 bg-transparent text-[#f5f4f0] hover:bg-[#f5f4f0]/12 hover:border-[#b5d1cc]",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[#d6e4e1] dark:hover:bg-[#1e3156]",
        ghost: "hover:bg-muted text-foreground",
        whatsapp:
          "bg-[#112f2c] text-[#f5f4f0] hover:bg-[#1b4642] dark:bg-[#b4cdc2] dark:text-[#051230] dark:hover:bg-[#cadfd6]",
        link: "text-[#006d7a] dark:text-[#97acc8] underline-offset-4 hover:underline",
      },
      size: {
        default: "h-10 px-5 py-2",
        sm: "h-9 rounded-md px-3.5 text-xs",
        lg: "h-12 rounded-md px-6 text-base",
        icon: "size-10 rounded-md",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        data-slot="button"
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
