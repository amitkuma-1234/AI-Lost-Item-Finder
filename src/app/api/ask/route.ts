import { NextResponse } from "next/server";
import { z } from "zod";
import { AiError, canLook, countThings, interpret, tellAbout } from "@/lib/ai";
import { counted, describe, elsewhere, guess, many, missing, say, unchecked } from "@/lib/answers";
import { fail, guarded, quota } from "@/lib/api";
import { getContainers, getDetections, getItems, getPhotos, getSightings, getSpaces, loadPhoto, nameDetection, signedUrls } from "@/lib/data";
import { besideIt, whatIsIn, whereIs } from "@/lib/navigation";
import { roomNames, scopeOf, SIDE } from "@/lib/rooms";
import { iou } from "@/lib/boxes";
import { latest, search, type Hit } from "@/lib/search";
import type { Detection, Lang, Match } from "@/lib/types";
import { concept, contentWords, describes, detectLang, oneOf, parseIntent, words } from "@/lib/words";

export const maxDuration = 60;
const COUNT = 4, VISIT = 30 * 60_000; // photos looked at for one count, and how far apart photos of one visit can be
const SEEK = 3; // photos that are looked at again for a thing that was not found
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
    const alone = intent.type === "list" || intent.type === "count", house = follow ? null : scopeOf(text, containers, alone), near = allSpaces.filter((s) => (house ? house.ids.includes(s.container_id) : !chosen || s.container_id === chosen.id));
    const spot = follow ? null : scopeOf(house?.rest ?? text, near, alone) ?? scopeOf(house?.rest ?? text, allSpaces, alone), rest = spot?.rest ?? house?.rest ?? text;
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
        const title = name[0].toUpperCase() + name.slice(1), where = room.get(d.space_id) ?? "", side = p.angle && SIDE[p.angle];
        return { detection: d, space: room.get(d.space_id) ?? "", itemId: item?.id ?? null, itemName: item?.name ?? null, photo: { id: p.id, url: urls.get(p.id) ?? null, width: p.width, height: p.height }, ...describe(d, title, where, lang, undefined, side) };
      });
    };

    const itemOf = (d: Detection) => items.find((i) => sightings.some((s) => s.item_id === i.id && s.detection_id === d.id && s.status === "confirmed")) ?? null;
    const full = (m: Match) => { const p = photo.get(m.detection.photo_id)!; return whereIs({ detection: m.detection, name: nameOf(m), own: !!m.itemName, room: m.space, lang, side: p.angle && SIDE[p.angle], others: allDetections }); };
    const nameOf = (m: Match) => { const n = m.itemName ?? (lang === "hi" && m.detection.label_hi ? m.detection.label_hi : m.detection.label); return n[0].toUpperCase() + n.slice(1); };
    /** The newest checked photos, for a second and closer look. Those whose find the user has already rejected are left out. */
    const again = (what: string, not: Set<string> = new Set()) => { const list = photos.filter((p) => p.status === "ready" && !not.has(p.id)).slice(0, SEEK).map((p) => p.id); return !parsed.data.quick && canLook() && what && list.length ? { seek: { text: what.slice(0, 120), photos: list } } : {}; };

    /** A busy or used-up AI is said in the language of the question. */
    const sorry = (e: unknown) => { if (!(e instanceof AiError) || (e.code !== "busy" && e.code !== "limit")) throw e; console.error(intent.type, e.code, e.message); return say(e.code, lang); };

    if (intent.type === "count" && intent.words.length) {
      if (!canLook()) return reply(say("unseen", lang));
      // The latest visit to each room, rooms that are known to have such a thing first. Older photos would count things twice.
      const known = new Set(search(intent.words, detections, items, sightings).hits.map((h) => h.detection.space_id)), newest = new Map<string, number>();
      for (const p of photos) newest.set(p.space_id, Math.max(newest.get(p.space_id) ?? 0, Date.parse(p.taken_at)));
      const now = photos.filter((p) => newest.get(p.space_id)! - Date.parse(p.taken_at) <= VISIT), some = known.size && !only ? now.filter((p) => known.has(p.space_id)) : now, look = some.slice(0, COUNT);
      if (!look.length) return reply(say("unseen", lang));
      if (!(await quota(db, "chat"))) return fail("You have asked a lot for now. Try again later.", 429);
      const out = await countThings(await Promise.all(look.map(async (p) => ({ img: await loadPhoto(db, p), room: room.get(p.space_id) ?? "" }))), text).catch(sorry);
      if ("answer" in out) return reply(out);
      const used = new Set<string>(), marked: Hit[] = [];
      for (const t of out.things) { // the marks already saved in the photos, for showing them
        const [d] = detections.filter((d) => t.box && d.photo_id === look[t.photo].id && !used.has(d.id) && iou(d, t.box) > 0.4).sort((a, b) => iou(b, t.box!) - iou(a, t.box!));
        if (d) { used.add(d.id); marked.push({ detection: d, item: itemOf(d), score: 1 }); }
      }
      const names = new Set(look.map((p) => room.get(p.space_id) ?? "")), places = names.size > 1 ? { en: "your rooms", hi: "आपके कमरों", hinglish: "aapke rooms" }[lang] : [...names][0];
      if (names.size > 1) out.things = out.things.map((t) => { const r = room.get(look[t.photo].space_id) ?? ""; return { ...t, where: { en: `${t.where.en} (${r})`, hi: `${t.where.hi} (${r})`, hinglish: `${t.where.hinglish} (${r})` } }; });
      const seenAt = look.map((p) => p.taken_at).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
      return reply(counted({ ...out, room: places, photos: look.length, seenAt, lang }), { matches: await present(marked), query: intent.words, rooms: only });
    }
    if (intent.type === "around" || intent.type === "about") {
      // The thing named in the question, else the one on screen.
      const named = intent.words.map((w) => search([w], detections, items, sightings).hits[0]?.detection).find(Boolean), d = named ?? (intent.words.length ? undefined : allDetections.find((x) => x.id === target));
      const [m] = d ? await present([{ detection: d, item: itemOf(d), score: 1 }]) : [];
      if (!m) return reply(say(intent.words.length ? "unseen" : context.shown.length ? "pick" : "first", lang));
      if (intent.type === "around") return reply(besideIt(m.detection, nameOf(m), allDetections, lang), { matches: [m] });
      if (!canLook()) return reply(say("unseen", lang), { matches: [m] });
      if (!(await quota(db, "chat"))) return fail("You have asked a lot for now. Try again later.", 429);
      const told = await tellAbout(await loadPhoto(db, photo.get(m.detection.photo_id)!), { name: m.detection.label, box: m.detection }, text, lang).catch(sorry);
      return reply(told, { matches: [m] });
    }
    if (intent.type === "list" || intent.type === "count") {
      const about = contentWords(rest).filter((w) => intent.words.includes(w)), on = (d: Detection) => { const said = new Set(contentWords(`${d.area?.en ?? ""} ${d.area?.hinglish ?? ""} ${d.area?.hi ?? ""}`)); return about.every((w) => said.has(w)); };
      const list = detections.filter(on), label = about.length ? `${lang === "en" ? "the " : ""}${words(rest).filter((w) => about.includes(concept(w))).join(" ").toLowerCase()}` : where || { en: "your rooms", hi: "आपके कमरों", hinglish: "aapke rooms" }[lang];
      return list.length ? reply(whatIsIn(list, about.length && where ? `${label}, ${where}` : label, lang)) : reply(say("unseen", lang));
    }

    if (follow) {
      const { hits, older } = search(context.query, detections, items, sightings), seen = new Set(context.shown);
      const rest = await present([...hits, ...older].filter((h) => !seen.has(h.detection.id)));
      return rest.length ? reply(say("older", lang), { matches: rest }) : reply(say("noOlder", lang), intent.type === "not_there" ? again(context.query.join(" "), new Set(allDetections.filter((d) => seen.has(d.id)).map((d) => d.photo_id))) : {});
    }

    // "yeh kahan hai?" after a result means the thing on screen.
    const asked = intent.type === "find" ? (rest === text ? intent.words : contentWords(rest)) : [];
    if (!asked.length) {
      const d = allDetections.find((x) => x.id === target);
      if (!d) return reply(say("empty", lang));
      const [m] = await present([{ detection: d, item: itemOf(d), score: 1 }]);
      return m ? reply(full(m), { matches: [m] }) : reply(say("empty", lang));
    }
    let query = asked, { hits, older } = search(query, detections, items, sightings), guessed = false;
    const same = oneOf(rest) && context.query.length ? search(context.query, detections, items, sightings) : null, about = same ? [...same.hits, ...same.older].map((h) => h.detection) : [];
    const told = describes(rest) || about.length > 0; // "the round blue thing", "I want to make tea"
    if ((!hits.length || told) && detections.length && !parsed.data.quick && (await quota(db, "chat"))) {
      const known = [...(about.length ? about : detections)].sort((a, b) => Date.parse(b.seen_at) - Date.parse(a.seen_at)).slice(0, 300);
      const picked = await interpret(about.length ? `${rest} (one of the ${context.query.join(" ")} things)` : rest, known.map((d) => [d.label, d.appearance, d.area?.en].filter(Boolean).join("; "))).catch((e): number[] => { console.error("interpret", e); return []; });
      if (picked.length) { ({ hits, older } = latest(picked.map((i) => ({ detection: known[i], item: itemOf(known[i]), score: 1 })))); query = words(hits[0].detection.label).map(concept); guessed = told; }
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
      return reply(told ? say("nofit", lang) : missing(what, stalest, lang), { query, rooms: only, ...again(what) });
    }
    if (guessed) {
      const g = guess(matches.length === 1 ? nameOf(matches[0]) : null, matches.map((m) => m.detection), lang), f = matches.length === 1 ? full(matches[0]) : null;
      return reply(f ? { answer: `${g.answer} ${f.answer}`, speech: `${g.speech} ${f.speech}` } : g, { matches, query, older: older.length, rooms: only });
    }
    return reply(matches.length === 1 ? full(matches[0]) : many(matches.length, lang), { matches, query, older: older.length, rooms: only });
  });
}
