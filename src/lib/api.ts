import "server-only";
import { NextResponse } from "next/server";
import { AiError } from "./ai";
import { session, type Db } from "./supabase/server";

export const AI_OFF = "Automatic finding is not available right now. Open the photo to mark things yourself.";
export const fail = (error: string, status: number) => NextResponse.json({ error }, { status });
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Login and same-origin check, plus friendly errors, for every API route. */
export async function guarded(req: Request, run: (db: Db, userId: string) => Promise<Response>): Promise<Response> {
  const origin = req.headers.get("origin"), host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (origin && new URL(origin).host !== host) return fail("Request blocked.", 403);
  const { db, userId } = await session();
  if (!userId) return fail("Please log in again.", 401);
  try { return await run(db, userId); } catch (e) {
    if (e instanceof AiError) {
      console.error("ai", e.code, e.message);
      const [text, status] = { config: [AI_OFF, 503], busy: ["The AI service is busy. Try again in a minute.", 503], limit: ["The AI has reached its limit for today. Try again in a while.", 503], refused: ["The AI could not process this photo.", 422], bad_output: ["The AI gave an unclear answer. Try again.", 502] }[e.code] as [string, number];
      return fail(text, status);
    }
    console.error(e);
    return fail("Something went wrong. Please try again.", 500);
  }
}
export async function quota(db: Db, kind: "detect" | "compare" | "chat" | "live"): Promise<boolean> {
  const { data, error } = await db.rpc("consume_ai_quota", { p_kind: kind });
  if (error) throw new Error(error.message);
  return data === true;
}
