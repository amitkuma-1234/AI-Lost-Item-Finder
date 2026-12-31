import { roman } from "./roman";
import type { Detection, Lang, Phrase } from "./types";

const TZ = "Asia/Kolkata";
export const phrase = (p: Phrase | null | undefined, lang: Lang) => (p ? (p[lang] || p.hinglish || p.en || "").trim() : "");
/** Hindi voices read Devanagari properly and Latin-script Hindi badly, so Hinglish is spoken from the Hindi text. */
export const spokenLang = (lang: Lang): Lang => (lang === "hinglish" ? "hi" : lang);

export function when(iso: string, lang: Lang, now = new Date(), tz = TZ): string {
  const d = new Date(iso), day = (x: Date) => x.toLocaleDateString("en-CA", { timeZone: tz });
  const days = Math.round((Date.parse(day(now)) - Date.parse(day(d))) / 864e5);
  const loc = lang === "hi" ? "hi-IN" : "en-IN";
  const time = d.toLocaleTimeString(loc, { timeZone: tz, hour: "numeric", minute: "2-digit" });
  const date = d.toLocaleDateString(loc, { timeZone: tz, day: "numeric", month: "long", ...(day(d).slice(0, 4) !== day(now).slice(0, 4) && { year: "numeric" }) });
  const rel = days === 0 ? { en: "today", hi: "आज", hinglish: "aaj" }[lang] : days === 1 ? { en: "yesterday", hi: "कल", hinglish: "kal" }[lang] : date;
  return `${rel}, ${time}`;
}

/** Surface, then neighbours. The AI sometimes gives the same words for both, which are said once. */
export const placeOf = (d: Pick<Detection, "area" | "spot">, lang: Lang) => { const area = phrase(d.area, lang), spot = phrase(d.spot, lang); return [area, spot.toLowerCase() === area.toLowerCase() ? "" : spot].filter(Boolean); };
/** "Headphones" and "keys" take "are", "glass" and "bus" do not. */
export const plural = (name: string) => /[^su]s$/i.test(name.trim());
export type Said = { answer: string; speech: string };
/** Written answers use English letters only, also for names and words the user gave in Hindi script. Hindi is spoken from Hindi script. */
export const both = (f: (l: Lang) => string, lang: Lang): Said => { const a = roman(f(lang)), s = spokenLang(lang); return { answer: a.charAt(0).toUpperCase() + a.slice(1), speech: s === "en" ? roman(f(s)) : f(s) }; };

