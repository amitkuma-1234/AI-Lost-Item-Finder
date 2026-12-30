import { NextResponse } from "next/server";
import { hasGroq, transcribe } from "@/lib/ai/groq";
import { fail, guarded, quota } from "@/lib/api";

export const maxDuration = 30;
/** One spoken question to text. The recording is not stored. */
export async function POST(req: Request) {
  return guarded(req, async (db) => {
    if (!hasGroq()) return fail("Voice is not available. Please type instead.", 503);
    if (Number(req.headers.get("content-length") ?? 0) > 1_000_000) return fail("That was too long.", 413);
    const form = await req.formData().catch(() => null), audio = form?.get("audio");
    if (!(audio instanceof File) || !audio.size || audio.size > 1_000_000 || !/^(audio|video)\/(webm|mp4|ogg)/.test(audio.type)) return fail("Bad recording.", 400);
    if (!(await quota(db, "chat"))) return fail("You have reached the limit for now. Try again later.", 429);
    return NextResponse.json({ text: await transcribe(audio, form?.get("lang") === "en" ? "en" : "hi") });
  });
}
