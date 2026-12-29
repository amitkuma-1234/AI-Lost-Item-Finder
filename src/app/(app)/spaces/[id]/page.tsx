/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import { Icon } from "@/components/icons";
import { Retry, SpaceTools } from "@/components/space-tools";
import { Uploader } from "@/components/uploader";
import { when } from "@/lib/answers";
import { UUID } from "@/lib/api";
import { getPhotos, signedUrls } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import type { Space } from "@/lib/types";
export default async function SpacePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!UUID.test(id)) notFound();
  const { db, userId } = await requireUser(), { data } = await db.from("spaces").select("id,owner_id,name,kind,created_at").eq("id", id).maybeSingle(); if (!data) notFound();
  const space = data as Space, owner = space.owner_id === userId;
  const [photos, counts, members] = await Promise.all([getPhotos(db, id), db.from("photos").select("id,detections(count)").eq("space_id", id), owner ? db.from("space_members").select("user_id").eq("space_id", id) : null]);
  const urls = await signedUrls(db, photos.slice(0, 200)), n = new Map((counts.data ?? []).map((c) => [c.id as string, (c.detections as unknown as { count: number }[])[0]?.count ?? 0]));
  const ids = (members?.data ?? []).map((m) => m.user_id as string), names = ids.length ? (await db.from("profiles").select("id,display_name").in("id", ids)).data ?? [] : [];
  return <div className="grid gap-5"><div className="flex items-center gap-2"><Link href="/spaces" aria-label="Back to spaces" className="-ml-2 grid size-11 place-items-center"><Icon name="back" /></Link><h1 className="break-words">{space.name}</h1></div>
    <Uploader spaceId={id} />
    {photos.length ? <ul className="grid grid-cols-2 gap-3">{photos.slice(0, 200).map((p) => <li key={p.id} className="card overflow-hidden p-0"><Link href={`/photos/${p.id}`} className="block"><img src={urls.get(p.id)} alt={`${space.name}, ${when(p.taken_at, "en")}`} className="aspect-[4/3] w-full object-cover" loading="lazy" />
      <p className="px-3 py-2 text-[15px]">{when(p.taken_at, "en")}<br /><span className="text-soft">{p.status === "ready" ? `${n.get(p.id) ?? 0} things` : p.status === "failed" ? p.error : "Not checked yet"}</span></p></Link>{p.status !== "ready" && <div className="p-2 pt-0"><Retry id={p.id} label={p.status === "failed" ? "Try again" : "Check now"} shown={p.error} /></div>}</li>)}</ul>
      : <p className="py-4 text-center text-soft">No photos yet. Start with the places where you put things down: tables, shelves, drawers and hooks.</p>}
    <SpaceTools id={id} name={space.name} owner={owner} members={ids.map((x) => ({ id: x, name: (names.find((m) => m.id === x)?.display_name as string) ?? "" }))} /></div>;
}
