import "server-only";
import { iou, toBox } from "../boxes";
import type { Box, Phrase } from "../types";
import type { Found } from "./index";
import type { Named } from "./groq";
import { AiError, type Img } from "./provider";

// A fixed list, because this model only looks for what it is told. label | Hindi | other everyday names | extra
// wordings to look for: the model is much surer of "thermos flask" than of "bottle".
const THINGS = `
key|चाबी|chaabi,keys,key ring,keyring,keychain
wallet|बटुआ|batua,purse,पर्स
eyeglasses|चश्मा|chashma,glasses,specs
sunglasses|धूप का चश्मा|chashma,glasses
mobile phone|फ़ोन|phone,mobile,smartphone,मोबाइल|smartphone
laptop|लैपटॉप|computer
tablet|टैबलेट|ipad,tab|ipad
computer mouse|माउस|mouse
keyboard|कीबोर्ड|keyboard
charger|चार्जर|adapter
cable|केबल|wire,taar,तार
power bank|पावर बैंक|powerbank
remote control|रिमोट|remote
headphones|हेडफ़ोन|headphone,earphones
earbuds|ईयरबड|earphones,airpods
camera|कैमरा|dslr,kaimra
speaker|स्पीकर|speaker
wristwatch|घड़ी|watch,ghadi,smartwatch|smartwatch
book|किताब|kitab,textbook|textbook,hardcover book
notebook|कॉपी|diary,copy,डायरी|spiral notebook
pen|पेन|kalam,कलम
pencil|पेंसिल|pencil
scissors|कैंची|kainchi
document|काग़ज़|paper,kagaz,file
passport|पासपोर्ट|passport
credit card|कार्ड|card
backpack|बैग|bag,basta,बस्ता
handbag|हैंडबैग|bag,purse,बैग
suitcase|सूटकेस|bag,attachi
bottle|बोतल|botal,flask,thermos|water bottle,thermos flask,metal bottle
cup|कप|mug,मग|coffee mug
glass|गिलास|gilas
plate|प्लेट|thali,थाली
bowl|कटोरी|katori,bowl
spoon|चम्मच|chammach
fork|कांटा|fork
knife|चाकू|chaku
umbrella|छाता|chhata,छतरी
shoe|जूता|shoes,joote,sneakers,जूते
slipper|चप्पल|slippers,chappal,sandal
hat|टोपी|cap,topi
belt|बेल्ट|belt
jacket|जैकेट|coat,jacket
shirt|शर्ट|kapde,clothes,कपड़े
towel|तौलिया|tauliya
helmet|हेलमेट|helmet
basketball|बास्केटबॉल|ball,gend,गेंद,बॉल
football|फ़ुटबॉल|ball,gend,गेंद,बॉल
cricket ball|क्रिकेट बॉल|ball,gend,गेंद,बॉल
ball|गेंद|gend,बॉल
cricket bat|बल्ला|balla,bat
game controller|गेम कंट्रोलर|controller,joystick,gamepad
rubik's cube|रूबिक क्यूब|cube,rubik,puzzle,toy,khilona,खिलौना|toy cube
toy|खिलौना|khilona
medicine|दवाई|dawai,pills,दवा
comb|कंघी|kanghi,hairbrush
toothbrush|टूथब्रश|brush
flashlight|टॉर्च|torch
hammer|हथौड़ा|hathoda
screwdriver|पेचकस|pechkas
lock|ताला|tala
ring|अंगूठी|anguthi
necklace|हार|haar,chain
potted plant|गमला|plant,gamla,paudha,पौधा
clock|दीवार घड़ी|ghadi,घड़ी`.trim().split("\n").map((l) => { const [label, hi, more, extra] = l.split("|"); return { label, hi, more: more.split(","), ask: [label, ...(extra?.split(",") ?? [])] }; });
type Thing = (typeof THINGS)[number] & { look?: string; seen?: boolean; where?: Phrase | null };
const BY = new Map<string, Thing>(THINGS.flatMap((t) => t.ask.map((a) => [a, t])));
/** What to look for: the fixed list, plus whatever a second AI saw in this photo. */
function wanted(named: Named[]): Map<string, Thing> {
  const by = new Map(BY);
  for (const n of named) {
    const old = by.get(n.name) ?? THINGS.find((t) => t.more.includes(n.name));
    const t: Thing = old ? { ...old, more: [...new Set([...old.more, n.name, ...n.also])] } : { label: n.name, hi: n.hindi, more: n.also, ask: [n.name] };
    for (const a of new Set([...t.ask, n.name])) by.set(a, { ...t, look: n.look, where: n.where, seen: true });
  }
  return by;
}
export type Raw = { label: string; score: number; box: number[]; placed?: boolean };
const SEEN = 0.1, ALONE = 0.35; // a second AI saw it; it named other things but not this
const CLEAR = 0.4; // below this the first model sometimes pointed at the wrong thing, such as a packet for a phone
const SURE = 0.25, LOW: Record<string, number> = { book: 0.15, belt: 0.6 }; // below this it is wrong too often to show; it is always unsure about books and takes straps for belts

