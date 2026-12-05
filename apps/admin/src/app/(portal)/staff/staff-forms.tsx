"use client";

import { useActionState, useState } from "react";
import { Alert, Button, Field, Input, Select } from "@warren/ui";
import { addStaff, changeRole, newSetupLink, updateStaffProfile, type StaffState } from "./actions";
import type { StaffProfile } from "@/lib/staff-profile";
import { PhoneField } from "@/components/phone-field";

function Result({ state }: { state: StaffState }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState(false);
  const link = () => `${window.location.origin}/auth/confirm?token_hash=${encodeURIComponent(state.tokenHash!)}&type=recovery`;
  return <div className="mt-3 grid justify-items-start gap-2 text-sm" aria-live="polite">
    {state.error && <Alert tone="error">{state.error}</Alert>}
    {state.message && <Alert tone="success">{state.message}</Alert>}
    {state.tokenHash && <Button variant="secondary" size="sm" onClick={async () => {
      try { await navigator.clipboard.writeText(link()); setCopied(true); setCopyError(false); }
      catch { setCopyError(true); }
    }}>{copied ? "Setup link copied" : "Copy setup link"}</Button>}
    {copyError && <Alert tone="error">Clipboard access failed. Allow clipboard access for this site and try again.</Alert>}
  </div>;
}

function RoleSelect({ role = "staff", label = "Access role" }: { role?: string; label?: string }) {
  return <Field label={label}><Select name="role" defaultValue={role}>
    <option value="none" disabled>No access — choose a role</option>
    <option value="staff">Staff</option><option value="admin">Admin</option>
  </Select></Field>;
}

export function AddStaffForm() {
  const [state, action, pending] = useActionState(addStaff, {});
  return <form action={action}>
    <div className="grid gap-4 sm:grid-cols-2">
      <ProfileFields />
      <Field label="Email"><Input name="email" type="email" autoComplete="off" maxLength={254} required /></Field>
      <RoleSelect />
    </div>
    <Button type="submit" className="mt-5" disabled={pending}>{pending ? "Adding…" : "Add staff"}</Button>
    <Result key={state.tokenHash ?? state.error ?? state.message} state={state} />
  </form>;
}

function ProfileFields({ profile }: { profile?: StaffProfile }) {
  return <>
    <Field label="First name"><Input name="first_name" defaultValue={profile?.first_name} maxLength={100} autoComplete="off" required /></Field>
    <Field label="Last name"><Input name="last_name" defaultValue={profile?.last_name} maxLength={100} autoComplete="off" required /></Field>
    <PhoneField label="Phone (optional)" name="phone" value={profile?.phone} required={false} />
    <Field label="Job title (optional)"><Input name="job_title" defaultValue={profile?.job_title} maxLength={100} autoComplete="off" /></Field>
  </>;
}

export function StaffProfileForm({ id, email, profile }: { id: string; email: string; profile: StaffProfile }) {
  const [state, action, pending] = useActionState(updateStaffProfile, {});
  return <details className="mt-4">
    <summary className="w-fit cursor-pointer text-sm font-medium underline underline-offset-4">Edit staff details</summary>
    <form action={action} className="mt-4">
      <input type="hidden" name="id" value={id} />
      <div className="grid gap-4 sm:grid-cols-2"><ProfileFields profile={profile} /></div>
      <Field label="Sign-in email" className="mt-4"><Input type="email" value={email} readOnly /></Field>
      <p className="mt-2 text-sm text-muted">Sign-in email is read-only here.</p>
      <Button type="submit" className="mt-4" disabled={pending}>{pending ? "Saving…" : "Save details"}</Button>
      <Result state={state} />
    </form>
  </details>;
}

export function StaffControls({ id, role, email }: { id: string; role: string; email: string }) {
  const [state, action, pending] = useActionState(changeRole, {});
  const [setup, setupAction, setupPending] = useActionState(newSetupLink, {});
  return <div className="grid gap-4">
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <div className="flex flex-wrap items-end gap-3"><RoleSelect role={role} label={`Access for ${email}`} /><Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save role"}</Button></div>
      <Result state={state} />
    </form>
    <form action={setupAction}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="secondary" size="sm" disabled={setupPending}>{setupPending ? "Sending…" : "Send setup link"}</Button>
      <Result key={setup.tokenHash ?? setup.error} state={setup} />
    </form>
  </div>;
}
