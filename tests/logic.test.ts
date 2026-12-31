import { describe, expect, it } from "vitest";
import { claudeSize, iou, toBox } from "@/lib/boxes";
import { describe as tell, missing, when } from "@/lib/answers";
import { candidates, decide } from "@/lib/matching";
import { buildSteps, route } from "@/lib/navigation";
import { itemHistory, search } from "@/lib/search";
import type { Detection, Item, Sighting } from "@/lib/types";
import { contentWords, detectLang, parseIntent } from "@/lib/words";

const det = (id: string, label: string, o: Partial<Detection> = {}): Detection => ({
  id, photo_id: `p-${id}`, space_id: "bed", label, label_hi: "", synonyms: [], appearance: "", x: 0.4, y: 0.4, w: 0.1, h: 0.1,
  area: { en: "on the table", hi: "मेज़ पर", hinglish: "table par" }, area_box: { x: 0.1, y: 0.3, w: 0.8, h: 0.5 },
  spot: { en: "left of the laptop", hi: "लैपटॉप के बाईं तरफ़", hinglish: "laptop ke left mein" },
  confidence: 0.9, source: "ai", seen_at: "2026-12-20T10:00:00Z", ...o });
const ids = (r: { hits: { detection: Detection }[] }) => r.hits.map((h) => h.detection.id);
const find = (q: string, d: Detection[], i: Item[] = [], s: Sighting[] = []) => search(contentWords(q), d, i, s);

describe("search in Hindi, English and Hinglish", () => {
  const all = [det("k", "car key"), det("w", "wallet"), det("b", "book"), det("g", "eyeglasses"), det("t", "drinking glass"), det("c", "laptop charger"), det("l", "laptop")];
  it.each([
    ["Meri car ki key kahan hai?", "k"], ["where is my car key", "k"], ["मेरी कार की चाबी कहाँ है", "k"], ["मेरी कार की की कहां है", "k"], ["gaadi ki chaabi kidhar hai", "k"], ["meri chabhi nahi mil rahi", "k"],
    ["mera batua kahan rakha hai", "w"], ["मेरा पर्स कहां है", "w"], ["kitaab dhoondo", "b"], ["mera chashma", "g"], ["where are my glasses", "g"], ["gilas glass kahan hai", "t"], ["laptop ka charger", "c"], ["where is my laptop?", "l"],
  ])("%s", (q, id) => expect(ids(find(q, all))).toEqual([id]));
  it("finds nothing rather than guessing", () => expect(find("mera passport kahan hai", all).hits).toEqual([]));
  it("a key holder is not a key", () => expect(find("key", [det("h", "key holder")]).hits).toEqual([]));
  it("uses synonyms saved by the AI", () => expect(ids(find("dibbi kahan hai", [det("x", "small box", { synonyms: ["dibbi"] })]))).toEqual(["x"]));
  it("several keys: newest first", () => {
    const d = [det("old", "key", { space_id: "kit", seen_at: "2026-12-01T00:00:00Z" }), det("new", "key", { seen_at: "2026-12-25T00:00:00Z" })];
    expect(ids(find("key", d))).toEqual(["new", "old"]);
  });
  it("two keys in one photo are both shown", () => expect(ids(find("key", [det("1", "key", { photo_id: "p" }), det("2", "key", { photo_id: "p" })]))).toHaveLength(2));
  it("an older photo of the same room becomes history", () => {
    const r = find("key", [det("old", "key", { seen_at: "2026-12-01T00:00:00Z" }), det("new", "key", { seen_at: "2026-12-25T00:00:00Z" })]);
    expect(ids(r)).toEqual(["new"]); expect(r.older.map((h) => h.detection.id)).toEqual(["old"]);
  });
  it("colour narrows the result", () => expect(ids(find("lal bag", [det("r", "backpack", { appearance: "red bag" }), det("b", "backpack", { space_id: "x", appearance: "black bag" })]))).toEqual(["r"]));
});

