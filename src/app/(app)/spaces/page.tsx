/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { AddContainer } from "@/components/containers";
import { Icon } from "@/components/icons";
import { getContainers, getPhotos, getSpaces, signedUrls } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import type { Photo } from "@/lib/types";
export const metadata = { title: "Places" };
const some = (n: number, what: string) => `${n || "No"} ${what}${n === 1 ? "" : "s"}`;
export default async function Places() {
  const { db, userId } = await requireUser(), [containers, spaces, photos] = await Promise.all([getContainers(db), getSpaces(db), getPhotos(db)]);
  const newest = new Map<string, Photo>(), count = new Map<string, number>(); for (const p of photos) { if (!newest.has(p.space_id)) newest.set(p.space_id, p); count.set(p.space_id, (count.get(p.space_id) ?? 0) + 1); }
  const boxes = containers.map((c) => { const rooms = spaces.filter((s) => s.container_id === c.id); return { c, rooms, n: rooms.reduce((t, s) => t + (count.get(s.id) ?? 0), 0), covers: rooms.flatMap((s) => newest.get(s.id) ?? []).slice(0, 4) }; });
  const shared = spaces.filter((s) => s.owner_id !== userId), urls = await signedUrls(db, [...boxes.flatMap((b) => b.covers), ...shared.flatMap((s) => newest.get(s.id) ?? [])]);
  return <div className="grid gap-5"><div className="flex items-center justify-between gap-3"><h1>Your places</h1><Link className="btn" href="/map"><Icon name="map" />Home map</Link></div>
    {boxes.length > 0 && <ul className="grid gap-4">{boxes.map(({ c, rooms, n, covers }) => <li key={c.id}><Link href={`/containers/${c.id}`} className="card block overflow-hidden p-0" data-testid="container">
      {covers.length > 0 ? <div className={`grid h-40 gap-0.5 ${covers.length > 1 ? "grid-cols-2" : ""} ${covers.length > 2 ? "grid-rows-2" : ""}`}>{covers.map((p, i) => <img key={p.id} src={urls.get(p.id)} alt="" loading="lazy" className={`h-full min-h-0 w-full object-cover ${covers.length === 3 && i === 0 ? "row-span-2" : ""}`} />)}</div> : <div className="grid h-28 place-items-center bg-line/40 text-soft"><Icon name="rooms" size={40} /></div>}
      <div className="p-4"><h2 className="break-words text-2xl">{c.name}</h2><p className="text-soft">{some(rooms.length, "room")}, {some(n, "photo").toLowerCase()}</p>{rooms.length > 0 && <p className="mt-1 truncate text-[15px]">{rooms.map((s) => s.name).join(" · ")}</p>}</div></Link></li>)}</ul>}
    {shared.length > 0 && <section className="grid gap-3"><h2>Shared with you</h2><ul className="grid grid-cols-2 gap-3">{shared.map((s) => { const p = newest.get(s.id); return <li key={s.id}><Link href={`/spaces/${s.id}`} className="card block overflow-hidden p-0"><div className="grid aspect-[4/3] place-items-center bg-line/40 text-soft">{p && urls.has(p.id) ? <img src={urls.get(p.id)} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Icon name="camera" size={36} />}</div><div className="p-3"><h3 className="break-words text-lg font-bold">{s.name}</h3><p className="text-[15px] text-soft">{some(count.get(s.id) ?? 0, "photo")}</p></div></Link></li>; })}</ul></section>}
    <AddContainer have={containers.map((c) => c.name)} /></div>;
}
