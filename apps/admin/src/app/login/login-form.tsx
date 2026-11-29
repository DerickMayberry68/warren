"use client";

import { useActionState } from "react";
import { Alert, Button, Field, Input } from "@warren/ui";
import { signIn } from "./actions";

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, { error: "" });
  return (
    <form action={action} className="mt-8 grid gap-5">
      <Field label="Email">
        <Input name="email" type="email" autoComplete="username" required maxLength={254} />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" required maxLength={1024} />
      </Field>
      <div aria-live="polite" aria-atomic="true">
        {state.error && <Alert tone="error">{state.error}</Alert>}
      </div>
      <Button type="submit" size="lg" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      <p className="text-sm leading-6 text-muted">Accounts are created by your administrator. If you need access or help with your password, contact them.</p>
    </form>
  );
}
