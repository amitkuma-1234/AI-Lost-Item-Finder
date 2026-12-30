import type { Box, Detection, Lang, Phrase, SpaceLink } from "./types";
import { phrase, spokenLang } from "./answers";

export type Step = { kind: "path" | "room" | "area" | "spot"; text: string; speech: string; photoId: string | null; box: Box | null };

/** Shortest route through links the user typed. Null when the map does not connect the rooms. */
export function route(links: SpaceLink[], from: string, to: string): SpaceLink[] | null {
  const queue: { at: string; path: SpaceLink[] }[] = [{ at: from, path: [] }], seen = new Set([from]);
  for (let n = queue.shift(); n; n = queue.shift()) {
    if (n.at === to) return n.path;
    for (const l of links) if (l.from_space === n.at && !seen.has(l.to_space)) { seen.add(l.to_space); queue.push({ at: l.to_space, path: [...n.path, l] }); }
  }
  return null;
}

/** 2 to 5 steps: way there (only from the user's own map), room, area, exact spot. Nothing is invented. */
export function buildSteps(o: { detection: Detection; name: string; room: string; lang: Lang; links?: SpaceLink[]; from?: string | null; side?: Phrase | null }): Step[] {
  const { detection: d, name, room, lang } = o, s = spokenLang(lang), steps: Step[] = [];
  const add = (kind: Step["kind"], f: (l: Lang) => string, box: Box | null, photoId: string | null = d.photo_id) => steps.push({ kind, text: f(lang), speech: f(s), box, photoId });
  const path = o.from && o.from !== d.space_id ? route(o.links ?? [], o.from, d.space_id) : null;
  if (path?.length) {
    const hints = path.map((l) => l.hint.trim());
    const lines = hints.length <= 2 ? hints : [hints[0], hints.slice(1).join(". ")]; // stay within five steps
    for (const h of lines) add("path", () => h, null, null);
  }
  add("room", (l) => ({ en: `${name} was last seen in ${room}. Go there.`, hi: `${name} को आख़िरी बार ${room} में देखा गया था। वहां जाइए।`, hinglish: `${name} ko aakhri baar ${room} mein dekha gaya tha. Wahan jaiye.` })[l], null);
  const look = d.area ?? o.side; // the furniture if known, else the side of the room the user chose for the photo
  if (look) add("area", (l) => ({ en: `Look here: ${phrase(look, l)}.`, hi: `यहां देखिए: ${phrase(look, l)}।`, hinglish: `Yahan dekhiye: ${phrase(look, l)}.` })[l], d.area ? d.area_box : null);
  const spot: Phrase | null = d.spot;
  add("spot", (l) => spot
    ? ({ en: `It is right here: ${phrase(spot, l)}.`, hi: `यहां है: ${phrase(spot, l)}।`, hinglish: `Yahan hai: ${phrase(spot, l)}.` })[l]
    : ({ en: "It is inside the box in this photo.", hi: "फ़ोटो में बॉक्स के अंदर देखिए।", hinglish: "Photo mein box ke andar dekhiye." })[l], { x: d.x, y: d.y, w: d.w, h: d.h });
  return steps;
}
