import type { ComponentPropsWithoutRef } from "react";
import { cn } from "../utils/cn";

export type ButtonVariant = "primary" | "secondary" | "link";
export type ButtonSize = "sm" | "md" | "lg";

const focus = "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-accent";

const variants = {
  primary: "bg-ink text-cream hover:bg-ink-hover",
  secondary: "border border-line/25 bg-white text-ink hover:bg-sand",
};

const sizes = {
  // min-h rather than h so a long label can wrap without spilling out.
  sm: "min-h-9 px-3 py-1.5 text-sm",
  md: "min-h-11 px-4 py-2 text-sm",
  lg: "min-h-12 px-5 py-2",
};

/**
 * The classes for a button. Use this directly to style a link (`<Link>` or `<a>`)
 * as a button; use `<Button>` for real buttons.
 */
export function buttonStyles({ variant = "primary", size = "md" }: { variant?: ButtonVariant; size?: ButtonSize } = {}) {
  if (variant === "link") return cn(focus, "text-sm font-medium underline underline-offset-4 disabled:opacity-60");
  return cn(
    focus,
    "inline-flex items-center justify-center gap-2 rounded-md font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50",
    variants[variant],
    sizes[size],
  );
}

type ButtonProps = ComponentPropsWithoutRef<"button"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
};

/** Defaults to `type="button"`; pass `type="submit"` for a form's submit button. */
export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonStyles({ variant, size }), className)} {...props} />;
}
