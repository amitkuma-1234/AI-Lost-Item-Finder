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
type Said = { answer: string; speech: string };
const both = (f: (l: Lang) => string, lang: Lang): Said => ({ answer: f(lang), speech: f(spokenLang(lang)) });

export function describe(d: Detection, name: string, room: string, lang: Lang, now?: Date, side?: Phrase | null): Said {
  return both((l) => {
    const place = [phrase(side ?? null, l), ...placeOf(d, l)].filter(Boolean).join(", "), w = when(d.seen_at, l, now);
    if (l === "en") return `${name} ${plural(name) ? "were" : "was"} last seen in ${room}${place && `: ${place}`}. Photo from ${w}.`;
    if (l === "hi") return `${name} को आख़िरी बार ${room} में देखा गया${place && `: ${place}`}। फ़ोटो: ${w}।`;
    return `${name} last seen: ${room} mein${place && `, ${place}`}. Photo: ${w}.`;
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
const LINES = {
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
