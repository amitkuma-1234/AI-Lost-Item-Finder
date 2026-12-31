"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeNext } from "@/lib/safe-next";
import { createClient, session } from "@/lib/supabase/server";

export type FormState = { error?: string; ok?: string };
const site = async () => process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") || `https://${(await headers()).get("host")}`;
const text = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const explain = (code?: string) => ({
  invalid_credentials: "Email or password is wrong.", email_not_confirmed: "Please confirm your email first. Check your inbox.", weak_password: "Choose a stronger password with at least 8 characters.",
  over_email_send_rate_limit: "Too many emails were sent. Wait a few minutes.", over_request_rate_limit: "Too many tries. Wait a few minutes.", same_password: "Choose a password you have not used here before.",
  user_already_exists: "This email already has an account. Log in instead.", email_address_invalid: "This email address does not look right.",
} as Record<string, string>)[code ?? ""] ?? "That did not work. Please try again.";

export async function login(_: FormState, f: FormData): Promise<FormState> {
  const db = await createClient(), { error } = await db.auth.signInWithPassword({ email: text(f, "email"), password: String(f.get("password") ?? "") });
  if (error) return { error: explain(error.code) };
  redirect(safeNext(text(f, "next")));
}
export async function signup(_: FormState, f: FormData): Promise<FormState> {
  const password = String(f.get("password") ?? ""), next = safeNext(text(f, "next"));
  if (password.length < 8) return { error: "Use at least 8 characters for your password." };
  const db = await createClient(), { data, error } = await db.auth.signUp({ email: text(f, "email"), password, options: { data: { display_name: text(f, "name").slice(0, 60) }, emailRedirectTo: `${await site()}/auth/confirm?next=${encodeURIComponent(next)}` } });
  if (error) return { error: explain(error.code) };
  if (data.session) redirect(next);
  return { ok: "Check your email and tap the link to finish. If you already have an account, log in instead." };
}
export async function forgot(_: FormState, f: FormData): Promise<FormState> {
  const db = await createClient(), { error } = await db.auth.resetPasswordForEmail(text(f, "email"), { redirectTo: `${await site()}/auth/confirm?next=/reset` });
  if (error?.code?.startsWith("over_")) return { error: explain(error.code) };
  return { ok: "If that email has an account, a reset link is on its way." }; // never reveals who has an account
}
export async function reset(_: FormState, f: FormData): Promise<FormState> {
  const password = String(f.get("password") ?? "");
  if (password.length < 8) return { error: "Use at least 8 characters for your password." };
  const { db, userId } = await session();
  if (!userId) return { error: "This link has expired. Ask for a new one." };
  const { error } = await db.auth.updateUser({ password });
  if (error) return { error: explain(error.code) };
  await db.auth.signOut({ scope: "others" });
  redirect("/spaces");
}
export async function logout() { const db = await createClient(); await db.auth.signOut({ scope: "local" }); redirect("/"); }