describe("moved items", () => {
  const items = [{ id: "i", name: "car key", carry: true }], link = (d: string): Sighting => ({ item_id: "i", detection_id: d, status: "confirmed", score: 1 });
  const d = [det("a", "key", { seen_at: "2026-12-01T00:00:00Z" }), det("b", "key", { space_id: "kit", seen_at: "2026-12-10T00:00:00Z" }), det("other", "car key", { space_id: "car", seen_at: "2026-12-20T00:00:00Z" })];
  it("a named item answers with its newest place and keeps history", () => {
    const r = find("meri car key kahan hai", d, items, [link("a"), link("b")]);
    expect(ids(r)).toEqual(["b"]); expect(r.older.map((h) => h.detection.id)).toEqual(["a"]);
  });
  it("an old photo uploaded late does not become the current place", () => expect(itemHistory("i", [...d].reverse(), [link("b"), link("a")])[0].id).toBe("b"));
  it("unconfirmed sightings are ignored", () => expect(ids(find("car key", d, items, [link("a"), { ...link("b"), status: "pending" }]))).toEqual(["a"]));
  it("only the same kind is compared", () => expect(candidates(d[0], [det("x", "house keys"), det("y", "wallet"), det("z", "key")], new Set(["z"])).map((c) => c.id)).toEqual(["x"]));
  const v = (id: string, same: "yes" | "no" | "unsure", confidence: number) => ({ id, verdict: { same, confidence } });
  it("one confident match moves it", () => expect(decide([v("x", "yes", 0.95), v("y", "no", 0.9)])).toEqual({ link: "x", ask: [] }));
  it.each([[[v("x", "yes", 0.6)]], [[v("x", "unsure", 0.99)]], [[v("x", "yes", 0.95), v("y", "yes", 0.95)]], [[v("x", "yes", 0.95), v("y", "unsure", 0.5)]]])("asks when unsure %#", (r) => {
    const out = decide(r); expect(out.link).toBeNull(); expect(out.ask).toHaveLength(r.length);
  });
  it("no match changes nothing", () => expect(decide([v("x", "no", 0.9)])).toEqual({ link: null, ask: [] }));
});

describe("guided navigation", () => {
  const links = [{ from_space: "hall", to_space: "kit", hint: "Hall se left wala darwaza" }, { from_space: "kit", to_space: "bed", hint: "Kitchen ke saamne" }];
  const go = (o = {}) => buildSteps({ detection: det("k", "key"), name: "Car key", room: "Bedroom", lang: "hinglish", ...o });
  it("room, area, spot", () => {
    const s = go(); expect(s.map((x) => x.kind)).toEqual(["room", "look", "spot"]);
    expect(s[2].text).toContain("laptop ke left mein"); expect(s[2].speech).toContain("लैपटॉप के बाईं तरफ़"); expect(s[2].box).toMatchObject({ x: 0.4 });
  });
  it("uses only the user's own directions", () => expect(go({ links, from: "hall" }).slice(0, 2).map((x) => x.text)).toEqual(links.map((l) => l.hint)));
  it("no map, no directions", () => { expect(go({ from: "hall" })).toHaveLength(3); expect(go({ links, from: "elsewhere" })).toHaveLength(3); });
  it("always 3 to 5 steps", () => {
    const long = ["a", "b", "c", "d"].map((x, i, l) => ({ from_space: x, to_space: l[i + 1] ?? "bed", hint: `via ${x}` }));
    expect(go({ links: long, from: "a" })).toHaveLength(5);
    expect(go({ detection: det("k", "key", { area: null, spot: null }) })).toHaveLength(3);
  });
  it("says which way to look and what lies around, from the photo only", () => {
    const ball = det("b", "basketball", { area: null, area_box: null, x: 0.09, y: 0.11, w: 0.13, h: 0.25, spot: { en: "left of the potted plant", hi: "गमला के बाईं तरफ़", hinglish: "potted plant ke left mein" } }), on = (id: string, label: string, x: number, y: number, o = {}) => det(id, label, { photo_id: "p-b", x, y, w: 0.1, h: 0.1, ...o });
    const others = [ball, on("1", "potted plant", 0.4, 0, { label_hi: "गमला" }), on("2", "notebook", 0.1, 0.65, { label_hi: "कॉपी" }), on("3", "camera", 0.72, 0.23), on("6", "pen", 0.12, 0.62, { w: 0.05, h: 0.05, y: 0.67 }), on("4", "belt", 0.2, 0.2, { confidence: 0.2 }), det("5", "wallet")];
    const s = buildSteps({ detection: ball, name: "Basketball", room: "Bedroom", lang: "en", others, now: new Date("2026-12-20T12:00:00Z") });
    expect(s.map((x) => x.text)).toEqual(["Basketball was last seen in Bedroom. The photo is from today, 3:30 pm.", "Stand where the photo was taken and look to your left, towards the top of the view.", "It is right here, left of the potted plant. The notebook is below it in the photo, and the camera is to its right."]);
    expect(buildSteps({ detection: ball, name: "बास्केटबॉल", room: "Bedroom", lang: "hi", others })[2].speech).toBe("यह रहा, गमला के बाईं तरफ़। कॉपी फ़ोटो में इससे नीचे है और camera इसके दाईं तरफ़ है।");
  });
  it("route handles loops", () => expect(route([...links, { from_space: "kit", to_space: "hall", hint: "back" }], "hall", "bed")).toHaveLength(2));
});

