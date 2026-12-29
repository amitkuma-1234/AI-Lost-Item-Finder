import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { PhotoEditor } from "@/components/photo-editor";
import { when } from "@/lib/answers";
import { UUID } from "@/lib/api";
import { getDetections, getItems, getSightings, signedUrls } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import type { Photo } from "@/lib/types";
export const metadata = { title: "Photo" };
export default async function PhotoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!UUID.test(id)) notFound();
  const { db, userId } = await requireUser(), { data } = await db.from("photos").select("id,space_id,owner_id,path,width,height,taken_at,status,error,spaces(name,owner_id)").eq("id", id).maybeSingle(); if (!data) notFound();
  const photo = data as unknown as Photo & { spaces: { name: string; owner_id: string } }, [detections, items, sightings, urls] = await Promise.all([getDetections(db, id), getItems(db), getSightings(db), signedUrls(db, [photo])]);
  const names = Object.fromEntries(sightings.filter((s) => s.status === "confirmed").map((s) => [s.detection_id, items.find((i) => i.id === s.item_id)?.name ?? ""]));
  return <div className="grid gap-4"><div className="flex items-center gap-2"><Link href={`/spaces/${photo.space_id}`} aria-label={`Back to ${photo.spaces.name}`} className="-ml-2 grid size-11 place-items-center"><Icon name="back" /></Link><div><h1>{photo.spaces.name}</h1><p className="text-soft">{when(photo.taken_at, "en")}</p></div></div>
    <PhotoEditor photo={{ id, width: photo.width, height: photo.height, space_id: photo.space_id }} url={urls.get(id) ?? null} detections={detections} names={names} canDelete={photo.owner_id === userId || photo.spaces.owner_id === userId} focus={null} /></div>;
}
