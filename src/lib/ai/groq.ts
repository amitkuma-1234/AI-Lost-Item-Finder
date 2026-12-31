import "server-only";
import { z } from "zod";
import type { Verdict } from "../matching";
import type { Phrase } from "../types";
import { cloudflareImages, edit } from "../pixels";
import { AiError, type Img } from "./provider";

const tool = async () => (await import("sharp")).default; // not on Cloudflare, see pixels.ts
async function small(img: Img): Promise<Buffer> {
  const cloud = cloudflareImages();
  if (cloud) return (await edit(cloud, img.data, [{ width: 1024, height: 1024, fit: "scale-down" }], 82)).data;
  return (await tool())(img.data).resize(1024, 1024, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 82 }).toBuffer();
}

// Groq's vision model names things very well but draws boxes in the wrong place, so it only says what is there.
// The offline detector then says where (see local.ts).
const EYES = "qwen/qwen3.8-27b", WORDS = "openai/gpt-oss-20b", EARS = "whisper-large-v3";
export const hasGroq = () => Boolean(process.env.GROQ_API_KEY);
const call = (path: string, init: RequestInit, ms: number) => fetch(`${process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1"}${path}`, { ...init, method: "POST", signal: AbortSignal.timeout(ms), headers: { authorization: `Bearer ${process.env.GROQ_API_KEY}`, ...init.headers } });
const wait = (s: number) => new Promise((ok) => setTimeout(ok, s * 1000));

async function chat<T>(schema: z.ZodType<T>, model: string, effort: string, system: string, parts: (string | Img)[], max: number, patience = 8, twice = true): Promise<T> {
  const content = await Promise.all(parts.map(async (p) => (typeof p === "string" ? { type: "text", text: p } : { type: "image_url", image_url: { url: `data:image/jpeg;base64,${(await small(p)).toString("base64")}` } })));
  const body = (temperature: number) => JSON.stringify({ model, reasoning_effort: effort, temperature, max_completion_tokens: max, response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema: z.toJSONSchema(schema) } }, messages: [{ role: "system", content: system }, { role: "user", content }] });
  const until = Date.now() + patience * 1000; // the free plan allows about three photos a minute
  for (let broke = false; ; ) {
    let res: Response;
    try { res = await call("/chat/completions", { body: body(broke ? 0.5 : 0), headers: { "content-type": "application/json" } }, 25_000); } catch (e) { throw new AiError("busy", e instanceof Error ? e.message : undefined); }
    const pause = Number(res.headers.get("retry-after"));
    if (res.status === 429 && pause > 0 && Date.now() + pause * 1000 < until) { await wait(pause + 0.5 + Math.random()); continue; }
    // The model sometimes breaks off its JSON; a second try usually works.
    if (res.status === 400 && (await res.clone().text()).includes("json_validate_failed")) { if (broke || !twice) throw new AiError("bad_output", "broken JSON"); broke = true; continue; }
    if (!res.ok) { const why = await res.text(); throw new AiError([401, 403, 404].includes(res.status) ? "config" : res.status === 429 && /per day/i.test(why) ? "limit" : "busy", `groq ${res.status} ${why.replace(/org_\w+/g, "").slice(0, 200)}`); }
    const out = (await res.json()) as { choices: { message: { content: string } }[] };
    try { return schema.parse(JSON.parse(out.choices[0].message.content)); } catch { throw new AiError("bad_output"); }
  }
}