export function describe(d: Detection, name: string, room: string, lang: Lang, now?: Date, side?: Phrase | null): Said {
  return both((l) => {
    const place = [phrase(side ?? null, l), ...placeOf(d, l)].filter(Boolean).join(", "), w = when(d.seen_at, l, now);
    if (l === "en") return `${name} ${plural(name) ? "were" : "was"} last seen in ${room}${place && `: ${place}`}. Photo from ${w}.`;
    if (l === "hi") return `${name} को आख़िरी बार ${room} में देखा गया${place && `: ${place}`}। फ़ोटो: ${w}।`;
    return `${name} ko aakhri baar ${room} mein dekha gaya${place && `: ${place}`}. Photo: ${w}.`;
  }, lang);
}
export const many = (n: number, lang: Lang) => both((l) => ({ en: `I found ${n} matches. Newest first. Which one is yours?`, hi: `${n} चीज़ें मिलीं। सबसे नई पहले है। आपकी कौन सी है?`, hinglish: `${n} cheezein mili. Sabse nayi pehle hai. Aapki kaunsi hai?` })[l], lang);
export const missing = (what: string, stale: string | null, lang: Lang) => both((l) => ({
  en: `I can't see ${what} in any photo yet.${stale ? ` Try a new photo of ${stale}.` : " Add photos of the places you usually keep it."}`,
  hi: `${what} को अभी किसी फ़ोटो में नहीं देखा गया।${stale ? ` ${stale} की एक नई फ़ोटो लीजिए।` : " जहां आप इसे रखते हैं, वहां की फ़ोटो जोड़िए।"}`,
  hinglish: `${what} ko abhi kisi photo mein nahi dekha gaya.${stale ? ` ${stale} ki ek nayi photo lijiye.` : " Jahan aap ise rakhte hain, wahan ki photo add kijiye."}`,
})[l], lang);
/** Not seen so far, but some photos were never checked, so nothing is certain. */
export const unchecked = (what: string, n: number, lang: Lang) => both((l) => ({
  en: `I can't see ${what} in the photos I have checked, but ${n === 1 ? "1 photo is" : `${n} photos are`} not checked yet.`,
  hi: `जांची हुई फ़ोटो में ${what} को नहीं देखा गया, लेकिन ${n} फ़ोटो की जांच अभी बाकी है।`,
  hinglish: `Check ki hui photos mein ${what} ko nahi dekha gaya, lekin ${n} photo ki jaanch abhi baaki hai.`,
})[l], lang);
/** Not in the chosen place, but seen somewhere else. */
export const elsewhere = (what: string, place: string, lang: Lang) => both((l) => ({
  en: `I can't see ${what} in ${place}, but I saw it somewhere else.`, hi: `${what} को ${place} में नहीं देखा गया, लेकिन दूसरी जगह देखा गया है।`, hinglish: `${what} ko ${place} mein nahi dekha gaya, lekin doosri jagah dekha gaya hai.`,
})[l], lang);
export const say = (key: keyof typeof LINES, lang: Lang) => both((l) => LINES[key][l], lang);
/** "How many are there?": the number, where they are, and what the number rests on. */
export function counted(o: { name: Phrase; things: { where: Phrase; sure: boolean; hidden: boolean }[]; room: string; photos: number; seenAt: string; lang: Lang; now?: Date }): Said {
  const sure = o.things.filter((t) => t.sure), maybe = o.things.length - sure.length, n = sure.length, hidden = sure.filter((t) => t.hidden).length;
  return both((l) => {
    const name = phrase(o.name, l), by = new Map<string, number>(), w = when(o.seenAt, l, o.now);
    for (const t of sure) { const at = phrase(t.where, l); if (at) by.set(at, (by.get(at) ?? 0) + 1); }
    const list = [...by].map(([at, k]) => (by.size > 1 ? `${k} ${at}` : at)).join(", "), more = o.photos > 1;
    if (l === "hi") return `${n ? `${o.room} में गिनती: ${n} ${name}${list && ` (${list})`}।` : `${o.room} की फ़ोटो में पक्के तौर पर ${name} नहीं दिखे।`}${hidden ? ` इनमें से ${hidden} आधे छिपे हैं।` : ""}${maybe ? ` ${maybe} और हो सकते हैं, पर पक्का नहीं, इसलिए गिनती अंदाज़न है।` : ""} यह ${more ? `${o.photos} फ़ोटो` : "फ़ोटो"} से गिना है (${w})। जो छिपा है वह इसमें नहीं है।`;
    if (l === "hinglish") return `${n ? `${o.room} mein ginti: ${n} ${name}${list && ` (${list})`}.` : `${o.room} ki photo mein pakke taur par ${name} nahi dikhe.`}${hidden ? ` Inme se ${hidden} aadhe chhupe hain.` : ""}${maybe ? ` ${maybe} aur ho sakte hain, par pakka nahi, isliye ginti andazan hai.` : ""} Yeh ${more ? `${o.photos} photos` : "photo"} se gina hai (${w}). Jo chhupa hai woh isme nahi hai.`;
    return `${n ? `I can see ${n} ${n === 1 ? name.replace(/([^s])s$/, "$1") : name} in ${o.room}${list && `: ${list}`}.` : `I can't clearly see any ${name} in ${o.room}.`}${hidden ? ` ${hidden} of them ${hidden === 1 ? "is" : "are"} partly hidden.` : ""}${maybe ? ` There may be ${maybe} more, but I can't be sure, so the count is approximate.` : ""} This is from ${more ? `${o.photos} photos` : "the photo"}, ${w}. Anything out of sight is not counted.`;
  }, o.lang);
}
/** Said before a result that was found by description, because it is a guess. */
export const guess = (name: string | null, found: Pick<Detection, "label" | "label_hi" | "area" | "spot">[], lang: Lang) => both((l) => { const n = found.length, list = found.slice(0, 4).map((d) => [l === "hi" && d.label_hi ? d.label_hi : d.label, placeOf(d, l)[0]].filter(Boolean).join(" ")).join("; "); return (name
  ? { en: `From your description, I think it is the ${name.toLowerCase()}.`, hi: `आपके बताने से लगता है कि यह ${name} है।`, hinglish: `Aapke batane se lagta hai ki yeh ${name.toLowerCase()} hai.` }
  : { en: `I can see ${n} possible matches: ${list}. Which one do you mean?`, hi: `${n} चीज़ें मेल खाती हैं: ${list}। आपका मतलब किससे है?`, hinglish: `${n} cheezein match karti hain: ${list}. Aapka matlab kis se hai?` })[l]; }, lang);
