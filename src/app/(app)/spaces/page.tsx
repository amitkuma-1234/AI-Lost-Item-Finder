/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { Icon } from "@/components/icons";
import { AddSpace } from "@/components/spaces";
import { when } from "@/lib/answers";
import { getPhotos, getSpaces, signedUrls } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
export const metadata = { title: "Spaces" };
export default async function Spaces() {
  const { db, userId } = await requireUser(), [spaces, photos] = await Promise.all([getSpaces(db), getPhotos(db)]);
  const cover = new Map(spaces.map((s) => [s.id, photos.find((p) => p.space_id === s.id)])), urls = await signedUrls(db, [...cover.values()].filter((p) => !!p));
  return <div className="grid gap-5"><div className="flex items-center justify-between gap-3"><h1>Your spaces</h1><Link className="btn" href="/map"><Icon name="map" />Home map</Link></div>
    {spaces.length > 0 && <ul className="grid grid-cols-2 gap-3">{spaces.map((s) => { const p = cover.get(s.id), n = photos.filter((x) => x.space_id === s.id).length; return <li key={s.id}><Link href={`/spaces/${s.id}`} className="card block overflow-hidden p-0">
      <div className="grid aspect-[4/3] place-items-center bg-line/40 text-soft">{p && urls.has(p.id) ? <img src={urls.get(p.id)} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Icon name="camera" size={36} />}</div>
      <div className="p-3"><h2 className="break-words">{s.name}</h2><p className="text-[15px] text-soft">{n ? `${n} photo${n > 1 ? "s" : ""}, newest ${when(p!.taken_at, "en")}` : "No photos yet"}{s.owner_id !== userId && ". Shared with you"}</p></div></Link></li>; })}</ul>}
    <AddSpace have={spaces.map((s) => s.name)} /></div>;
}
