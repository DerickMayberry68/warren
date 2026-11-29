import { createClient } from "@warren/supabase/server";
import { redirect } from "next/navigation";
import { isStaff } from "@/lib/auth";
import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user && isStaff(user.app_metadata.role)) redirect("/");
  return (
    <main className="grid min-h-screen bg-ink px-5 py-12 text-ink sm:place-items-center">
      <section className="m-auto w-full max-w-md rounded-lg border-t-4 border-ember bg-sand px-6 py-8 shadow-2xl sm:px-10 sm:py-10" aria-labelledby="login-title">
        <p className="font-mono text-xs font-semibold uppercase tracking-[0.2em] text-accent">Warren Welding &amp; Generators</p>
        <h1 id="login-title" className="mt-6 text-3xl font-semibold tracking-tight">Staff sign in</h1>
        <p className="mt-3 text-sm leading-6 text-muted">Manage incoming requests and keep the shop moving.</p>
        {error === "expired-link" && <p role="alert" className="mt-4 text-sm text-danger">This setup link is invalid or has expired. Ask your administrator for a new link.</p>}
        <LoginForm />
      </section>
    </main>
  );
}
