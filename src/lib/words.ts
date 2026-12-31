import type { Lang, LangSetting, Written } from "./types";

/** Folds common Hinglish spellings together: chaabi, chabhi and chabi all become "chabi". */
export function fold(word: string): string {
  const w = word.normalize("NFC").toLowerCase().replace(/़/g, "").replace(/ँ/g, "ं");
  if (/[ऀ-ॿ]/.test(w)) return w;
  return w.replace(/ee/g, "i").replace(/oo/g, "u").replace(/([kgcjtdpb])h/g, (m, c: string) => (c === "c" ? m : c)).replace(/(.)\1+/g, "$1");
}

// Each row is one kind of thing. Words saved with a detection extend this list at search time.
const ROWS = `
key|keys|chabi|chaabi|chabhi|chavi|chaavi|chabiyan|चाबी|चाभी|चाबियां|कुंजी|की-key
wallet|purse|batua|batwa|बटुआ|पर्स|वॉलेट
glasses|eyeglasses|spectacles|specs|chashma|chasma|sunglasses|चश्मा|ऐनक
phone|mobile|smartphone|cellphone|fon|फोन|फ़ोन|मोबाइल
charger|adapter|adaptor|चार्जर
cable|wire|taar|cord|केबल|तार
remote|rimot|रिमोट
book|books|kitab|kitaab|pustak|novel|किताब|पुस्तक|बुक
notebook|copy|kopi|diary|कॉपी|डायरी|नोटबुक
laptop|computer|लैपटॉप
watch|ghadi|gadi-watch|wristwatch|घड़ी
bag|backpack|basta|jhola|thaila|handbag|बैग|थैला|बस्ता
bottle|botal|flask|बोतल
umbrella|chata|chhata|chhatri|छाता|छतरी
shoe|shoes|juta|joota|jute|joote|sneakers|जूता|जूते
slippers|slipper|chappal|sandals|sandal|चप्पल
card|cards|id|aadhaar|aadhar|adhar|license|licence|passport|कार्ड|आधार|पासपोर्ट
paper|papers|document|documents|kagaz|kaagaz|file|कागज|दस्तावेज|फाइल
pen|kalam|pencil|पेन|कलम
scissors|scissor|kainchi|kenchi|कैंची
medicine|medicines|dawai|dawa|pills|दवाई|दवा
cup|mug|pyala|कप|मग|प्याला
glass|tumbler|गिलास
spoon|chamach|chammach|चम्मच
knife|chaku|chaaku|chhuri|चाकू|छुरी
plate|thali|थाली|प्लेट
earphones|earphone|earbuds|headphones|headphone|airpods|ईयरफोन|हेडफोन
comb|kangha|kanghi|hairbrush|कंघा|कंघी
towel|tauliya|तौलिया
clothes|kapde|kapda|shirt|कपड़े|शर्ट
ring|anguthi|अंगूठी
helmet|हेलमेट
toy|toys|khilona|khilauna|खिलौना
torch|flashlight|टॉर्च
lock|tala|taala|ताला
money|cash|paisa|paise|पैसे
car|gadi|gaadi|गाड़ी|कार
bike|motorcycle|scooter|scooty|बाइक|स्कूटर
house|home|ghar|घर
office|daftar|ऑफिस|आफिस|दफ्तर
door|darwaza|दरवाजा|दरवाज़ा
black|kala|kali|काला|काली
red|lal|laal|लाल
blue|nila|nili|नीला|नीली
stove|chulha|chulhe|chula|चूल्हा|चूल्हे|स्टोव
spice|spices|masala|masale|मसाला|मसाले
rack|रैक|raik
bathrum|bathroom|बाथरूम|बाथरुम|गुसलखाना
bedrum|bedroom|बेडरूम|बेडरुम|शयनकक्ष
kitchen|rasoi|किचन|रसोई
storerum|storeroom|स्टोररूम
balcony|बालकनी
garage|गैराज
hal|hall|हॉल|हाल
white|safed|सफेद
green|hara|hari|हरा|हरी`.trim().split("\n");
const CONCEPT = new Map<string, string>();
for (const row of ROWS) { const w = row.split("|"); for (const x of w) if (!x.includes("-")) CONCEPT.set(fold(x), w[0]); }

export function concept(word: string): string {
  const f = fold(word);
  return CONCEPT.get(f) ?? (f.length > 3 && f.endsWith("s") ? CONCEPT.get(f.slice(0, -1)) ?? f.slice(0, -1) : f);
}