const Thing = z.object({ name: z.string(), hindi: z.string(), also: z.array(z.string()), look: z.string(), where: z.object({ en: z.string(), hi: z.string(), hinglish: z.string() }) }), Names = z.object({ things: z.array(Thing) });
export type Named = Omit<z.infer<typeof Thing>, "where"> & { where?: Phrase | null };
const FIELDS = `name: plain English, 1 to 3 words. hindi: everyday Hindi name in Devanagari. also: 2 other everyday names in English or Hinglish. look: colour and one distinguishing mark, and "open" or "closed" if that is clear, at most 8 English words.
where: the surface or furniture it is on, in, under or hanging from, at most 7 words, lower case, no full stop, without naming the thing itself: en "on the bed", hi "बिस्तर पर", hinglish "bed par". Add "partly hidden under the blanket" only if that is visible, and "connected to a cable" only if you can see the cable join it. Do not say left or right. Leave all three empty if you are not sure.`;
const tidyName = (t: z.infer<typeof Thing>): Named => {
  const w = (s: string) => s.trim().replace(/[.।]+$/, "").slice(0, 90), where = { en: w(t.where.en), hi: w(t.where.hi), hinglish: w(t.where.hinglish) };
  return { name: t.name.trim().toLowerCase().slice(0, 60), hindi: t.hindi.trim().slice(0, 60), also: t.also.map((a) => a.trim().slice(0, 40)).filter(Boolean).slice(0, 4), look: t.look.trim().slice(0, 100), where: where.en && where.hi ? where : null };
};
const Short = z.object({ things: z.array(z.object({ name: z.string(), hindi: z.string(), also: z.array(z.string()), look: z.string() })) });
export async function nameThings(img: Img, rules: string): Promise<Named[]> {
  const system = `You list household objects so people can find lost things. ${rules}`;
  const task = (most: number) => `Go over the whole photo: left, middle, right, top, bottom, the corners, the background, shelves and open containers, and things partly hidden behind or under others. List each kind of object that is really visible, the easiest to lose first, then appliances and furniture such as a gas stove, at most ${most}. Skip bare walls and floors. Never list a kind twice.`;
  const full = await chat(Names, EYES, "none", system, [img, `${task(14)}\n${FIELDS}`], 1800, 60, false).catch((e) => { if (e instanceof AiError && e.code === "bad_output") return null; throw e; });
  // The long answer sometimes breaks off. The names alone matter most, so then only those are asked for.
  const things = full?.things ?? (await chat(Short, EYES, "none", system, [img, `${task(14)}\n${FIELDS.split("\n")[0]}`], 800, 60)).things.map((t) => ({ ...t, where: { en: "", hi: "", hinglish: "" } }));
  return things.map(tidyName).filter((t) => t.name).slice(0, 14);
}

/** A second, closer look for one thing. Null when it is not clearly there. */
export async function seekThing(img: Img, rules: string, wanted: string): Promise<Named | null> {
  const { visible, thing } = await chat(z.object({ visible: z.boolean(), thing: Thing }), EYES, "none", `You search a photo for one lost object. ${rules}`, [img, `Someone is looking for: ${JSON.stringify(wanted)} (English, Hindi or Hinglish).
Search section by section: left, middle, right, top, bottom, corners, foreground, background. Look behind and under other objects, in open containers and on shelves. visible: true only if you clearly see that object, or a part of it that can be nothing else. A similar object is not enough. If false, leave the texts empty.
${FIELDS}`], 400, 20);
  const t = tidyName(thing); return visible && t.name ? t : null;
}
export const lookAt = async <T>(schema: z.ZodType<T>, system: string, parts: (string | Img)[]) => chat(schema, EYES, "none", system, parts, 500, 20);

/** Both objects go into one picture, because the free plan counts every picture as about 2000 tokens. */
export async function groqCompare(known: Img, fresh: Img, system: string, question: string): Promise<Verdict> {
  const sharp = await tool(), [left, right] = await Promise.all([known, fresh].map((p) => sharp(p.data).resize(500, 500, { fit: "contain", background: "#fff" }).toBuffer()));
  const data = await sharp({ create: { width: 1020, height: 500, channels: 3, background: "#000" } }).composite([{ input: left, left: 0, top: 0 }, { input: right, left: 520, top: 0 }]).jpeg({ quality: 88 }).toBuffer();
  return chat(z.object({ same: z.enum(["yes", "no", "unsure"]), confidence: z.number() }), EYES, "none", system, ["Left of the black line: the known object. Right of it: an object in a newer photo.", { ...known, data }, question], 60, 20);
}
export const groqPick = async (system: string, question: string) => (await chat(z.object({ matches: z.array(z.number()) }), WORDS, "low", system, [question], 600)).matches;

/** Speech to text for browsers without their own. Nothing is stored. */
export async function transcribe(audio: File, language: string): Promise<string> {
  const f = new FormData(); f.set("file", audio, `speech.${/mp4/.test(audio.type) ? "mp4" : /ogg/.test(audio.type) ? "ogg" : "webm"}`); f.set("model", EARS); f.set("language", language); f.set("temperature", "0");
  f.set("prompt", language === "hi" ? "मेरी कार की चाबी कहां है? मेरा चश्मा, पर्स, फ़ोन, कैमरा कहां है?" : "Where are my car keys, wallet, glasses, phone?");
  let res: Response;
  try { res = await call("/audio/transcriptions", { body: f }, 20_000); } catch (e) { throw new AiError("busy", e instanceof Error ? e.message : undefined); }
  if (!res.ok) throw new AiError([401, 403].includes(res.status) ? "config" : "busy", `groq ${res.status}`);
  return String(((await res.json()) as { text?: string }).text ?? "").trim().slice(0, 300);
}
