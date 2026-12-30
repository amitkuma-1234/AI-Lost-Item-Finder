import type { Detection, Item, Sighting } from "./types";
import { concept, contentWords, words } from "./words";

/** Photos of one room from several sides, taken together, show the same thing more than once. The clearest view wins. */
const SAME_VISIT = 3 * 60_000;
export type Hit = { detection: Detection; item: Item | null; score: number };
const set = (d: Detection) => new Set([d.label, d.label_hi, ...d.synonyms].flatMap(words).map(concept));
const byNewest = (a: { detection: Detection }, b: { detection: Detection }) => Date.parse(b.detection.seen_at) - Date.parse(a.detection.seen_at);

/** Newest confirmed place of each named item, with older places after it. */
export function itemHistory(itemId: string, detections: Detection[], sightings: Sighting[]): Detection[] {
  const ids = new Set(sightings.filter((s) => s.item_id === itemId && s.status === "confirmed").map((s) => s.detection_id));
  return detections.filter((d) => ids.has(d.id)).sort((a, b) => Date.parse(b.seen_at) - Date.parse(a.seen_at));
}

/**
 * Finds things for a list of content words. The thing itself must match ("key" in "car key");
 * the other words only narrow the result. Returns the newest first, plus older places.
 */
export function search(query: string[], detections: Detection[], items: Item[], sightings: Sighting[]): { hits: Hit[]; older: Hit[] } {
  if (!query.length) return { hits: [], older: [] };
  const owner = new Map(sightings.filter((s) => s.status === "confirmed").map((s) => [s.detection_id, s.item_id]));
  const itemById = new Map(items.map((i) => [i.id, i]));

  // A named item wins when the request contains its whole name.
  const named = items
    .map((i) => ({ i, w: contentWords(i.name) }))
    .filter(({ w }) => w.length > 0 && w.every((x) => query.includes(x)) && query.every((x) => w.includes(x)));
  if (named.length) {
    const lists = named.map(({ i }) => itemHistory(i.id, detections, sightings).map((detection) => ({ detection, item: i, score: 1 })));
    const hits = lists.flatMap((l) => l.slice(0, 1)).sort(byNewest);
    if (hits.length) return { hits, older: lists.flatMap((l) => l.slice(1)).sort(byNewest) };
  }

  const head = query[query.length - 1];
  let hits: Hit[] = [];
  for (const d of detections) {
    const w = set(d), item = itemById.get(owner.get(d.id) ?? "") ?? null;
    if (item) for (const x of contentWords(item.name)) w.add(x);
    const label = words(d.label).map(concept);
    if (!w.has(head)) continue;
    // "key" must not find a "key holder": the label's own last word, or a one-word synonym, has to agree.
    const heads = [label[label.length - 1], ...[d.label_hi, ...d.synonyms].map((s) => words(s).map(concept).pop()), item ? contentWords(item.name).pop() : undefined];
    if (!heads.includes(head)) continue;
    const looks = new Set(words(d.appearance).map(concept));
    hits.push({ detection: d, item, score: query.filter((q) => w.has(q) || looks.has(q)).length / query.length });
  }
  const best = Math.max(0, ...hits.map((h) => h.score));
  hits = hits.filter((h) => h.score === best).sort(byNewest);

  return latest(hits);
}
/** Splits finds, newest first, into the present place of each thing and its older places. */
export function latest(hits: Hit[]): { hits: Hit[]; older: Hit[] } {
  // The same label in an older photo of the same room is most likely the same thing seen earlier.
  const shown = new Map<string, Hit>();
  const group = (h: Hit) => (h.item ? `item:${h.item.id}` : `${h.detection.space_id}:${words(h.detection.label).map(concept).join(" ")}`);
  const newest = new Map<string, number>(), clear = (h: Hit) => h.detection.confidence * 10 + Math.min(1, h.detection.w * h.detection.h * 10);
  for (const h of hits) {
    const g = group(h), t = Date.parse(h.detection.seen_at), top = shown.get(g);
    if (!top) { shown.set(g, h); newest.set(g, t); }
    else if (newest.get(g)! - t <= SAME_VISIT && clear(h) > clear(top)) shown.set(g, h);
  }
  const now: Hit[] = [], older: Hit[] = [];
  for (const h of hits) (shown.get(group(h))!.detection.photo_id === h.detection.photo_id ? now : older).push(h);
  return { hits: now, older };
}