async function ask<T>(img: Img, what: object): Promise<T[]> {
  try {
    const res = await fetch(process.env.LOCAL_DETECTOR_URL || "http://127.0.0.1:4020", { method: "POST", signal: AbortSignal.timeout(110_000), body: JSON.stringify({ image: img.data.toString("base64"), ...what }) });
    if (!res.ok) throw new Error(`detector ${res.status}`);
    return ((await res.json()) as { found: T[] }).found;
  } catch (e) { throw new AiError("busy", e instanceof Error ? e.message : undefined); }
}

const look = (img: Img, labels: string[], threshold: number) => ask<Raw>(img, { labels, threshold });

/** Share of a that lies inside b. */
const inside = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) / (a.w * a.h);
const mid = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
/** Where a thing is compared with its nearest neighbour. Worked out from the boxes only, so nothing is made up. */
export function spotOf(me: Box, others: { box: Box; label: string; hi?: string }[]): Phrase | null {
  const a = mid(me);
  const near = others.map((o) => { const c = mid(o.box); return { ...o, dx: a.x - c.x, dy: a.y - c.y }; }).sort((p, q) => Math.hypot(p.dx, p.dy) - Math.hypot(q.dx, q.dy))[0];
  if (!near) return null;
  const hi = near.hi || BY.get(near.label)?.hi || near.label;
  if (Math.abs(near.dx) < Math.abs(near.dy)) {
    if (Math.hypot(near.dx, near.dy) > 0.3) return near.dy > 0 ? { en: `below the ${near.label} in the photo`, hi: `फ़ोटो में ${hi} से नीचे`, hinglish: `photo mein ${near.label} se neeche` } : { en: `above the ${near.label} in the photo`, hi: `फ़ोटो में ${hi} से ऊपर`, hinglish: `photo mein ${near.label} se upar` };
    return { en: `near the ${near.label}`, hi: `${hi} के पास`, hinglish: `${near.label} ke paas` };
  }
  return near.dx < 0 ? { en: `left of the ${near.label}`, hi: `${hi} के बाईं तरफ़`, hinglish: `${near.label} ke left mein` } : { en: `right of the ${near.label}`, hi: `${hi} के दाईं तरफ़`, hinglish: `${near.label} ke right mein` };
}

