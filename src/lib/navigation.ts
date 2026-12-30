import type { Box, Detection, Lang, Phrase, SpaceLink } from "./types";
import { phrase, spokenLang, when } from "./answers";

export type Step = { kind: "path" | "room" | "look" | "spot"; text: string; speech: string; box: Box | null; near: Near[] };
export type Near = { label: string; box: Box };

/** Shortest route through links the user typed. Null when the map does not connect the rooms. */
export function route(links: SpaceLink[], from: string, to: string): SpaceLink[] | null {
  const queue: { at: string; path: SpaceLink[] }[] = [{ at: from, path: [] }], seen = new Set([from]);
  for (let n = queue.shift(); n; n = queue.shift()) {
    if (n.at === to) return n.path;
    for (const l of links) if (l.from_space === n.at && !seen.has(l.to_space)) { seen.add(l.to_space); queue.push({ at: l.to_space, path: [...n.path, l] }); }
  }
  return null;
}

const mid = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const share = (a: Box, b: Box) => (Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))) / (a.w * a.h);
/** Where a neighbour is, seen from the thing itself. Worked out from the boxes in the photo only. */
function beside(me: Box, o: Box): Phrase {
  if (share(me, o) > 0.6 || share(o, me) > 0.6) return { en: "right next to it", hi: "इसके बिल्कुल पास", hinglish: "iske bilkul paas" };
  const dx = mid(o).x - mid(me).x, dy = mid(o).y - mid(me).y;
  if (Math.abs(dx) >= Math.abs(dy)) return dx > 0 ? { en: "to its right", hi: "इसके दाईं तरफ़", hinglish: "iske right mein" } : { en: "to its left", hi: "इसके बाईं तरफ़", hinglish: "iske left mein" };
  return dy > 0 ? { en: "below it in the photo", hi: "फ़ोटो में इससे नीचे", hinglish: "photo mein isse neeche" } : { en: "above it in the photo", hi: "फ़ोटो में इससे ऊपर", hinglish: "photo mein isse upar" };
}
/** Which way to look when standing where the photo was taken. */
function facing(b: Box): Phrase {
  const { x, y } = mid(b), up = y < 0.3 ? 0 : y > 0.7 ? 2 : 1, side = x < 0.37 ? 0 : x > 0.63 ? 2 : 1;
  const en = ["to your left", "straight ahead", "to your right"][side], hi = ["अपने बाईं तरफ़", "ठीक सामने", "अपने दाईं तरफ़"][side], hg = ["apne left mein", "theek saamne", "apne right mein"][side];
  return { en: `${en}${[", towards the top of the view", "", ", low in the view"][up]}`, hi: `${hi}${[", ऊपर वाले हिस्से में", "", ", नीचे वाले हिस्से में"][up]}`, hinglish: `${hg}${[", upar wale hisse mein", "", ", neeche wale hisse mein"][up]}` };
}