const LINES = {
  nofit: { en: "I can't see anything in the photos that fits what you said. Tell me one more detail, like its colour or what it is used for.", hi: "फ़ोटो में ऐसी कोई चीज़ नहीं दिखी। एक और बात बताइए, जैसे रंग या वह किस काम आती है।", hinglish: "Photos mein aisi koi cheez nahi dikhi. Ek aur baat bataiye, jaise rang ya woh kis kaam aati hai." },
  empty: { en: "Tell me what you are looking for.", hi: "बताइए, क्या ढूंढना है?", hinglish: "Bataiye, kya dhoondhna hai?" },
  noPhotos: { en: "There are no photos to search yet. Add one from Places.", hi: "अभी कोई फ़ोटो नहीं है। Places में जाकर एक फ़ोटो जोड़िए।", hinglish: "Abhi koi photo nahi hai. Places mein jaakar ek photo add kijiye." },
  found: { en: "Great! Glad you found it.", hi: "बहुत बढ़िया! आपकी चीज़ मिल गई।", hinglish: "Bahut badhiya! Aapki cheez mil gayi." },
  noOlder: { en: "I have no older place for it. Please take a new photo.", hi: "इसकी कोई पुरानी जगह नहीं है। एक नई फ़ोटो लीजिए।", hinglish: "Iski koi purani jagah nahi hai. Ek nayi photo lijiye." },
  older: { en: "Here is where it was seen before that.", hi: "उससे पहले इसे यहां देखा गया था।", hinglish: "Usse pehle ise yahan dekha gaya tha." },
  first: { en: "Search for something first.", hi: "पहले कोई चीज़ ढूंढिए।", hinglish: "Pehle koi cheez dhoondhiye." },
  busy: { en: "The AI is busy right now. Ask me again in a minute.", hi: "AI अभी व्यस्त है। एक मिनट बाद फिर पूछिए।", hinglish: "AI abhi busy hai. Ek minute baad phir poochhiye." },
  limit: { en: "The AI has reached its limit for today, so I can't look closer. Ask me again in a while.", hi: "AI की आज की सीमा पूरी हो गई है, इसलिए मैं अभी ध्यान से नहीं देख सकता। थोड़ी देर बाद फिर पूछिए।", hinglish: "AI ki aaj ki limit poori ho gayi hai, isliye main abhi dhyan se nahi dekh sakta. Thodi der baad phir poochhiye." },
  unseen: { en: "I can't tell that from my photos.", hi: "यह मेरी फ़ोटो से पता नहीं चलता।", hinglish: "Yeh meri photos se pata nahi chalta." },
  named: { en: "Saved. I will remember it.", hi: "सेव हो गया। याद रहेगा।", hinglish: "Save ho gaya. Yaad rahega." },
  pick: { en: "Tap the photo of the one you mean, then tell me its name.", hi: "जो आपकी है उस फ़ोटो को चुनिए, फिर नाम बताइए।", hinglish: "Jo aapki hai uski photo chuniye, phir naam bataiye." },
} satisfies Record<string, Phrase>;