/** One entry per object: of several names for the same spot, the likeliest stays. What Florence-2 placed may lie on something else, like keys on glasses. */
function choose(raw: Raw[], by: Map<string, Thing>, named: Named[]) {
  const kept: { label: string; score: number; box: Box; t: Thing; placed?: boolean }[] = [];
  const rank = (r: Raw) => r.score + (by.get(r.label)?.seen ? 0.3 : 0);
  for (const r of [...raw].sort((a, b) => rank(b) - rank(a))) {
    const box = toBox(r.box[0], r.box[1], r.box[2], r.box[3], 1, 1), t = by.get(r.label);
    if (!box || !t) continue;
    const label = t.label, least = t.seen ? SEEN : named.length ? Math.max(ALONE, LOW[label] ?? 0) : LOW[label] ?? SURE;
    if (r.score < least || kept.some((k) => (iou(k.box, box) > 0.5 && !(r.placed && k.label !== label)) || ((k.label === label || (k.label === "laptop" && label === "keyboard")) && inside(box, k.box) > 0.7))) continue;
    // The best box of a kind may be faint. More of the same kind have to be about as clear, or they are nearly always mistakes.
    const best = kept.find((k) => k.label === label);
    if (best && r.score < Math.max(SURE, best.score * 0.6)) continue;
    kept.push({ label, score: r.score, box, t, placed: r.placed });
  }
  return kept.slice(0, 40);
}
export function tidy(raw: Raw[], named: Named[] = []): Found[] {
  const kept = choose(raw, wanted(named), named);
  return kept.map((k) => ({
    ...k.box, label: k.label, label_hi: k.t.hi, synonyms: k.t.more.slice(0, 10), appearance: k.t.look ?? "", area_box: null,
    // The second AI describes each kind once. With two of a kind nobody knows which one it meant.
    area: kept.filter((o) => o.label === k.label).length === 1 ? k.t.where ?? null : null,
    // Two of the same kind side by side do not help to tell them apart, so only other kinds are landmarks.
    spot: spotOf(k.box, kept.filter((o) => o.label !== k.label).map((o) => ({ box: o.box, label: o.label, hi: o.t.hi }))),
    confidence: Math.min(1, k.t.seen ? Math.max(k.score, 0.6) : k.score), // two AIs agree
  }));
}

/** Things the second AI saw and the first model found only faintly. Without any trace the name may be a mistake, and Florence-2 would point at something else. */
export function unsure(raw: Raw[], named: Named[]): string[] {
  const by = wanted(named), kept = choose(raw, by, named), of = (n: string) => by.get(n)!.label;
  return named.map((n) => n.name).filter((n) => raw.some((r) => by.get(r.label)?.label === of(n)) && !kept.some((k) => k.label === of(n) && k.score >= CLEAR)).slice(0, 8);
}
/** Joins Florence-2's boxes with the first model's. If both point at different places, nobody knows, so the thing is left out rather than shown in a wrong place. */
export function placed(raw: Raw[], boxes: Omit<Raw, "score">[], named: Named[]): Raw[] {
  const by = wanted(named), of = (r: { label: string }) => by.get(r.label)?.label, as = ({ box: b }: { box: number[] }): Box => ({ x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] });
  const agreed = boxes.filter((b) => { const f = as(b); return f.w * f.h < 0.7 && raw.some((r) => of(r) === of(b) && (iou(as(r), f) > 0.3 || inside(as(r), f) > 0.7)); });
  const lost = new Set(boxes.filter((b) => !agreed.includes(b)).map(of)); agreed.forEach((b) => lost.delete(of(b)));
  return [...raw.filter((r) => !lost.has(of(r))), ...agreed.map((b) => ({ ...b, score: CLEAR, placed: true }))];
}

export async function localDetect(img: Img, named: Named[] = []): Promise<Found[]> {
  const raw = await look(img, [...wanted(named).keys()], named.length ? SEEN : Math.min(SURE, ...Object.values(LOW))), names = unsure(raw, named);
  // Florence-2 is an extra: without it, or if it fails, the first model's boxes stay.
  const boxes = names.length ? await ask<Omit<Raw, "score">>(img, { names }).catch(() => []) : [];
  return tidy(placed(raw, boxes, named), named);
}
/** Finds one thing that the second AI has just seen. Nothing if this detector finds no trace of it. */
export const localSeek = async (img: Img, n: Named): Promise<Found[]> => (await localDetect(img, [n])).filter((f) => f.label === n.name || f.synonyms.includes(n.name));
export async function localLocate(img: Img, label: string): Promise<Box | null> {
  const best = (await look(img, BY.get(label.toLowerCase())?.ask ?? [label.toLowerCase()], SURE)).sort((a, b) => b.score - a.score)[0];
  return best ? toBox(best.box[0], best.box[1], best.box[2], best.box[3], 1, 1) : null;
}
