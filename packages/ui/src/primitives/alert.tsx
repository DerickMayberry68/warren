import type { ComponentPropsWithoutRef } from "react";
import { cn } from "../utils/cn";

export type AlertTone = "error" | "success" | "notice";

const tones = {
  error: "border border-accent/25 bg-accent/5 text-danger",
  success: "bg-green-800/10",
  notice: "bg-accent/10",
};

/** A boxed message. Errors get `role="alert"` so screen readers announce them. */
export function Alert({ tone = "notice", className, ...props }: ComponentPropsWithoutRef<"p"> & { tone?: AlertTone }) {
  return <p role={tone === "error" ? "alert" : undefined} className={cn("rounded-md p-3 text-sm", tones[tone], className)} {...props} />;
}
