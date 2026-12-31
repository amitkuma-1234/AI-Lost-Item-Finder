import { describe, expect, it } from "vitest";
import { tidy } from "@/lib/ai/local";
import { besideIt, whatIsIn, whereIs } from "@/lib/navigation";
import type { Detection } from "@/lib/types";
import { search } from "@/lib/search";
import { counted } from "@/lib/answers";
import { scopeOf } from "@/lib/rooms";
import { contentWords, describes, oneOf, parseIntent } from "@/lib/words";

const det = (id: string, label: string, x: number, y: number, o: Partial<Detection> = {}): Detection => ({ id, photo_id: "p", space_id: "s", label, label_hi: "", synonyms: [], appearance: "", x, y, w: 0.1, h: 0.1, area: null, area_box: null, spot: null, confidence: 0.9, source: "ai", seen_at: "2026-12-20T10:00:00Z", ...o });
const now = new Date("2026-12-20T12:00:00Z"), bed = { en: "on the bed", hi: "बिस्तर पर", hinglish: "bed par" };
const laptop = det("1", "laptop", 0.7, 0.4, { label_hi: "लैपटॉप", area: bed, spot: { en: "right of the pillow", hi: "तकिया के दाईं तरफ़", hinglish: "pillow ke right mein" } });
const all = [laptop, det("2", "pillow", 0.5, 0.4), det("3", "notebook", 0.7, 0.6, { label_hi: "कॉपी" }), det("4", "phone", 0.7, 0.45, { photo_id: "other" }), det("5", "belt", 0.72, 0.5, { confidence: 0.2 })];

describe("questions about the scene", () => {
  it.each([
    ["what is beside it?", "around"], ["what is next to my laptop", "around"], ["uske paas kya hai", "around"], ["उसके पास क्या है", "around"],
    ["is it open?", "about"], ["what colour is it", "about"], ["is my laptop connected to the charger?", "about"], ["kya woh charge ho raha hai", "about"], ["क्या वह खुला है", "about"], ["kya gas stove chalu hai?", "about"], ["is the lamp switched on?", "about"],
    ["what is on the table?", "list"], ["bedroom mein kya kya hai", "list"], ["what can you see in the bedroom", "list"], ["बेडरूम में क्या है", "list"],
    // still ordinary searches
    ["where is my charger", "find"], ["meri key kahan hai", "find"], ["yeh kahan hai", "find"], ["what about my keys", "find"], ["I can't find my headphones", "find"], ["kya meri key table par dekhi thi", "find"], ["मेरा पर्स कहां है", "find"], ["phone", "find"], ["wahan nahi hai", "not_there"], ["yeh meri car key hai", "name"],
  ])("%s -> %s", (t, type) => expect(parseIntent(t).type).toBe(type));
  it("keeps the thing that the question names", () => { expect(parseIntent("what is next to my laptop")).toMatchObject({ words: ["laptop"] }); expect(parseIntent("what is beside it")).toMatchObject({ words: [] }); for (const t of ["uske paas kya hai", "उसके पास क्या है", "iska rang kya hai"]) expect(parseIntent(t)).toMatchObject({ words: [] }); });
});
describe("answers about the scene", () => {
  const go = (o = {}) => whereIs({ detection: laptop, name: "Laptop", own: false, room: "Bedroom", lang: "en", others: all, now, ...o }).answer;
  it("Hindi in English letters", () => expect(go({ lang: "hinglish" })).toBe("Laptop ko aakhri baar Bedroom mein dekha gaya tha, bed par, pillow ke right mein. Yeh photo mein right side hai. Notebook photo mein isse neeche hai. Photo aaj, 3:30 pm ki hai."));
  it("room, surface, neighbours, part of the photo and date", () => expect(go()).toBe("Your laptop was last seen in Bedroom, on the bed, right of the pillow. It is on the right side of the photo. The notebook is below it in the photo. The photo is from today, 3:30 pm."));
  it("spoken Hindi", () => expect(whereIs({ detection: laptop, name: "लैपटॉप", own: false, room: "Bedroom", lang: "hinglish", others: all, now }).speech).toBe("लैपटॉप को आख़िरी बार Bedroom में देखा गया था, बिस्तर पर, तकिया के दाईं तरफ़। यह फ़ोटो में दाईं तरफ़ है। कॉपी फ़ोटो में इससे नीचे है। फ़ोटो आज, 3:30 pm की है।"));
  it("the user's own name is kept", () => expect(go({ name: "My Office Laptop", own: true })).toContain("Your Office Laptop was"));
  it("says nothing it does not know", () => expect(go({ detection: det("9", "key", 0.45, 0.4, { photo_id: "alone" }), name: "Key" })).toBe("Your key was last seen in Bedroom. It is in the middle of the photo. The photo is from today, 3:30 pm."));
  it("what is beside it comes from the same photo only", () => {
    expect(besideIt(laptop, "Laptop", all, "en").answer).toBe("Around your laptop: the pillow is to its left, and the notebook is below it in the photo.");
    expect(besideIt(all[3], "Phone", all, "en").answer).toContain("can't see anything else");
  });
  it("grammar: several things on one side, and plural names", () => {
    const more = [laptop, det("6", "headphones", 0.85, 0.4), det("7", "lamp", 0.9, 0.42)];
    expect(besideIt(laptop, "Laptop", more, "en").answer).toBe("Around your laptop: the headphones and the lamp are to its right."); expect(besideIt(laptop, "Laptop", more.slice(0, 2), "en").answer).toContain("the headphones are to its right");
    expect(go({ detection: more[1], name: "Headphones", others: [] })).toMatch(/^Your headphones were last seen in Bedroom\. They are on the right/);
  });
  it("lists every kind once", () => expect(whatIsIn([all[2], laptop, det("8", "laptop", 0, 0)], "Bedroom", "en").answer).toMatch(/^In my photos of Bedroom I can see: notebook, laptop\. The newest photo/));
});
it("a surface is kept only when it is clear which of the things it belongs to", () => {
  const named = [{ name: "key", hindi: "चाबी", also: [], look: "", where: bed }], a = { label: "key", score: 0.8, box: [0.1, 0.1, 0.2, 0.2] };
  expect(tidy([a], named)[0].area).toEqual(bed);
  expect(tidy([a, { ...a, box: [0.6, 0.6, 0.7, 0.7] }], named).map((f) => f.area)).toEqual([null, null]);
});

