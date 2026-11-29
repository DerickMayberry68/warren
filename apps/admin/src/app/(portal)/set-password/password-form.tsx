"use client";

import { useActionState } from "react";
import { Alert, Button, Field, Input } from "@warren/ui";
import { setPassword } from "./actions";

export function PasswordForm() {
  const [state, action, pending] = useActionState(setPassword, { error: "" });
  return <form action={action} className="mt-8 grid gap-5">
    <Field label="New password">
      <Input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
    </Field>
    <p className="text-sm text-muted">Use at least 12 characters.</p>
    <Field label="Confirm password">
      <Input name="confirmPassword" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
    </Field>
    <div aria-live="polite">{state.error && <Alert tone="error">{state.error}</Alert>}</div>
    <Button type="submit" size="lg" disabled={pending}>{pending ? "Saving…" : "Save password"}</Button>
  </form>;
}
