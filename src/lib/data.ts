import "server-only";
import type { Container, Detection, Item, Photo, Sighting, Space, SpaceLink } from "./types";
import type { Img } from "./ai";
import type { Db } from "./supabase/server";

const PAGE = 1000, MAX = 8000;
/** Reads past the 1000-row API page so older things are not silently missed. */
async function all<T>(query: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < MAX; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as T[];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}
const DET = "id,photo_id,space_id,label,label_hi,synonyms,appearance,x,y,w,h,area,area_box,spot,confidence,source,seen_at";
const PHOTO = "id,space_id,owner_id,path,width,height,taken_at,status,error,angle";
export const getSpaces = (db: Db) => all<Space>((a, b) => db.from("spaces").select("id,owner_id,container_id,name,kind,created_at").order("created_at").order("id").range(a, b));
/** Only the user's own. Rooms shared by others arrive without their container. */
export const getContainers = (db: Db) => all<Container>((a, b) => db.from("containers").select("id,name").order("created_at").order("id").range(a, b));
export const getPhotos = (db: Db, spaceId?: string) => all<Photo>((a, b) => {
  const q = db.from("photos").select(PHOTO).order("taken_at", { ascending: false }).order("id").range(a, b);
  return spaceId ? q.eq("space_id", spaceId) : q;
});
export const getDetections = (db: Db, photoId?: string) => all<Detection>((a, b) => {
  const q = db.from("detections").select(DET).order("seen_at", { ascending: false }).order("id").range(a, b);
  return photoId ? q.eq("photo_id", photoId) : q;
});
export const getItems = (db: Db) => all<Item>((a, b) => db.from("items").select("id,name,carry").order("name").order("id").range(a, b));
export const getSightings = (db: Db) => all<Sighting>((a, b) => db.from("item_sightings").select("item_id,detection_id,status,score").order("created_at").order("detection_id").range(a, b));
export const getLinks = (db: Db) => all<SpaceLink>((a, b) => db.from("space_links").select("from_space,to_space,hint").order("from_space").order("to_space").range(a, b));

export async function loadPhoto(db: Db, p: Pick<Photo, "path" | "width" | "height">): Promise<Img> {
  const { data, error } = await db.storage.from("photos").download(p.path);
  if (error) throw error;
  return { data: Buffer.from(await data.arrayBuffer()), width: p.width, height: p.height };
}
export async function signedUrls(db: Db, photos: { id: string; path: string }[]): Promise<Map<string, string>> {
  if (!photos.length) return new Map();
  const { data } = await db.storage.from("photos").createSignedUrls(photos.map((p) => p.path), 3600);
  const byPath = new Map((data ?? []).filter((d) => d.signedUrl).map((d) => [d.path, d.signedUrl]));
  return new Map(photos.flatMap((p) => (byPath.has(p.path) ? [[p.id, byPath.get(p.path)!] as const] : [])));
}

/** Gives a detection the user's own name for it, creating the named item when needed. */
export async function nameDetection(db: Db, detectionId: string, rawName: string): Promise<Item> {
  const name = rawName.trim().replace(/\s+/g, " ").slice(0, 60);
  if (!name) throw new Error("empty name");
  let item = (await getItems(db)).find((i) => i.name.trim().toLowerCase() === name.toLowerCase());
  if (!item) {
    const { data, error } = await db.from("items").insert({ name }).select("id,name,carry").single();
    if (error) throw new Error(error.message);
    item = data as Item;
  }
  await confirmSighting(db, item.id, detectionId);
  return item;
}
export async function confirmSighting(db: Db, itemId: string, detectionId: string) {
  const old = await db.from("item_sightings").delete().eq("detection_id", detectionId);
  if (old.error) throw new Error(old.error.message);
  const { error } = await db.from("item_sightings").insert({ item_id: itemId, detection_id: detectionId, status: "confirmed", score: 1 });
  if (error) throw new Error(error.message);
}
