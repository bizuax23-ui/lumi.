import * as React from "react";
import { Slot } from "radix-ui";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const base =
  "relative inline-flex items-center justify-center gap-2 whitespace-nowrap font-semibold select-none " +
  "transition-[transform,background-color,box-shadow,color,border-color] duration-200 ease-out " +
  "active:scale-[0.97] disabled:pointer-events-none disabled:opacity-50 " +
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-500";

const variants = {
  primary:
    "bg-brand-600 text-white shadow-[0_6px_20px_-6px_rgb(102_56_245/0.6)] hover:bg-brand-700 hover:shadow-[0_10px_28px_-8px_rgb(102_56_245/0.7)]",
  gradient:
    "bg-brand-gradient text-white shadow-pop hover:brightness-110",
  secondary:
    "bg-surface text-fg border border-line shadow-[0_1px_2px_rgb(23_21_42/0.05)] hover:border-line-strong hover:bg-surface-2",
  soft: "bg-brand-50 text-brand-700 hover:bg-brand-100 dark:bg-brand-500/15 dark:text-brand-200 dark:hover:bg-brand-500/25",
  ghost: "text-fg-muted hover:bg-surface-2 hover:text-fg",
  sun: "bg-sun-400 text-ink-900 hover:bg-sun-300 shadow-[0_6px_20px_-8px_rgb(217_158_0/0.7)]",
  danger: "bg-coral-500 text-white hover:bg-coral-600",
  outline: "border-2 border-brand-500 text-brand-700 hover:bg-brand-50 dark:text-brand-200 dark:hover:bg-brand-500/10",
} as const;

const sizes = {
  xs: "h-7 px-2.5 text-xs rounded-lg",
  sm: "h-9 px-3.5 text-sm rounded-xl",
  md: "h-11 px-5 text-[0.95rem] rounded-2xl",
  lg: "h-13 px-7 text-base rounded-2xl",
  icon: "size-10 rounded-xl",
  "icon-sm": "size-8 rounded-lg",
  "icon-lg": "size-12 rounded-2xl",
} as const;

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  asChild?: boolean;
  loading?: boolean;
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = "primary", size = "md", asChild, loading, children, disabled, ...props },
  ref,
) {
  const Comp = asChild ? Slot.Root : "button";
  return (
    <Comp
      ref={ref}
      className={cn(base, variants[variant], sizes[size], className)}
      disabled={asChild ? undefined : disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {children}
        </>
      )}
    </Comp>
  );
});

type BtnOpts = { variant?: keyof typeof variants; size?: keyof typeof sizes; className?: string };

/** Button styles for links: buttonClasses("soft", "sm") or buttonClasses({ variant: "soft", size: "sm" }). */
export function buttonClasses(
  variant: keyof typeof variants | BtnOpts = "primary",
  size: keyof typeof sizes = "md",
  className?: string,
) {
  if (typeof variant === "object") return cn(base, variants[variant.variant ?? "primary"], sizes[variant.size ?? "md"], variant.className);
  return cn(base, variants[variant], sizes[size], className);
}
