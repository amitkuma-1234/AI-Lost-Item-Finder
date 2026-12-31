/** Hindi script to English letters, the way people type it in chats: चाबी becomes chabi. Text in other scripts stays as it is. */
const C: Record<string, string> = Object.fromEntries("क k ख kh ग g घ gh ङ n च ch छ chh ज j झ jh ञ n ट t ठ th ड d ढ dh ण n त t थ th द d ध dh न n प p फ ph ब b भ bh म m य y र r ल l ळ l व v श sh ष sh स s ह h".split(" ").reduce<[string, string][]>((l, x, i, a) => (i % 2 ? [...l, [a[i - 1], x]] : l), []));
const DOT: Record<string, string> = { क: "q", ख: "kh", ग: "g", ज: "z", ड: "r", ढ: "rh", फ: "f" };
const V: Record<string, string> = { "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e", अ: "a", आ: "a", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ऍ: "e" };
/** Everyday words with a usual spelling, mostly English words that speech recognition writes in Hindi script. */
const KNOWN = new Map(`में mein|मे mein|मैं main|है hai|हैं hain|नहीं nahi|यह yeh|वह woh|वो woh|कहां kahan|कहाँ kahan|हूं hoon|हूँ hoon|यहां yahan|वहां wahan|क्या kya|कार car|कपड़े kapde|फोन phone|फ़ोन phone|मोबाइल mobile|लैपटॉप laptop|चार्जर charger|रिमोट remote|बॉटल bottle|बोतल bottle|कप cup|मग mug|ग्लास glass|पर्स purse|वॉलेट wallet|बैग bag|बुक book|नोटबुक notebook|पेन pen|कार्ड card|पासपोर्ट passport|फाइल file|केबल cable|हेडफोन headphones|ईयरफोन earphones|हेलमेट helmet|शर्ट shirt|टॉर्च torch|प्लेट plate|बाइक bike|स्कूटर scooter|स्टोव stove|रैक rack|टेबल table|बेड bed|शेल्फ shelf|बेडरूम bedroom|बाथरूम bathroom|किचन kitchen|हॉल hall|रूम room|ऑफिस office|शैंपू shampoo|गैस gas|फोटो photo|फ़ोटो photo|वॉच watch|कैमरा camera|डायरी diary`.split("|").map((x) => x.normalize("NFC").split(" ") as [string, string]));

function word(w: string): string {
  const known = KNOWN.get(w); if (known) return known;
  // Each unit is a consonant with its vowel. "ə" is the vowel that is heard but not written.
  const u: { c: string; v: string; n: string }[] = [];
  for (const [i, ch] of [...w].entries()) {
    const last = u[u.length - 1];
    if (C[ch]) u.push({ c: C[ch], v: "ə", n: "" });
    else if (ch === "़" && last) last.c = DOT[w[i - 1]] ?? last.c;
    else if (ch === "्" && last) last.v = "";
    else if (V[ch] && /[ा-ॏ]/.test(ch) && last) last.v = V[ch];
    else if (V[ch]) u.push({ c: "", v: V[ch], n: "" });
    else if (/[ंँ]/.test(ch) && last) last.n = "n";
    else if (/[०-९]/.test(ch)) u.push({ c: String(ch.charCodeAt(0) - 0x966), v: "", n: "" });
  }
  // That vowel falls silent at the end of a word, and between a vowel and a consonant with its own vowel.
  const end = u.length - 1;
  if (end > 0 && u[end].v === "ə" && !u[end].n) u[end].v = "";
  for (let i = end - 1; i > 0; i--) if (u[i].v === "ə" && !u[i].n && u[i - 1].v && u[i + 1].v && u[i + 1].c) u[i].v = "";
  return u.map((x) => x.c + (x.v === "ə" ? "a" : x.v) + x.n).join("");
}
export const roman = (text: string) => text.normalize("NFC").replace(/[।॥]/g, ".").replace(/[\u0900-\u0963\u0966-\u097f]+/g, word);