const STOP = new Set(`aur or and और not the a an my mine our your of in on at is are was where what which find search look looking show tell me please can you i for to did see seen last put kept keep have has it its this that and do does any lost
mera meri mere hamara hamari apna apni apne ka ki ke ko se mein me main par pe hai he hain ho tha ti thi the kahan kaha kahaan kidar kidhar kis kon kaun konsi kaunsi kya dhundo dhoondo dhundho dhundna dhoondh dhund raka rakha raki rakhi rakhe rake diya di gaya gayi gai batao bata btao dikhao dika dikha do de mil nahi nahin rahi raha rahe rha rhi wala wali wale yeh ye woh vo wo yahan wahan hey hello blifark ai zara jara kho koi
मेरा मेरी मेरे मेरें हमारा हमारी अपना अपनी का के को से में मे पर है हैं हो था थी थे कहां कहा किधर किस कौन कौनसी क्या ढूंढो ढूंढना ढूंढ रखा रखी रखे दिया दी गया गई गयी बताओ बता दिखाओ दिखा दो मिल नहीं रही रहा रहे वाला वाली वाले यह ये वह वो यहां वहां जरा खो कोई की`.split(/\s+/).map(fold));

export const words = (text: string) => text.normalize("NFC").match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];

/** The meaningful words of a request, as concepts. The last one is usually the thing itself. */
export function contentWords(text: string): string[] {
  // Speech recognition writes "key" as "की", so "कार की की" means "car's key".
  const t = text.replace(/(^|\s)की\s+की(?=\s|$)/g, "$1key").replace(/(^|\s)कार\s+key/g, "$1कार key");
  return words(t).filter((w) => !STOP.has(fold(w))).map(concept);
}

const HINGLISH = /\b(hai|hain|kahan|kahaan|kaha|kidhar|mer[aei]|apn[aei]|mein|nahi|nahin|kya|kitn[aei]|kaun\w*|konsa|dikha\w*|bata\w*|dhoo?nd\w*|dhund\w*|yeh|woh|usk[aeio]|isk[aeio]|aage|phir|gay[aei]|karo|chalo|rakh[aei]|rah[aei]|thi|wal[aei]|aur|kuch|koi|neeche|andar|paas|mil|ki|ka|ke|ghar|chahiye|karn[aei])\b/i;
/** How an answer is written. Hindi always comes in English letters, never in Hindi script. */
export const written = (lang: Lang): Written => (lang === "en" ? "en" : "hinglish");
/** English is answered in English, Hindi and Hinglish in Hindi, unless the user chose a language. */
export function detectLang(text: string, setting: LangSetting = "auto", previous: Lang = "en"): Written {
  if (setting !== "auto") return written(setting);
  if (/[ऀ-ॿ]/.test(text) || HINGLISH.test(text)) return "hinglish"; // also when it is a short reply
  return words(text).length >= 3 ? "en" : written(previous);
}

export type Intent =
  | { type: "find"; words: string[] } | { type: "name"; name: string }
  /** What is around a thing, what is in a room or on a table, other questions about a thing, and how many there are. */
  | { type: "around" | "list" | "about" | "count"; words: string[] }
  | { type: "next" | "repeat" | "found" | "not_there" | "guide" | "more" | "leaving" | "empty" };