describe("conversation", () => {
  it.each([["aage", "next"], ["next", "next"], ["आगे", "next"], ["phir se", "repeat"], ["mil gaya", "found"], ["Mil gayi!", "found"], ["मिल गई", "found"], ["wahan nahi hai", "not_there"], ["it's not there", "not_there"], ["take me there", "guide"], ["le chalo", "guide"], ["aur kahan", "more"], ["ghar se nikal raha hoon", "leaving"], ["", "empty"], ["meri key kahan hai", "find"], ["yeh kahan hai", "find"]])("%s -> %s", (t, type) => expect(parseIntent(t).type).toBe(type));
  it.each([["yeh meri car key hai", "car key"], ["this is my office key", "office key"], ["ये मेरी चाबी है", "चाबी"]])("naming: %s", (t, name) => expect(parseIntent(t)).toEqual({ type: "name", name }));
  it("answers in the language used", () => {
    expect(detectLang("where is my key")).toBe("en"); for (const q of ["meri key kahan hai", "Meri bottle kahan hai?", "bathroom me kitne shampoo hai", "मेरी चाबी", "aage"]) expect(detectLang(q), q).toBe("hinglish");
    expect(detectLang("next", "auto", "hinglish")).toBe("hinglish"); expect(detectLang("how many keys are in the main hall")).toBe("en"); expect(detectLang("मेरी चाबी", "en")).toBe("en"); expect(detectLang("where is my key", "hi")).toBe("hinglish");
  });
  it("writes English letters only, whatever was asked, and speaks Hindi from Hindi script", () => {
    const hindi = /[\u0900-\u097f]/, d = det("k", "key");
    for (const l of ["hi", "hinglish", "en"] as const) for (const r of [tell(d, "मेरी चाबी", "रसोई", l), missing("चश्मा", "रसोई", l), ...buildSteps({ detection: d, name: "चाबी", room: "रसोई", lang: l }).map((s) => ({ answer: s.text, speech: s.speech }))]) { expect(r.answer).not.toMatch(hindi); expect(hindi.test(r.speech)).toBe(l !== "en"); }
    expect(missing("चश्मा", null, "hinglish").answer).toMatch(/^Chashma ko abhi kisi photo mein/);
  });
  it("says last seen with a date", () => {
    const now = new Date("2026-12-29T10:00:00Z");
    expect(tell(det("k", "key"), "Car key", "Bedroom", "en", now).answer).toMatch(/last seen in Bedroom.*20 December/);
    expect(when("2026-12-28T20:00:00Z", "en", now)).toMatch(/^today/); // already the 29th in India
  });
  it("a missing item suggests where to photograph", () => expect(missing("Passport", "Kitchen", "en").answer).toMatch(/can't see Passport.*new photo of Kitchen/));
});

describe("boxes", () => {
  it("matches the sizes in Anthropic's docs", () => { expect(claudeSize(1920, 1080, 1568, 1568)).toEqual([1456, 819]); expect(claudeSize(1075, 1520, 1568, 1568)).toEqual([924, 1307]); });
  it("clamps, orders and rejects empty boxes", () => { expect(toBox(120, 50, -10, 0, 100, 100)).toEqual({ x: 0, y: 0, w: 1, h: 0.5 }); expect(toBox(5, 5, 5, 5, 100, 100)).toBeNull(); expect(toBox(NaN, 0, 1, 1, 1, 1)).toBeNull(); });
  it("iou", () => { const b = { x: 0, y: 0, w: 1, h: 1 }; expect(iou(b, b)).toBe(1); expect(iou(b, { x: 0, y: 0, w: 0.5, h: 1 })).toBe(0.5); });
});

describe("offline detector results", () => {
  const raw = (label: string, score: number, box: number[]) => ({ label, score, box });
  it("keeps one name per object and drops weak guesses", async () => {
    const { tidy } = await import("@/lib/ai/local");
    const out = tidy([raw("notebook", 0.4, [0, 0.6, 0.2, 0.9]), raw("book", 0.6, [0, 0.61, 0.2, 0.9]), raw("key", 0.1, [0.5, 0.5, 0.6, 0.6]), raw("sofa", 0.9, [0.5, 0.5, 0.6, 0.6])]);
    expect(out.map((d) => d.label)).toEqual(["book"]); expect(out[0].spot).toBeNull(); expect(out[0].area).toBeNull();
  });
  it("takes left and right from the boxes alone", async () => {
    const { tidy } = await import("@/lib/ai/local"), out = tidy([raw("laptop", 0.9, [0.5, 0.4, 0.8, 0.6]), raw("key", 0.8, [0.1, 0.45, 0.2, 0.55])]);
    expect(out[0].spot?.hinglish).toBe("key ke right mein"); expect(out[1].spot?.en).toBe("left of the laptop");
  });
  it("does not count parts or the same thing twice", async () => {
    const { tidy } = await import("@/lib/ai/local");
    expect(tidy([raw("laptop", 0.5, [0.1, 0.1, 0.4, 0.5]), raw("keyboard", 0.4, [0.12, 0.35, 0.38, 0.48]), raw("notebook", 0.4, [0.5, 0.5, 0.8, 0.9]), raw("spiral notebook", 0.3, [0.5, 0.5, 0.6, 0.8]), raw("belt", 0.4, [0.9, 0.1, 0.95, 0.2])]).map((d) => d.label)).toEqual(["laptop", "notebook"]);
  });
  it("lets Florence-2 place what was seen but not clearly found", async () => {
    const { placed, tidy, unsure } = await import("@/lib/ai/local"), thing = (name: string) => ({ name, hindi: name, also: [], look: "" }), named = ["glasses", "phone", "keys", "wallet", "stapler"].map(thing);
    // The phone's best box is on the glasses, so it does not count. Nobody saw a trace of a stapler, so nobody is asked to point at one.
    const first = [raw("glasses", 0.8, [0.5, 0.5, 0.8, 0.8]), raw("phone", 0.5, [0.5, 0.5, 0.79, 0.8]), raw("phone", 0.15, [0.1, 0.1, 0.2, 0.3]), raw("keys", 0.2, [0.6, 0.6, 0.7, 0.7]), raw("wallet", 0.3, [0.8, 0.1, 0.9, 0.2])];
    const ask = unsure(first, named); expect(ask).toEqual(["phone", "keys", "wallet"]);
    // The keys lie on the glasses. The two models disagree about the wallet, so it is not shown at all.
    const boxes = [{ label: "phone", box: [0.1, 0.1, 0.2, 0.31] }, { label: "keys", box: [0.5, 0.5, 0.78, 0.8] }, { label: "wallet", box: [0.1, 0.7, 0.2, 0.8] }];
    expect(tidy(placed(first, boxes, named), named).map((d) => [d.label, Math.round(d.x * 10)])).toEqual([["eyeglasses", 5], ["mobile phone", 1], ["key", 5]]);
  });
  it("trusts a second AI on what is there, but not extra faint boxes", async () => {
    const { tidy } = await import("@/lib/ai/local"), named = [{ name: "passport cover", hindi: "पासपोर्ट कवर", also: ["passport"], look: "red leather" }, { name: "phone", hindi: "फ़ोन", also: [], look: "black" }];
    const out = tidy([raw("passport cover", 0.15, [0.1, 0.1, 0.3, 0.3]), raw("passport cover", 0.12, [0.6, 0.6, 0.8, 0.8]), raw("smartphone", 0.3, [0.4, 0.1, 0.5, 0.3]), raw("belt", 0.3, [0.8, 0.1, 0.9, 0.2]), raw("umbrella", 0.3, [0.1, 0.7, 0.2, 0.9])], named);
    expect(out.map((d) => d.label)).toEqual(["mobile phone", "passport cover"]); expect(out[1]).toMatchObject({ label_hi: "पासपोर्ट कवर", appearance: "red leather", confidence: 0.6 });
  });
  it("says near only for near things", async () => {
    const { spotOf } = await import("@/lib/ai/local"), cup = { label: "cup", box: { x: 0.4, y: 0.1, w: 0.1, h: 0.1 } };
    expect(spotOf({ x: 0.4, y: 0.25, w: 0.1, h: 0.1 }, [cup])?.en).toBe("near the cup"); expect(spotOf({ x: 0.4, y: 0.7, w: 0.1, h: 0.1 }, [cup])?.en).toBe("below the cup in the photo");
  });
  it("every listed thing is found by its English and other names", async () => {
    const { tidy } = await import("@/lib/ai/local"), { search } = await import("@/lib/search"), { contentWords } = await import("@/lib/words");
    const one = (label: string) => tidy([raw(label, 0.9, [0.1, 0.1, 0.3, 0.3])]).map((f) => ({ ...f, id: "1", photo_id: "p", space_id: "s", source: "ai" as const, seen_at: "2026-01-01T00:00:00Z" }));
    for (const [label, asked] of [["key", "Meri car ki key kahan hai?"], ["key", "मेरी कार की चाबी कहां है"], ["basketball", "meri basketball kahan hai"], ["football", "meri ball kahan hai"], ["rubik's cube", "mera cube kahan hai"], ["thermos flask", "paani ki bottle kahan hai"], ["ball", "gend kahan hai"], ["camera", "मेरा कैमरा कहां है"], ["mobile phone", "mera phone kahan hai"], ["notebook", "meri copy kahan hai"], ["backpack", "mera bag kahan hai"], ["headphones", "mera headphone kahan hai"], ["bottle", "paani ki botal kahan hai"], ["wristwatch", "where is my watch"], ["eyeglasses", "mera chashma kahan hai"]]) expect(search(contentWords(asked), one(label), [], []).hits, asked).toHaveLength(1);
    for (const [label, asked] of [["tablet", "mera laptop kahan hai"], ["tablet", "meri dawai kahan hai"], ["laptop", "mera tablet kahan hai"]]) expect(search(contentWords(asked), one(label), [], []).hits, asked).toHaveLength(0);
  });
});
