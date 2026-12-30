import type { Box, Detection, Lang, Phrase, SpaceLink } from "./types";
import { phrase, plural, spokenLang, when } from "./answers";

export type Step = { kind: "path" | "room" | "look" | "spot"; text: string; speech: string; box: Box | null };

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

const called = (x: Detection, l: Lang) => (l === "hi" && x.label_hi ? x.label_hi : x.label);
/** Other kinds of things in the same photo, nearest first. */
function neighbours(d: Detection, others: Detection[]): Detection[] {
  const far = (x: Box) => Math.hypot(mid(x).x - mid(d).x, mid(x).y - mid(d).y), seen = new Set([d.label.toLowerCase()]);
  return others.filter((x) => x.id !== d.id && x.photo_id === d.photo_id && x.confidence >= 0.35).sort((a, b) => far(a) - far(b)).filter((x) => { const k = x.label.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}
/** Two of them at most, each in another direction. What the AI's own words already name is not said twice, and a pen on a notebook adds nothing to the notebook. */
function around(d: Detection, others: Detection[]): Detection[] {
  const near = neighbours(d, others), said = `${d.spot?.en ?? ""} ${d.area?.en ?? ""}`.toLowerCase(), rest: Detection[] = [];
  for (const x of near) if (rest.length < 2 && !said.includes(x.label.toLowerCase()) && !near.some((y) => y !== x && share(x, y) > 0.6) && !rest.some((y) => beside(d, y).en === beside(d, x).en)) rest.push(x);
  return rest;
}
const list = (x: string[], l: Lang) => { const and = { en: " and ", hi: " और ", hinglish: " aur " }[l]; return x.length < 3 ? x.join(and) : `${x.slice(0, -1).join(", ")}${and}${x[x.length - 1]}`; };
/** "The plant and the lamp are to its right, and the pen is to its left." */
function tell(me: Box, things: Detection[], l: Lang): string {
  const by = new Map<string, Detection[]>(); for (const x of things) { const side = beside(me, x)[l]; by.set(side, [...(by.get(side) ?? []), x]); }
  return [...by].map(([side, xs]) => l === "en" ? `${list(xs.map((x) => `the ${x.label}`), l)} ${xs.length > 1 || plural(xs[0].label) ? "are" : "is"} ${side}` : `${list(xs.map((x) => called(x, l)), l)} ${side} ${l === "hi" ? (xs.length > 1 ? "हैं" : "है") : xs.length > 1 ? "hain" : "hai"}`).join({ en: ", and ", hi: " और ", hinglish: " aur " }[l]);
}
const both = (f: (l: Lang) => string, lang: Lang) => ({ answer: f(lang), speech: f(spokenLang(lang)) });
const big = (s: string) => `${s[0].toUpperCase()}${s.slice(1)}`;

/** The answer to "where is it?": room, surface, neighbours, part of the photo and date, in two or three sentences. */
export function whereIs(o: { detection: Detection; name: string; own: boolean; room: string; lang: Lang; side?: Phrase | null; others?: Detection[]; now?: Date }) {
  const { detection: d, room, side } = o, x = mid(d).x, part = x < 0.37 ? 0 : x > 0.63 ? 2 : 1, rest = around(d, o.others ?? []);
  return both((l) => {
    const at = [phrase(d.area, l), phrase(d.spot, l)].filter(Boolean).join(", "), more = tell(d, rest, l), w = when(d.seen_at, l, o.now), shot = side ? phrase(side, l) : "";
    if (l === "en") return `Your ${o.own ? o.name.replace(/^my\s+/i, "") : o.name.toLowerCase()} ${plural(o.name) ? "were" : "was"} last seen in ${room}${at && `, ${at}`}. ${plural(o.name) ? "They are" : "It is"} ${["on the left side", "in the middle", "on the right side"][part]} of the photo${shot && ` of the ${side!.en.endsWith("side") ? `room's ${shot}` : `view ${shot}`}`}.${more && ` ${big(more)}.`} The photo is from ${w}.`;
    if (l === "hi") return `${o.name} को आख़िरी बार ${room} में देखा गया था${at && `, ${at}`}। यह ${shot && `${shot} की `}फ़ोटो में ${["बाईं तरफ़", "बीच में", "दाईं तरफ़"][part]} है।${more && ` ${more}।`} फ़ोटो ${w} की है।`;
    return `${o.name} ko aakhri baar ${room} mein dekha gaya tha${at && `, ${at}`}. Yeh ${shot && `${shot} ki `}photo mein ${["left side", "beech mein", "right side"][part]} hai.${more && ` ${big(more)}.`} Photo ${w} ki hai.`;
  }, o.lang);
}
/** The answer to "what is beside it?", from the boxes in the photo only. */
export function besideIt(d: Detection, name: string, others: Detection[], lang: Lang) {
  const near = neighbours(d, others).filter((x) => Math.hypot(mid(x).x - mid(d).x, mid(x).y - mid(d).y) < 0.5).slice(0, 3);
  return both((l) => near.length ? { en: `Around your ${name.toLowerCase()}: ${tell(d, near, l)}.`, hi: `${name} के आसपास: ${tell(d, near, l)}।`, hinglish: `${name} ke aas-paas: ${tell(d, near, l)}.` }[l]
    : { en: `I can't see anything else close to your ${name.toLowerCase()} in that photo.`, hi: `उस फ़ोटो में ${name} के पास और कुछ नहीं दिख रहा।`, hinglish: `Us photo mein ${name} ke paas aur kuch nahi dikh raha.` }[l], lang);
}
/** The answer to "what is in the bedroom?" or "what is on the table?". Every kind once, newest first. */
export function whatIsIn(list: Detection[], where: string, lang: Lang) {
  const kinds = [...new Map([...list].reverse().map((d) => [d.label.toLowerCase(), d])).values()].reverse(), shown = kinds.slice(0, 10), more = kinds.length - shown.length;
  return both((l) => {
    const names = shown.map((d) => called(d, l)).join(", ");
    if (l === "en") return `In my photos of ${where} I can see: ${names}${more ? `, and ${more} more` : ""}. The newest photo is from ${when(kinds[0].seen_at, l)}.`;
    if (l === "hi") return `${where} की फ़ोटो में दिख रहा है: ${names}${more ? ` और ${more} चीज़ें` : ""}। सबसे नई फ़ोटो ${when(kinds[0].seen_at, l)} की है।`;
    return `${where} ki photos mein dikh raha hai: ${names}${more ? ` aur ${more} cheezein` : ""}. Sabse nayi photo ${when(kinds[0].seen_at, l)} ki hai.`;
  }, lang);
}

/** 3 to 5 steps: way there (only from the user's own map), room, which way to look, exact spot with what lies around it. Nothing is invented. */
export function buildSteps(o: { detection: Detection; name: string; room: string; lang: Lang; links?: SpaceLink[]; from?: string | null; side?: Phrase | null; others?: Detection[]; now?: Date }): Step[] {
  const { detection: d, name, room, lang } = o, s = spokenLang(lang), me: Box = { x: d.x, y: d.y, w: d.w, h: d.h }, steps: Step[] = [];
  const add = (kind: Step["kind"], f: (l: Lang) => string, box: Box | null) => steps.push({ kind, text: f(lang), speech: f(s), box });
  const path = o.from && o.from !== d.space_id ? route(o.links ?? [], o.from, d.space_id) : null;
  if (path?.length) {
    const hints = path.map((l) => l.hint.trim());
    const lines = hints.length <= 2 ? hints : [hints[0], hints.slice(1).join(". ")]; // stay within five steps
    for (const h of lines) add("path", () => h, null);
  }
  add("room", (l) => { const w = when(d.seen_at, l, o.now); return { en: `${name} ${plural(name) ? "were" : "was"} last seen in ${room}. The photo is from ${w}.`, hi: `${name} को आख़िरी बार ${room} में देखा गया था। फ़ोटो ${w} की है।`, hinglish: `${name} ko aakhri baar ${room} mein dekha gaya tha. Photo ${w} ki hai.` }[l]; }, null);
  const dir = facing(me), place = d.area && phrase(d.area, "en") ? d.area : null, side = o.side;
  add("look", (l) => ({
    en: `${side ? (side.en.endsWith("side") ? `This photo shows the ${side.en} of the room. ` : `The photo was taken looking ${side.en}. `) : ""}Stand where the photo was taken and look ${dir.en}.${place ? ` It is ${phrase(place, l)}.` : ""}`,
    hi: `${side ? `यह फ़ोटो कमरे में ${phrase(side, l)} की है। ` : ""}जहां से फ़ोटो ली थी वहां खड़े होकर ${dir.hi} देखिए।${place ? ` ${phrase(place, l)} है।` : ""}`,
    hinglish: `${side ? `Yeh photo kamre mein ${phrase(side, l)} ki hai. ` : ""}Jahan se photo li thi wahan khade hokar ${dir.hinglish} dekhiye.${place ? ` ${phrase(place, l)} hai.` : ""}`,
  })[l], d.area_box ?? me);
  const rest = around(d, o.others ?? []);
  add("spot", (l) => {
    const spot = phrase(d.spot, l), more = tell(me, rest, l);
    const end = l === "hi" ? "।" : ".", lead = spot ? { en: `It is right here, ${spot}.`, hi: `यह रहा, ${spot}।`, hinglish: `Yeh raha, ${spot}.` }[l] : { en: "It is right here, inside the box in the photo.", hi: "यह रहा, फ़ोटो में बॉक्स के अंदर।", hinglish: "Yeh raha, photo mein box ke andar." }[l];
    return lead + (more ? ` ${more[0].toUpperCase()}${more.slice(1)}${end}` : "");
  }, me);
  return steps;
}
