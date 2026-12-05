import "server-only";

// Outgoing email through Resend (https://resend.com). Configure RESEND_API_KEY and, optionally,
// WARREN_EMAIL_FROM (a sender on a domain verified in Resend). Without a key, callers fall back to
// showing a link to copy.
export function emailConfigured() {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

const sender = () => process.env.WARREN_EMAIL_FROM?.trim() || "Warren Welding <no-reply@warrenwelding.com>";

export async function sendEmail(message: { to: string; subject: string; html: string; text: string }) {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY!.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: sender(), to: [message.to], subject: message.subject, html: message.html, text: message.text }),
    signal: AbortSignal.timeout(10000),
    cache: "no-store",
  });
  if (!response.ok) {
    // Resend explains failures (unverified domain, bad key) in the body; log it without the recipient.
    console.error("[email] Resend rejected the message", response.status, (await response.text()).slice(0, 300));
    throw new Error("Email could not be sent");
  }
}

export const escapeHtml = (value: string) => value.replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]!);
