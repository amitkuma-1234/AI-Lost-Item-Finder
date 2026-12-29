import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";
/** Landing point of email links: a token_hash (works on any device) or a code (same browser). */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams, db = await createClient(), code = q.get("code"), hash = q.get("token_hash"), type = q.get("type") as EmailOtpType | null;
  const { error } = code ? await db.auth.exchangeCodeForSession(code) : hash && type ? await db.auth.verifyOtp({ token_hash: hash, type }) : { error: true };
  const base = process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin;
  return NextResponse.redirect(new URL(error ? "/login?problem=link" : type === "recovery" ? "/reset" : safeNext(q.get("next")), base));
}
