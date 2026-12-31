import Link from "next/link";
import { Places } from "@/components/containers";
import { Icon } from "@/components/icons";
import { getContainers, getPhotos, getSpaces } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
export const metadata = { title: "Places" };
export default async function Dashboard() {
  const { db, userId } = await requireUser(), [containers, spaces, photos] = await Promise.all([getContainers(db), getSpaces(db), getPhotos(db)]);
  const count = new Map<string, number>(); for (const p of photos) count.set(p.space_id, (count.get(p.space_id) ?? 0) + 1);
  const places = containers.map((c) => { const rooms = spaces.filter((s) => s.container_id === c.id); return { id: c.id, name: c.name, rooms: rooms.length, photos: rooms.reduce((t, s) => t + (count.get(s.id) ?? 0), 0) }; });
  const shared = spaces.filter((s) => s.owner_id !== userId);
  return <div className="grid gap-4"><div className="flex items-center justify-between gap-3"><h1>Your places</h1>{spaces.length > 0 && <Link className="btn" href="/map"><Icon name="map" />Home map</Link>}</div>
    <Places places={places} />
    {shared.length > 0 && <section className="mt-2 grid gap-3"><h2>Shared with you</h2><ul className="grid gap-3 sm:grid-cols-2">{shared.map((s) => <li key={s.id}><Link href={`/spaces/${s.id}`} className="card flex items-center gap-3"><span className="text-cyan"><Icon name="door" /></span><h3 className="min-w-0 break-words text-lg font-bold">{s.name}</h3></Link></li>)}</ul></section>}</div>;
}