it("the same words for surface and neighbours are said once", () => {
  const above = { en: "above the gas stove", hi: "गैस स्टोव के ऊपर", hinglish: "gas stove ke upar" }, d = det("9", "kitchen chimney", 0.7, 0.1, { area: above, spot: above });
  expect(whereIs({ detection: d, name: "Kitchen chimney", own: false, room: "Kitchen", lang: "en", now }).answer.match(/above the gas stove/g)).toHaveLength(1);
});
it("a spice rack is not mixed up with a towel rack", () => {
  const spice = det("7", "spice rack", 0.7, 0.4, { label_hi: "मसाला रैक" }), towel = det("8", "towel rack", 0.2, 0.4, { label_hi: "तौलिया रैक", space_id: "b" });
  for (const q of ["मसाले का रैक कहाँ है?", "masale ka rack kahan hai", "where is the spice rack"]) expect(search(contentWords(q), [spice, towel], [], []).hits.map((h) => h.detection.id), q).toEqual(["7"]);
});

describe("counting and describing", () => {
  it("counting is understood in three languages", () => {
    for (const q of ["How many shampoo bottles are in the bathroom?", "bathroom me kitne shampu ki botel hai", "बाथरूम में शैंपू की कितनी बोतलें हैं?"]) expect(parseIntent(q).type, q).toBe("count");
    expect(parseIntent("how many laptops are there")).toEqual({ type: "count", words: ["laptop"] });
  });
  it("a description, a wish and a name are told apart", () => {
    for (const q of ["Find something small and black", "woh neeli gol cheez kahan hai", "jisse chai banate hain", "मुझे चाय बनानी है", "I need that thing used to clean the floor", "where is that small black object"]) expect(describes(q), q).toBe(true);
    for (const q of ["meri car ki key kahan hai", "where is my laptop", "मेरा चश्मा कहां है"]) expect(describes(q), q).toBe(false);
  });
  it("follow-ups: the blue one, cannot find it, anything under the bed, how it looks", () => {
    expect(oneOf("where is the blue one?")).toBe(true); expect(oneOf("neela wala kahan hai?")).toBe(true); expect(oneOf("where is my phone")).toBe(false);
    expect(parseIntent("I cannot find it").type).toBe("not_there"); expect(parseIntent("I can't find my key").type).toBe("find");
    expect(parseIntent("Is there anything under my bed?")).toEqual({ type: "about", words: ["bed"] }); expect(parseIntent("laptop kaisa dikhta hai")).toEqual({ type: "about", words: ["laptop"] });
    expect(parseIntent("bed ke neeche kya hai")).toEqual({ type: "about", words: ["bed"] });
  });
  it("one wrong letter in a room name is forgiven, another room is not taken", () => {
    const rooms = [{ id: "1", name: "Bedroom" }, { id: "2", name: "Bathroom" }];
    expect(scopeOf("badroom me kitne pillow hai", rooms)?.name).toBe("Bedroom"); expect(scopeOf("bathroom me kitne pillow hai", rooms)?.name).toBe("Bathroom"); expect(scopeOf("बाथरूम में शैंपू की कितनी बोतलें हैं?", rooms)?.name).toBe("Bathroom"); expect(scopeOf("बेडरूम में मेरी चाबी कहां है", rooms)?.name).toBe("Bedroom"); expect(scopeOf("storeroom me kitne box hai", rooms)).toBeNull();
  });
  it("the count names places, hidden and unsure ones", () => {
    const shelf = { en: "on the shelf", hi: "शेल्फ पर", hinglish: "shelf par" }, sink = { en: "near the sink", hi: "सिंक के पास", hinglish: "sink ke paas" }, t = (where: typeof shelf, o = {}) => ({ where, sure: true, hidden: false, ...o });
    const base = { name: { en: "shampoo bottles", hi: "शैंपू की बोतलें", hinglish: "shampoo ki bottles" }, room: "Bathroom", photos: 1, seenAt: "2026-12-20T10:00:00Z", now, lang: "en" as const };
    expect(counted({ ...base, things: [t(shelf), t(shelf), t(sink, { hidden: true }), t(sink, { sure: false })] }).answer).toContain("I can see 3 shampoo bottles in Bathroom: 2 on the shelf, 1 near the sink. 1 of them is partly hidden. There may be 1 more, but I can't be sure");
    expect(counted({ ...base, things: [] }).answer).toContain("I can't clearly see any shampoo bottles in Bathroom.");
    expect(counted({ ...base, lang: "hinglish", things: [t(shelf)] }).speech).toContain("Bathroom में गिनती: 1 शैंपू की बोतलें (शेल्फ पर)");
  });
});
