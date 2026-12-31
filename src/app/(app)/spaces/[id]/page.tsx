/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { PhotoCard, Retry, SpaceTools } from "@/components/space-tools";
import { Uploader } from "@/components/uploader";
import { when } from "@/lib/answers";
import { UUID } from "@/lib/api";
import { getContainers, getPhotos, signedUrls } from "@/lib/data";
import { ANGLE_NAME } from "@/lib/rooms";
import { requireUser } from "@/lib/supabase/server";
import type { Angle, Space } from "@/lib/types";
export default async function SpacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!UUID.test(id)) notFound();
  const { db, userId } = await requireUser(), { data } = await db.from("spaces").select("id,owner_id,container_id,name,kind,created_at").eq("id", id).maybeSingle(); if (!data) notFound();
  const space = data as Space, owner = space.owner_id === userId;
  const [photos, counts, members, containers] = await Promise.all([getPhotos(db, id), db.from("photos").select("id,detections(count)").eq("space_id", id), owner ? db.from("space_members").select("user_id").eq("space_id", id) : null, getContainers(db)]);
  const urls = await signedUrls(db, photos.slice(0, 200)), n = new Map((counts.data ?? []).map((c) => [c.id as string, (c.detections as unknown as { count: number }[])[0]?.count ?? 0]));
  const ids = (members?.data ?? []).map((m) => m.user_id as string), names = ids.length ? (await db.from("profiles").select("id,display_name").in("id", ids)).data ?? [] : [];
  const sides: Partial<Record<Angle, number>> = {}; for (const p of photos) if (p.angle) sides[p.angle] = (sides[p.angle] ?? 0) + 1;
  const box = containers.find((c) => c.id === space.container_id);
  return <div className="grid gap-5"><div className="flex items-center gap-2"><Link href={box ? `/containers/${box.id}` : "/spaces"} aria-label={`Back to ${box?.name ?? "places"}`} className="-ml-2 grid size-11 place-items-center"><Icon name="back" /></Link><div>{box && <p className="text-[15px] text-soft">{box.name}</p>}<h1 className="break-words">{space.name}</h1></div></div>
    <Uploader spaceId={id} name={space.name} counts={sides} open={photos.filter((p) => p.status !== "ready").map((p) => p.id)} />
    {photos.length ? <section className="grid gap-3"><h2>Photos</h2><ul className="grid grid-cols-2 items-start gap-3">{photos.slice(0, 200).map((p) => <PhotoCard key={p.id} id={p.id} name={`photo from ${when(p.taken_at, "en")}`} canDelete={owner || p.owner_id === userId}><Link href={`/photos/${p.id}`} className="block"><img src={urls.get(p.id)} alt={`${space.name}, ${when(p.taken_at, "en")}`} className="aspect-[4/3] w-full object-cover" loading="lazy" />
      <p className="px-3 py-2 text-[15px]">{p.angle && <b>{ANGLE_NAME[p.angle]},</b>}{p.angle && " "}{when(p.taken_at, "en")}<br /><span className="text-soft">{p.status === "ready" ? `${n.get(p.id) ?? 0} things` : p.status === "failed" ? p.error : "Not checked yet"}</span></p></Link>{p.status !== "ready" && <div className="p-2 pt-0"><Retry id={p.id} label={p.status === "failed" ? "Try again" : "Check now"} shown={p.error} /></div>}</PhotoCard>)}</ul></section>
      : <p className="py-4 text-center text-soft">No photos yet. Scan the room, or take photos of every side: tables, shelves, drawers and hooks.</p>}
    <SpaceTools id={id} container={space.container_id} containers={containers} name={space.name} owner={owner} members={ids.map((x) => ({ id: x, name: (names.find((m) => m.id === x)?.display_name as string) ?? "" }))} /></div>;
}
