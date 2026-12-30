import { NextResponse } from "next/server";
import { z } from "zod";
import { interpret } from "@/lib/ai";
import { describe, elsewhere, many, missing, say, unchecked, when } from "@/lib/answers";
import { fail, guarded, quota } from "@/lib/api";
import { getContainers, getDetections, getItems, getPhotos, getSightings, getSpaces, nameDetection, signedUrls } from "@/lib/data";
import { buildSteps, tour } from "@/lib/navigation";
import { roomNames, scopeOf, SIDE } from "@/lib/rooms";
import { search, type Hit } from "@/lib/search";
import type { Lang, Match } from "@/lib/types";
import { concept, contentWords, detectLang, parseIntent, words } from "@/lib/words";

export const maxDuration = 60;
const Body = z.object({
  text: z.string().max(300), setting: z.enum(["auto", "hi", "en", "hinglish"]).default("auto"), lang: z.enum(["hi", "en", "hinglish"]).default("en"),
  container: z.uuid().nullable().default(null),
  quick: z.boolean().default(false), // asked again after each newly checked photo: uses no AI
  context: z.object({ rooms: z.array(z.uuid()).max(500).nullable().default(null), query: z.array(z.string().max(60)).max(20).default([]), shown: z.array(z.uuid()).max(30).default([]), selected: z.uuid().nullable().default(null) }).default({ rooms: null, query: [], shown: [], selected: null }),
});

export async function POST(req: Request) {
  return guarded(req, async (db) => {
    const parsed = Body.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return fail("I did not understand that.", 400);
    const { text, setting, context } = parsed.data, lang: Lang = detectLang(text, setting, parsed.data.lang), intent = parseIntent(text);
    const reply = (r: { answer: string; speech: string }, extra: object = {}) => NextResponse.json({ intent: intent.type, lang, matches: [], query: context.query, rooms: context.rooms, ...r, ...extra });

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

    const [allSpaces, containers, allPhotos, allDetections, items, sightings] = await Promise.all([getSpaces(db), getContainers(db), getPhotos(db), getDetections(db), getItems(db), getSightings(db)]);
    // Where to look: the container on screen, or a container or room named in the question. Follow-ups keep the last choice.
    const follow = intent.type === "more" || intent.type === "not_there", chosen = containers.find((c) => c.id === parsed.data.container);
    const house = follow ? null : scopeOf(text, containers), near = allSpaces.filter((s) => (house ? house.ids.includes(s.container_id) : !chosen || s.container_id === chosen.id));
    const spot = follow ? null : scopeOf(house?.rest ?? text, near) ?? scopeOf(house?.rest ?? text, allSpaces), rest = spot?.rest ?? house?.rest ?? text;
    const where = [house?.name ?? (spot ? null : chosen?.name), spot?.name].filter(Boolean).join(", ");
    const only = follow ? context.rooms : spot ? spot.ids : house || chosen ? near.map((s) => s.id) : null, inside = new Set(only ?? allSpaces.map((s) => s.id));
    const spaces = allSpaces.filter((s) => inside.has(s.id)), photos = allPhotos.filter((p) => inside.has(p.space_id)), detections = allDetections.filter((d) => inside.has(d.space_id));
    if (!allPhotos.length) return reply(say("noPhotos", lang));
    const room = roomNames(allSpaces, containers), photo = new Map(allPhotos.map((p) => [p.id, p]));
    const present = async (hits: Hit[]): Promise<Match[]> => {
      const list = hits.filter((h) => photo.has(h.detection.photo_id)).slice(0, 12);
      const urls = await signedUrls(db, [...new Set(list.map((h) => h.detection.photo_id))].map((id) => photo.get(id)!));
      return list.map(({ detection: d, item }) => {
        const p = photo.get(d.photo_id)!, name = item?.name ?? (lang === "hi" && d.label_hi ? d.label_hi : d.label);
        const title = name[0].toUpperCase() + name.slice(1), where = room.get(d.space_id) ?? "", side = p.angle && SIDE[p.angle], steps = buildSteps({ detection: d, name: title, room: where, lang, side, others: allDetections });
        return { detection: d, name: title, seen: when(d.seen_at, lang), steps, space: room.get(d.space_id) ?? "", itemId: item?.id ?? null, itemName: item?.name ?? null, photo: { id: p.id, url: urls.get(p.id) ?? null, width: p.width, height: p.height }, ...describe(d, title, where, lang, undefined, side) };
      });
    };

    if (follow) {
      const { hits, older } = search(context.query, detections, items, sightings), seen = new Set(context.shown);
      const rest = await present([...hits, ...older].filter((h) => !seen.has(h.detection.id)));
      return rest.length ? reply(say("older", lang), { matches: rest }) : reply(say("noOlder", lang));
    }

    // "yeh kahan hai?" after a result means the thing on screen.
    const asked = intent.type === "find" ? (rest === text ? intent.words : contentWords(rest)) : [];
    if (!asked.length) {
      const d = allDetections.find((x) => x.id === target);
      if (!d) return reply(say("empty", lang));
      const [m] = await present([{ detection: d, item: items.find((i) => sightings.some((s) => s.item_id === i.id && s.detection_id === d.id && s.status === "confirmed")) ?? null, score: 1 }]);
      return m ? reply(tour(m.steps), { matches: [m] }) : reply(say("empty", lang));
    }
    let query = asked, { hits, older } = search(query, detections, items, sightings);
    if (!hits.length && detections.length && !parsed.data.quick && (await quota(db, "chat"))) {
      const labels = await interpret(rest, [...new Set(detections.map((d) => d.label.toLowerCase()))]).catch((e): string[] => { console.error("interpret", e); return []; });
      if (labels.length) {
        const picked = detections.filter((d) => labels.includes(d.label.toLowerCase()));
        query = words(labels[0]).map(concept);
        ({ hits, older } = labels.length === 1 ? search(query, detections, items, sightings) : { hits: picked.map((detection) => ({ detection, item: null, score: 1 })), older: [] });
      }
    }
    const matches = await present(hits);
    const raw = words(rest).filter((w) => contentWords(w).length).join(" ") || rest.trim(), what = raw[0].toUpperCase() + raw.slice(1);
    if (!matches.length && only) {
      const other = await present(search(query, allDetections, items, sightings).hits);
      if (other.length) return reply(elsewhere(what, where, lang), { matches: other, query, rooms: null });
    }
    const waiting = photos.filter((p) => p.status !== "ready").map((p) => p.id);
    if (!matches.length && waiting.length) return reply(unchecked(what, waiting.length, lang), { query, rooms: only, unchecked: waiting });
    if (!matches.length) {
      const last = new Map<string, number>(); for (const p of photos) last.set(p.space_id, Math.max(last.get(p.space_id) ?? 0, Date.parse(p.taken_at)));
      const stalest = [...spaces].sort((a, b) => (last.get(a.id) ?? 0) - (last.get(b.id) ?? 0))[0]?.name ?? null;
      return reply(missing(what, stalest, lang), { query, rooms: only });
    }
    return reply(matches.length === 1 ? tour(matches[0].steps) : many(matches.length, lang), { matches, query, older: older.length, rooms: only });
  });
}
