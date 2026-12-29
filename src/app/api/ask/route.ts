import { NextResponse } from "next/server";
import { z } from "zod";
import { interpret } from "@/lib/ai";
import { describe, many, missing, say } from "@/lib/answers";
import { fail, guarded, quota } from "@/lib/api";
import { getDetections, getItems, getPhotos, getSightings, getSpaces, nameDetection, signedUrls } from "@/lib/data";
import { search, type Hit } from "@/lib/search";
import type { Lang, Match } from "@/lib/types";
import { concept, contentWords, detectLang, parseIntent, words } from "@/lib/words";

export const maxDuration = 60;
const Body = z.object({
  text: z.string().max(300), setting: z.enum(["auto", "hi", "en", "hinglish"]).default("auto"), lang: z.enum(["hi", "en", "hinglish"]).default("hinglish"),
  context: z.object({ query: z.array(z.string().max(60)).max(20).default([]), shown: z.array(z.uuid()).max(30).default([]), selected: z.uuid().nullable().default(null) }).default({ query: [], shown: [], selected: null }),
});

export async function POST(req: Request) {
  return guarded(req, async (db) => {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail("I did not understand that.", 400);
    const { text, setting, context } = parsed.data, lang: Lang = detectLang(text, setting, parsed.data.lang), intent = parseIntent(text);
    const reply = (r: { answer: string; speech: string }, extra: object = {}) => NextResponse.json({ intent: intent.type, lang, matches: [], query: context.query, ...r, ...extra });

    if (intent.type === "empty") return reply(say("empty", lang));
    if (intent.type === "found") return reply(say("found", lang));
    if (intent.type === "leaving") return reply({ answer: "", speech: "" }, { go: "/leaving" });
    const target = context.selected ?? (context.shown.length === 1 ? context.shown[0] : null);
    if (intent.type === "next" || intent.type === "repeat" || intent.type === "guide")
      return target ? reply({ answer: "", speech: "" }, { go: intent.type === "repeat" ? undefined : `/guide/${target}?lang=${lang}`, repeat: intent.type === "repeat" }) : reply(say(context.shown.length ? "pick" : "first", lang));
    if (intent.type === "name") {
      if (!target) return reply(say(context.shown.length ? "pick" : "first", lang));
      await nameDetection(db, target, intent.name);
      return reply(say("named", lang), { query: contentWords(intent.name), renamed: { id: target, name: intent.name } });
    }

    const [spaces, photos, detections, items, sightings] = await Promise.all([getSpaces(db), getPhotos(db), getDetections(db), getItems(db), getSightings(db)]);
    if (!photos.length) return reply(say("noPhotos", lang));
    const room = new Map(spaces.map((s) => [s.id, s.name])), photo = new Map(photos.map((p) => [p.id, p]));
    const present = async (hits: Hit[]): Promise<Match[]> => {
      const list = hits.filter((h) => photo.has(h.detection.photo_id)).slice(0, 12);
      const urls = await signedUrls(db, [...new Set(list.map((h) => h.detection.photo_id))].map((id) => photo.get(id)!));
      return list.map(({ detection: d, item }) => {
        const p = photo.get(d.photo_id)!, name = item?.name ?? (lang === "hi" && d.label_hi ? d.label_hi : d.label);
        return { detection: d, space: room.get(d.space_id) ?? "", itemId: item?.id ?? null, itemName: item?.name ?? null, photo: { id: p.id, url: urls.get(p.id) ?? null, width: p.width, height: p.height }, ...describe(d, name[0].toUpperCase() + name.slice(1), room.get(d.space_id) ?? "", lang) };
      });
    };

    if (intent.type === "more" || intent.type === "not_there") {
      const { hits, older } = search(context.query, detections, items, sightings), seen = new Set(context.shown);
      const rest = await present([...hits, ...older].filter((h) => !seen.has(h.detection.id)));
      return rest.length ? reply(say("older", lang), { matches: rest }) : reply(say("noOlder", lang));
    }

    // "yeh kahan hai?" after a result means the thing on screen.
    const asked = intent.type === "find" ? intent.words : [];
    if (!asked.length) {
      const d = detections.find((x) => x.id === target);
      if (!d) return reply(say("empty", lang));
      const [m] = await present([{ detection: d, item: items.find((i) => sightings.some((s) => s.item_id === i.id && s.detection_id === d.id && s.status === "confirmed")) ?? null, score: 1 }]);
      return m ? reply(m, { matches: [m] }) : reply(say("empty", lang));
    }
    let query = asked, { hits, older } = search(query, detections, items, sightings);
    if (!hits.length && detections.length && (await quota(db, "chat"))) {
      const labels = await interpret(text, [...new Set(detections.map((d) => d.label.toLowerCase()))]).catch((e): string[] => { console.error("interpret", e); return []; });
      if (labels.length) {
        const picked = detections.filter((d) => labels.includes(d.label.toLowerCase()));
        query = words(labels[0]).map(concept);
        ({ hits, older } = labels.length === 1 ? search(query, detections, items, sightings) : { hits: picked.map((detection) => ({ detection, item: null, score: 1 })), older: [] });
      }
    }
    const matches = await present(hits);
    if (!matches.length) {
      const last = new Map<string, number>(); for (const p of photos) last.set(p.space_id, Math.max(last.get(p.space_id) ?? 0, Date.parse(p.taken_at)));
      const stalest = [...spaces].sort((a, b) => (last.get(a.id) ?? 0) - (last.get(b.id) ?? 0))[0]?.name ?? null;
      const raw = words(text).filter((w) => contentWords(w).length).join(" ") || text.trim();
      return reply(missing(raw[0].toUpperCase() + raw.slice(1), stalest, lang), { query });
    }
    return reply(matches.length === 1 ? matches[0] : many(matches.length, lang), { matches, query, older: older.length });
  });
}
