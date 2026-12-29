import "server-only";
import { iou, toBox } from "../boxes";
import type { Box, Phrase } from "../types";
import type { Found } from "./index";
import { AiError, type Img } from "./provider";

// A fixed list, because this model only looks for what it is told. label | Hindi | other everyday names | extra
// wordings to look for: the model is much surer of "thermos flask" than of "bottle".
const THINGS = `
key|चाबी|chaabi,keys
wallet|बटुआ|batua,purse,पर्स
eyeglasses|चश्मा|chashma,glasses,specs
sunglasses|धूप का चश्मा|chashma,glasses
mobile phone|फ़ोन|phone,mobile,smartphone,मोबाइल|smartphone
laptop|लैपटॉप|computer
tablet|टैबलेट|ipad,tab,tablet computer|ipad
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
medicine|दवाई|dawai,tablets,दवा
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
const BY = new Map(THINGS.flatMap((t) => t.ask.map((a) => [a, t])));
export type Raw = { label: string; score: number; box: number[] };
const SURE = 0.2, LOW: Record<string, number> = { book: 0.15, belt: 0.5 }; // below this it is wrong too often to show; it is always unsure about books and takes straps for belts

async function look(img: Img, labels: string[], threshold: number): Promise<Raw[]> {
  try {
    const res = await fetch(process.env.LOCAL_DETECTOR_URL || "http://127.0.0.1:4020", { method: "POST", signal: AbortSignal.timeout(110_000), body: JSON.stringify({ image: img.data.toString("base64"), labels, threshold }) });
    if (!res.ok) throw new Error(`detector ${res.status}`);
    return ((await res.json()) as { found: Raw[] }).found;
  } catch (e) { throw new AiError("busy", e instanceof Error ? e.message : undefined); }
}

/** Share of a that lies inside b. */
const inside = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) / (a.w * a.h);
const mid = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
/** Where a thing is compared with its nearest neighbour. Worked out from the boxes only, so nothing is made up. */
export function spotOf(me: Box, others: { box: Box; label: string }[]): Phrase | null {
  const a = mid(me);
  const near = others.map((o) => { const c = mid(o.box); return { ...o, dx: a.x - c.x, dy: a.y - c.y }; }).sort((p, q) => Math.hypot(p.dx, p.dy) - Math.hypot(q.dx, q.dy))[0];
  if (!near) return null;
  const hi = BY.get(near.label)?.hi ?? near.label;
  if (Math.abs(near.dx) < Math.abs(near.dy)) {
    if (Math.hypot(near.dx, near.dy) > 0.3) return near.dy > 0 ? { en: `below the ${near.label} in the photo`, hi: `फ़ोटो में ${hi} से नीचे`, hinglish: `photo mein ${near.label} se neeche` } : { en: `above the ${near.label} in the photo`, hi: `फ़ोटो में ${hi} से ऊपर`, hinglish: `photo mein ${near.label} se upar` };
    return { en: `near the ${near.label}`, hi: `${hi} के पास`, hinglish: `${near.label} ke paas` };
  }
  return near.dx < 0 ? { en: `left of the ${near.label}`, hi: `${hi} के बाईं तरफ़`, hinglish: `${near.label} ke left mein` } : { en: `right of the ${near.label}`, hi: `${hi} के दाईं तरफ़`, hinglish: `${near.label} ke right mein` };
}

/** One entry per object: of several names for the same spot, the likeliest stays. */
export function tidy(raw: Raw[]): Found[] {
  const kept: { label: string; score: number; box: Box }[] = [];
  for (const r of [...raw].sort((a, b) => b.score - a.score)) {
    const box = toBox(r.box[0], r.box[1], r.box[2], r.box[3], 1, 1), label = BY.get(r.label)?.label;
    if (!box || !label || r.score < (LOW[label] ?? SURE) || kept.some((k) => iou(k.box, box) > 0.5 || ((k.label === label || (k.label === "laptop" && label === "keyboard")) && inside(box, k.box) > 0.7))) continue;
    kept.push({ label, score: r.score, box });
  }
  return kept.slice(0, 40).map((k) => {
    const t = BY.get(k.label)!;
    // Two of the same kind side by side do not help to tell them apart, so only other kinds are landmarks.
    return { ...k.box, label: k.label, label_hi: t.hi, synonyms: t.more, appearance: "", area: null, area_box: null, spot: spotOf(k.box, kept.filter((o) => o.label !== k.label)), confidence: Math.min(1, k.score) };
  });
}

export const localDetect = async (img: Img) => tidy(await look(img, [...BY.keys()], Math.min(SURE, ...Object.values(LOW))));
export async function localLocate(img: Img, label: string): Promise<Box | null> {
  const best = (await look(img, BY.get(label.toLowerCase())?.ask ?? [label.toLowerCase()], SURE)).sort((a, b) => b.score - a.score)[0];
  return best ? toBox(best.box[0], best.box[1], best.box[2], best.box[3], 1, 1) : null;
}