/** 3 to 5 steps: way there (only from the user's own map), room, which way to look, exact spot with what lies around it. Nothing is invented. */
export function buildSteps(o: { detection: Detection; name: string; room: string; lang: Lang; links?: SpaceLink[]; from?: string | null; side?: Phrase | null; others?: Detection[]; now?: Date }): Step[] {
  const { detection: d, name, room, lang } = o, s = spokenLang(lang), me: Box = { x: d.x, y: d.y, w: d.w, h: d.h }, steps: Step[] = [];
  const add = (kind: Step["kind"], f: (l: Lang) => string, box: Box | null, near: Near[] = []) => steps.push({ kind, text: f(lang), speech: f(s), box, near });
  const path = o.from && o.from !== d.space_id ? route(o.links ?? [], o.from, d.space_id) : null;
  if (path?.length) {
    const hints = path.map((l) => l.hint.trim());
    const lines = hints.length <= 2 ? hints : [hints[0], hints.slice(1).join(". ")]; // stay within five steps
    for (const h of lines) add("path", () => h, null);
  }
  add("room", (l) => { const w = when(d.seen_at, l, o.now); return { en: `${name} was last seen in ${room}. The photo is from ${w}.`, hi: `${name} को आख़िरी बार ${room} में देखा गया था। फ़ोटो ${w} की है।`, hinglish: `${name} ko aakhri baar ${room} mein dekha gaya tha. Photo ${w} ki hai.` }[l]; }, null);
  const dir = facing(me), place = d.area && phrase(d.area, "en") ? d.area : null, side = o.side;
  add("look", (l) => ({
    en: `${side ? (side.en.endsWith("side") ? `This photo shows the ${side.en} of the room. ` : `The photo was taken looking ${side.en}. `) : ""}Stand where the photo was taken and look ${dir.en}.${place ? ` It is ${phrase(place, l)}.` : ""}`,
    hi: `${side ? `यह फ़ोटो कमरे में ${phrase(side, l)} की है। ` : ""}जहां से फ़ोटो ली थी वहां खड़े होकर ${dir.hi} देखिए।${place ? ` ${phrase(place, l)} है।` : ""}`,
    hinglish: `${side ? `Yeh photo kamre mein ${phrase(side, l)} ki hai. ` : ""}Jahan se photo li thi wahan khade hokar ${dir.hinglish} dekhiye.${place ? ` ${phrase(place, l)} hai.` : ""}`,
  })[l], d.area_box ?? me);
  // The nearest other things in the same photo. The one that the AI's own words already name comes first and is not said twice.
  const seen = new Set([d.label.toLowerCase()]), near = (o.others ?? []).filter((x) => x.id !== d.id && x.photo_id === d.photo_id && x.confidence >= 0.35)
    .sort((a, b) => Math.hypot(mid(a).x - mid(me).x, mid(a).y - mid(me).y) - Math.hypot(mid(b).x - mid(me).x, mid(b).y - mid(me).y)).filter((x) => { const k = x.label.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
  const told = (x: Detection) => !!d.spot && d.spot.en.toLowerCase().includes(x.label.toLowerCase()), first = near.filter(told).slice(0, 1);
  // Two more at most, each in another direction. A pen on a notebook adds nothing to the notebook.
  const rest: Detection[] = [];
  for (const x of near) if (rest.length < 2 && !told(x) && !near.some((y) => y !== x && share(x, y) > 0.6) && !rest.some((y) => beside(me, y).en === beside(me, x).en)) rest.push(x);
  const called = (x: Detection, l: Lang) => (l === "hi" && x.label_hi ? x.label_hi : x.label);
  add("spot", (l) => {
    const spot = phrase(d.spot, l), more = rest.map((x) => ({ en: `the ${called(x, l)} is ${beside(me, x).en}`, hi: `${called(x, l)} ${beside(me, x).hi} है`, hinglish: `${called(x, l)} ${beside(me, x).hinglish} hai` })[l]).join({ en: ", and ", hi: " और ", hinglish: " aur " }[l]);
    const end = l === "hi" ? "।" : ".", lead = spot ? { en: `It is right here, ${spot}.`, hi: `यह रहा, ${spot}।`, hinglish: `Yeh raha, ${spot}.` }[l] : { en: "It is right here, inside the ring.", hi: "यह रहा, गोल घेरे के अंदर।", hinglish: "Yeh raha, gol ghere ke andar." }[l];
    return lead + (more ? ` ${more[0].toUpperCase()}${more.slice(1)}${end}` : "");
  }, me, [...first, ...rest].map((x) => ({ label: called(x, lang), box: { x: x.x, y: x.y, w: x.w, h: x.h } })));
  return steps;
}
/** The whole way in words, for the chat. */
export const tour = (steps: Step[]) => ({ answer: steps.map((s) => s.text).join(" "), speech: steps.map((s) => s.speech).join(" ") });
