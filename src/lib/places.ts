import "server-only";
import type { Place } from "@/components/items";
import { when } from "./answers";
import { getContainers, getDetections, getItems, getPhotos, getSightings, getSpaces, signedUrls } from "./data";
import { roomNames } from "./rooms";
import { itemHistory } from "./search";
import type { Db } from "./supabase/server";
import type { Detection } from "./types";
/** Every named item with its places, newest first, and the open "is this yours?" questions. */
export async function itemPlaces(db: Db) {
  const [items, sightings, detections, photos, spaces, containers] = await Promise.all([getItems(db), getSightings(db), getDetections(db), getPhotos(db), getSpaces(db), getContainers(db)]);
  const room = roomNames(spaces, containers), photo = new Map(photos.map((p) => [p.id, p])), det = new Map(detections.map((d) => [d.id, d]));
  const open = sightings.filter((s) => s.status === "pending" && det.has(s.detection_id)), history = new Map(items.map((i) => [i.id, itemHistory(i.id, detections, sightings)]));
  const need = [...new Set([...[...history.values()].flatMap((h) => h.slice(0, 1)), ...open.map((s) => det.get(s.detection_id)!)].map((d) => d.photo_id))].flatMap((id) => photo.get(id) ?? []);
  const urls = await signedUrls(db, need);
  const place = (d: Detection): Place => ({ detection: d, room: room.get(d.space_id) ?? "", when: when(d.seen_at, "en"), url: urls.get(d.photo_id) ?? null, width: photo.get(d.photo_id)?.width ?? 4, height: photo.get(d.photo_id)?.height ?? 3 });
  const list = items.map((item) => ({ item, places: history.get(item.id)!.map(place) }));
  return { list, questions: open.flatMap((s) => { const l = list.find((x) => x.item.id === s.item_id); return l ? [{ item: l.item, now: place(det.get(s.detection_id)!), last: l.places[0] ?? null }] : []; }) };
}
