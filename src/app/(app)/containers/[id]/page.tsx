/* eslint-disable @next/next/no-img-element */
import Link from "next/link";
import { notFound } from "next/navigation";
import { AddRoom, ContainerTools } from "@/components/containers";
import { Finder } from "@/components/finder";
import { Icon } from "@/components/icons";
import { when } from "@/lib/answers";
import { UUID } from "@/lib/api";
import { getPhotos, getSpaces, signedUrls } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import type { Container, LangSetting } from "@/lib/types";
export const metadata = { title: "Place" };
export default async function ContainerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!UUID.test(id)) notFound();
  const { db, userId } = await requireUser(), { data } = await db.from("containers").select("id,name").eq("id", id).maybeSingle(); if (!data) notFound();
  const box = data as Container, [spaces, photos, profile] = await Promise.all([getSpaces(db), getPhotos(db), db.from("profiles").select("lang").eq("id", userId).single()]);
  const rooms = spaces.filter((s) => s.container_id === id), mine = new Map(rooms.map((s) => [s.id, photos.filter((p) => p.space_id === s.id)])), urls = await signedUrls(db, [...mine.values()].flatMap((l) => l.slice(0, 1)));
  return <div className="grid gap-6"><div className="flex items-center gap-2"><Link href="/spaces" aria-label="Back to places" className="-ml-2 grid size-11 place-items-center"><Icon name="back" /></Link><h1 className="break-words">{box.name}</h1></div>
    {[...mine.values()].some((l) => l.length) && <Finder setting={(profile.data?.lang ?? "auto") as LangSetting} examples={[]} places={[box]} inside={box} />}
    {rooms.length > 0 && <section className="grid gap-3"><h2>Rooms</h2><ul className="grid grid-cols-2 gap-3">{rooms.map((s) => { const l = mine.get(s.id)!; return <li key={s.id}><Link href={`/spaces/${s.id}`} className="card block overflow-hidden p-0">
      <div className="grid aspect-[4/3] place-items-center bg-line/40 text-soft">{l[0] && urls.has(l[0].id) ? <img src={urls.get(l[0].id)} alt="" className="h-full w-full object-cover" loading="lazy" /> : <Icon name="camera" size={36} />}</div>
      <div className="p-3"><h3 className="break-words text-lg font-bold">{s.name}</h3><p className="text-[15px] text-soft">{l.length ? `${l.length} photo${l.length > 1 ? "s" : ""}, newest ${when(l[0].taken_at, "en")}` : "No photos yet"}</p></div></Link></li>; })}</ul></section>}
    <AddRoom container={id} title={box.name} have={rooms.map((s) => s.name)} /><ContainerTools id={id} name={box.name} /></div>;
}
