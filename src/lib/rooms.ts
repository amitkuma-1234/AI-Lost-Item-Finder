import type { Angle, Container, Phrase, Space } from "./types";
import { concept, contentWords, words } from "./words";

export const ANGLES = ["front", "left", "right", "up", "down"] as const;
export const ANGLE_NAME: Record<Angle, string> = { front: "Straight", left: "Left", right: "Right", up: "Up", down: "Down" };
/** The side of the room as said in an answer. Straight ahead says nothing useful, so it is left out. */
export const SIDE: Record<Angle, Phrase | null> = {
  front: null, left: { en: "left side", hi: "बाईं तरफ़", hinglish: "left side" }, right: { en: "right side", hi: "दाईं तरफ़", hinglish: "right side" },
  up: { en: "up high", hi: "ऊपर की तरफ़", hinglish: "upar ki taraf" }, down: { en: "down low", hi: "नीचे की तरफ़", hinglish: "neeche ki taraf" },
};

/** Room names. With several containers the container comes first, because Home and Office may both have a Kitchen. */
export function roomNames(spaces: Space[], containers: Container[]): Map<string, string> {
  const name = new Map(containers.map((c) => [c.id, c.name]));
  return new Map(spaces.map((s) => [s.id, containers.length > 1 && name.has(s.container_id) ? `${name.get(s.container_id)}, ${s.name}` : s.name]));
}

const AFTER = new Set("mein me main mai m andar wali wala wale में मे मैं अंदर वाली वाला वाले".split(" ")), BEFORE = new Set(["in", "inside", "at"]), LINK = new Set(["ke", "के", "my", "the", "our"]);
/** One wrong, missing or extra letter in a long word, as in "badroom". */
const near = (a: string, b: string) => {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 6 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i);
};
/**
 * "office mein meri key kahan hai" names a place and a thing. Returns the places meant and the rest of the sentence.
 * A name counts only together with a word like "mein" or "in", so "car ki key" stays a car key.
 * With `alone` the place is enough, as in "what is in the bedroom".
 */
export function scopeOf(text: string, places: { id: string; name: string }[], alone = false): { ids: string[]; name: string; rest: string } | null {
  const said = words(text), low = said.map((w) => w.toLowerCase()), c = said.map(concept);
  const sorted = places.map((p) => ({ ...p, w: words(p.name).map(concept) })).filter((p) => p.w.length).sort((a, b) => b.w.length - a.w.length);
  for (const p of sorted) for (let i = 0; i + p.w.length <= c.length; i++) {
    if (!p.w.every((w, k) => near(c[i + k], w))) continue;
    let from = i, to = i + p.w.length;
    const after = LINK.has(low[to]) && AFTER.has(low[to + 1]) ? 2 : AFTER.has(low[to]) ? 1 : 0, before = LINK.has(low[i - 1]) && BEFORE.has(low[i - 2]) ? 2 : BEFORE.has(low[i - 1]) ? 1 : 0;
    if (after) to += after; else if (before) from -= before; else continue;
    const rest = [...said.slice(0, from), ...said.slice(to)].join(" ");
    if (alone || contentWords(rest).length) return { ids: sorted.filter((x) => x.w.join(" ") === p.w.join(" ")).map((x) => x.id), name: p.name, rest };
  }
  return null;
}
