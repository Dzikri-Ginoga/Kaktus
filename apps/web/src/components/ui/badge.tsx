import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-[11px] font-semibold tracking-wide uppercase transition-colors",
  {
    variants: {
      variant: {
        default:
          "bg-kaktus-surface-hover text-kaktus-text border border-kaktus-border",
        success: "bg-kaktus-green-dark text-kaktus-green",
        warning: "bg-kaktus-amber-dark text-kaktus-amber",
        danger: "bg-kaktus-danger-dark text-kaktus-danger",
        teal: "bg-kaktus-teal-dark text-kaktus-teal",
        muted:
          "bg-kaktus-surface text-kaktus-muted border border-kaktus-border",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

export interface BadgeProps
  extends
    React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