const has = (t: string, re: RegExp) => re.test(t);
const FILL = new Set("chalu chala switched turned off चालू anything any koi under underneath below behind neeche niche peeche piche कोई नीचे पीछे kitna kitne kitni kitney kitane many much number count total hain kaisa kaise kaisi kesa kese kesi dikhte look looks like shape size describe कितना कितने कितनी गिनती गिनो कुल कैसा कैसी कैसे आकार दिखता दिखती दिखते beside besides near nearby next close around inside under see visible there here everything thing things item items object objects all pass paas pas aas bagal aaspaas kuch kuchh sab saman samaan cheez cheezein chiz dikh dikhta paros पास आसपास बगल कुछ सब सामान चीज़ चीज़ें चीजें दिख दिखता open closed connected plugged charging charged hidden color colour khula khuli band juda rang खुला खुली बंद जुड़ा रंग चार्ज charge full empty which how he she room rooms kamra kamre house photo photos picture uske uski uska usko iske iski iska isko its them उसके उसकी उसका उसको इसके इसकी इसका इसको कमरा कमरे फोटो".split(" ").map(concept));
/** Questions that are not "where is it?". Null for everything else. */
function question(t: string, w: string[]): Intent | null {
  if (has(t, /\b(how many|count|number of|kitn[aeiy]\w*|kitane)\b|कितन|गिन/)) return { type: "count", words: w.filter((x) => !FILL.has(x)) };
  if (has(t, /\b(where|kahan|kahaan|kaha|kidhar)\b|कहां|कहाँ|किधर/)) return null;
  if (has(t, /\b(look like|describe|(kais|kes)[aei] (dikh|hai|he))|कैस[ाीे] (दिख|है|हैं)/)) return { type: "about", words: w.filter((x) => !FILL.has(x)) };
  // What is under or behind something has to be looked at: the saved places do not say it reliably.
  const under = w.filter((x) => !FILL.has(x));
  if (under.length && has(t, /\b(under|underneath|behind|neeche|niche|peeche|piche)\b|नीचे|पीछे/) && has(t, /\b(what|anything|something|kya|kuch|koi)\b|^(is|are) there|क्या|कुछ|कोई/)) return { type: "about", words: under };
  const what = has(t, /\b(what|kya)\b|क्या/), it = has(t, /\b(it|its|this|that|them|usk[aeio]|isk[aeio]|us|is ke|woh|wo|yeh|ye)\b|उस|इस|(^|\s)(वह|वो|यह|ये)(\s|$)/), words = w.filter((x) => !FILL.has(x));
  if (what && has(t, /\b(beside|next to|near|nearby|around|close to|paas|pass|bagal|aas ?paas)\b|पास|बगल/)) return { type: "around", words };
  const state = has(t, /\b(open|closed|connected|plugged|charging|charged|hidden|colou?r|khul[aei]|band|jud[aei]|rang|charge ho|chal[au]|(switched|turned) (on|off))\b|खुल|चालू|बंद|जुड़|रंग|चार्ज हो/);
  if ((what || has(t, /^(is|are|does|has|which|how)\b/)) && (state || (it && !words.length))) return { type: "about", words };
  if (what && has(t, /\b(on|in|inside|under|see|visible|mein|me|main|par|pe|dikh\w*)\b|(^|\s)(में|मे|पर)(\s|$)|दिख/) && words.length < 3) return { type: "list", words };
  return null;
}
/** True when a thing is described by its look or use, or a wish is told, instead of naming it. */
export const describes = (text: string) => /\b(chee?ze?(in)?|chiz|thing|something|object|jiss?(e|se|me|mein|ka|ki)|jaisa|jaisi|looks? like|used? (for|to)|shaped?|want to|need to|karna|karni|banan[aei]|kaatn[aei])\b|चीज|जिस|जैस|करना|करनी|बनान|काटन/i.test(text.normalize("NFC").replace(/़/g, ""));
/** "The blue one" or "neela wala" after a result: one of the things just talked about. */
export const oneOf = (text: string) => /\bones?\b|\bwal[aei]\s*(kahan|kaha|kidhar|hai|konsa|dikhao|$)|वाल[ाीे]\s*(कहां|कहाँ|किधर|है|दिखाओ|$)/i.test(text.replace(/[?!.,।]+/g, " ").trim());
export function parseIntent(raw: string): Intent {
  const t = raw.normalize("NFC").trim().toLowerCase().replace(/[?!.,।]+/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return { type: "empty" };
  const naming = t.match(/^(?:yeh|ye|this is|that is|it is|it's|यह|ये)\s+(.+?)(?:\s+(?:hai|he|है))?$/u);
  if (naming && !has(t, /\b(kya|kahan|kaha|kidhar|where|what)\b|\b(not|nahi)\b|नहीं|क्या|कहां|कहाँ/)) {
    const name = naming[1].replace(/^(?:my|mine|mera|meri|mere|मेरा|मेरी|मेरे)\s+/u, "").trim();
    if (contentWords(name).length) return { type: "name", name };
  }
  if (has(t, /(ghar se|bahar) (nikal|ja)|before i leave|(going|heading) out|leaving (home|now)|घर से निकल|बाहर जा/)) return { type: "leaving" };
  const w = contentWords(t);
  if (has(t, /(wahan|yahan|udhar|idhar) nahi|not (there|here)|(can.?t|cannot|can not|could ?n.?t|did ?n.?t) (find|see) (it|them)|nahi mil[ai]$|^nahi$|(वहां|वहाँ|यहां|यहाँ) नहीं|नहीं मिल[ाी]$/) && !has(t, /kahan|where|कहां|कहाँ/)) return { type: "not_there" };
  if (has(t, /^(haan |ok |yes )?(mil (gaya|gayi|gai|gyi|gya)|found it|got it|i found it|मिल (गया|गई|गयी))/)) return { type: "found" };
  if (has(t, /^(phir se|fir se|dobara|repeat|again|say again|say that again|फिर से|दोबारा)/)) return { type: "repeat" };
  if (has(t, /^(aage|agla|agli|next|continue|ok next|आगे|अगला)/)) return { type: "next" };
  if (has(t, /take me|guide me|le chalo|le jao|rasta (batao|dikhao)|kaise jau|ले चलो|रास्ता/)) return { type: "guide" };
  if (has(t, /^(aur|or) (kahan|kaha|koi|dikhao)|another one|any other|^more$|show more|doosr[ai]|dusr[ai]|और (कहां|कहाँ|कोई|दिखाओ)|दूसर[ाी]/) && !w.length) return { type: "more" };
  return question(t, w) ?? { type: "find", words: w };
}
