import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[12px] text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50",
  {
    variants: {
      variant: {
        primary:
          "bg-kaktus-green-solid text-kaktus-green-ink hover:bg-[#1a8748]",
        secondary:
          "bg-kaktus-surface-hover text-[#f2f2ef] border border-kaktus-border hover:bg-[#2d2d2d]",
        danger: "bg-kaktus-danger-dark text-kaktus-danger hover:bg-[#4a2828]",
        outline:
          "border border-kaktus-border bg-transparent text-kaktus-text hover:bg-kaktus-surface",
        ghost:
          "bg-transparent text-kaktus-muted hover:text-kaktus-text hover:bg-kaktus-surface",
        link: "text-kaktus-green underline-offset-4 hover:underline",
      },
      size: {
        default: "h-12 px-5 py-3",
        sm: "h-9 px-3.5 rounded-[10px] text-xs",
        lg: "h-12 px-6 text-base",
        icon: "h-10 w-10",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends
    React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => {
    return (
      <button
        ref={ref}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
