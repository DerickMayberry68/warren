"use server";

import { createAdminClient } from "@warren/supabase/admin";
import { requireAdmin } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { readStaffProfile } from "@/lib/staff-profile";
import { headers } from "next/headers";
import { emailConfigured, escapeHtml, sendEmail } from "@/lib/email";

export type StaffState = { error?: string; message?: string; tokenHash?: string };
const validRole = (role: string) => role === "admin" || role === "staff";

/** Where setup links point: WARREN_ADMIN_URL if set, otherwise the site this request came in on. */
async function adminOrigin() {
  const configured = process.env.WARREN_ADMIN_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3001";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
  return `${proto}://${host}`;
}

/**
 * Creates a one-time setup link and emails it. If email isn't configured or the send fails, returns
 * the link's token so the page can offer "Copy setup link" instead.
 */
async function deliverSetupLink(admin: ReturnType<typeof createAdminClient>, email: string, firstName: string) {
  const link = await admin.auth.admin.generateLink({ type: "recovery", email });
  if (link.error) return { error: true as const };
  const tokenHash = link.data.properties.hashed_token;
  if (!emailConfigured()) return { sent: false as const, tokenHash, reason: "Email isn't set up yet, so copy this private setup link and send it to them yourself." };
  const url = `${await adminOrigin()}/auth/confirm?token_hash=${encodeURIComponent(tokenHash)}&type=recovery`;
  const greeting = firstName ? `Hi ${firstName},` : "Hi,";
  try {
    await sendEmail({
      to: email,
      subject: "Set up your Warren Welding account",
      text: `${greeting}\n\nYou've been added to the Warren Welding staff portal. Open this link to choose your password and sign in:\n\n${url}\n\nThe link works once and expires soon. If it has expired, ask the office to send a new one.\n\nWarren Welding`,
      html: `<p>${escapeHtml(greeting)}</p><p>You've been added to the Warren Welding staff portal. Choose your password to sign in:</p>`
        + `<p><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 20px;background:#17130f;color:#f7f0e2;border-radius:6px;text-decoration:none;font-weight:600">Set up my account</a></p>`
        + `<p style="color:#6a5b50;font-size:14px">The link works once and expires soon. If it has expired, ask the office to send a new one.</p><p>Warren Welding</p>`,
    });
    return { sent: true as const };
  } catch {
    return { sent: false as const, tokenHash, reason: "The setup email couldn't be sent, so copy this private setup link and send it to them yourself." };
  }
}

export async function addStaff(_state: StaffState, form: FormData): Promise<StaffState> {
  await requireAdmin();
  const { profile, error: profileError } = readStaffProfile(form);
  if (profileError) return { error: profileError };
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role = String(form.get("role") ?? "");
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !validRole(role)) {
    return { error: "Enter a valid email and choose Staff or Admin." };
  }
  const admin = createAdminClient();
  // Create atomically with its role. Existing accounts are never overwritten.
  const { data, error } = await admin.auth.admin.createUser({ email, email_confirm: true, app_metadata: { role }, user_metadata: profile });
  if (error || !data.user) return { error: "Could not add this account. It may already exist; check the staff list before trying again." };
  const delivery = await deliverSetupLink(admin, email, profile.first_name);
  revalidatePath("/staff");
  const added = `Added ${email} with ${role === "admin" ? "Admin" : "Staff"} access.`;
  if ("error" in delivery) return { error: `${added} Its setup link couldn't be created; use Send setup link beside the account.` };
  return delivery.sent ? { message: `${added} A setup link was emailed to them.` } : { message: `${added} ${delivery.reason}`, tokenHash: delivery.tokenHash };
}

export async function updateStaffProfile(_state: StaffState, form: FormData): Promise<StaffState> {
  await requireAdmin();
  const id = String(form.get("id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Choose a valid staff account." };
  const { profile, error: profileError } = readStaffProfile(form);
  if (profileError) return { error: profileError };
  const admin = createAdminClient();
  const target = await admin.auth.admin.getUserById(id);
  if (target.error || !target.data.user) return { error: "This account could not be found." };
  // Profile details are descriptive only. Permissions remain in app_metadata.
  const { error } = await admin.auth.admin.updateUserById(id, {
    user_metadata: { ...target.data.user.user_metadata, ...profile },
  });
  if (error) return { error: "Could not save these details. Try again." };
  revalidatePath("/staff");
  return { message: "Staff details saved." };
}

export async function changeRole(_state: StaffState, form: FormData): Promise<StaffState> {
  const { user } = await requireAdmin();
  const id = String(form.get("id") ?? "");
  const role = String(form.get("role") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(id) || !validRole(role)) return { error: "Choose a valid staff member and role." };
  if (id === user.id) return { error: "You cannot change your own role." };
  const admin = createAdminClient();
  const target = await admin.auth.admin.getUserById(id);
  if (target.error || !target.data.user) return { error: "This account could not be found." };
  const { error } = await admin.auth.admin.updateUserById(id, {
    app_metadata: { ...target.data.user.app_metadata, role },
  });
  if (error) return { error: "Could not change access. Try again." };
  revalidatePath("/staff");
  return { message: "Access role updated." };
}

export async function newSetupLink(_state: StaffState, form: FormData): Promise<StaffState> {
  const { user } = await requireAdmin();
  const id = String(form.get("id") ?? "");
  if (id === user.id) return { error: "Use Password settings to change your own password." };
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Choose a valid staff member." };
  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.getUserById(id);
  if (error || !data.user.email || !validRole(data.user.app_metadata.role)) return { error: "Staff account not found." };
  const firstName = typeof data.user.user_metadata.first_name === "string" ? data.user.user_metadata.first_name : "";
  const delivery = await deliverSetupLink(admin, data.user.email, firstName);
  if ("error" in delivery) return { error: "Could not create a setup link. Try again." };
  return delivery.sent ? { message: `Setup link emailed to ${data.user.email}.` } : { message: delivery.reason, tokenHash: delivery.tokenHash };
}
