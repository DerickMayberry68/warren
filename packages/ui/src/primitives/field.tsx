import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "../utils/cn";

const control =
  "w-full min-w-0 rounded-md border border-line/25 px-3 text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60";

/** A labelled form control: `<Field label="Email"><Input name="email" /></Field>`. */
export function Field({ label, className, children }: { label: ReactNode; className?: string; children: ReactNode }) {
  return <label className={cn("grid min-w-0 gap-2 text-sm font-medium", className)}>{label}{children}</label>;
}

/** Text-like inputs (text, email, date, time, number…). Use a plain `<input>` for checkboxes and hidden fields. */
/** `compact` matches the height of a `size="sm"` Button, for toolbars and inline filters. */
type ControlSize = { compact?: boolean };

export function Input({ className, readOnly, compact, ...props }: ComponentPropsWithoutRef<"input"> & ControlSize) {
  return <input readOnly={readOnly} className={cn(control, compact ? "h-9" : "h-11", readOnly ? "bg-line/5" : "bg-white", className)} {...props} />;
}

export function Select({ className, compact, ...props }: ComponentPropsWithoutRef<"select"> & ControlSize) {
  return <select className={cn(control, compact ? "h-9" : "h-11", "bg-white", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentPropsWithoutRef<"textarea">) {
  return <textarea className={cn(control, "bg-white py-2.5", className)} {...props} />;
}
