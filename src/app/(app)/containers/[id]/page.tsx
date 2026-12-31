import Link from "next/link";
import { notFound } from "next/navigation";
import { ContainerTools, Rooms, type Thing } from "@/components/containers";
import { Finder } from "@/components/finder";
import { Icon } from "@/components/icons";
import { UUID } from "@/lib/api";
import { getDetections, getItems, getPhotos, getSightings, getSpaces } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import type { Container, LangSetting } from "@/lib/types";
export const metadata = { title: "Place" };
export default async function ContainerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!UUID.test(id)) notFound();
  const { db, userId } = await requireUser(), { data } = await db.from("containers").select("id,name").eq("id", id).maybeSingle(); if (!data) notFound();
  const box = data as Container, [spaces, photos, detections, items, sightings, profile] = await Promise.all([getSpaces(db), getPhotos(db), getDetections(db), getItems(db), getSightings(db), db.from("profiles").select("lang").eq("id", userId).single()]);
  const rooms = spaces.filter((s) => s.container_id === id), room = new Map(rooms.map((s) => [s.id, s.name])), own = new Map(sightings.filter((s) => s.status === "confirmed").map((s) => [s.detection_id, items.find((i) => i.id === s.item_id)?.name]));
  // One line for each kind of thing in a room, from its newest photo.
  const things = new Map<string, Thing>(); for (const d of detections) { const name = own.get(d.id) ?? d.label, key = `${d.space_id}:${name.toLowerCase()}`; if (room.has(d.space_id) && !things.has(key)) things.set(key, { label: name, also: [d.label, d.label_hi, ...d.synonyms].join(" "), room: room.get(d.space_id)!, photo: d.photo_id }); }
  return <div className="grid gap-4"><div className="flex items-center gap-2"><Link href="/spaces" aria-label="Back to places" className="-ml-2 grid size-11 place-items-center"><Icon name="back" /></Link><h1 className="min-w-0 break-words">{box.name}</h1></div>
    <Rooms container={id} title={box.name} rooms={rooms.map((s) => ({ id: s.id, name: s.name }))} things={[...things.values()]} />
    {photos.some((p) => room.has(p.space_id)) && <section className="card mt-4"><Finder setting={(profile.data?.lang ?? "auto") as LangSetting} examples={[]} places={[box]} inside={box} /></section>}
    <ContainerTools id={id} name={box.name} /></div>;
}
