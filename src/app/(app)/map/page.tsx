import Link from "next/link";
import { Icon } from "@/components/icons";
import { MapEditor } from "@/components/map-editor";
import { getContainers, getLinks, getSpaces } from "@/lib/data";
import { roomNames } from "@/lib/rooms";
import { requireUser } from "@/lib/supabase/server";
export const metadata = { title: "Home map" };
export default async function MapPage() {
  const { db } = await requireUser(), [spaces, links, containers] = await Promise.all([getSpaces(db), getLinks(db), getContainers(db)]), names = roomNames(spaces, containers);
  return <div className="grid gap-5"><div className="flex items-center gap-2"><Link href="/spaces" aria-label="Back to places" className="-ml-2 grid size-11 place-items-center"><Icon name="back" /></Link><h1>Home map</h1></div><p className="text-soft">Tell Blifark how to walk between your rooms. It repeats only your words and never makes up doors or turns.</p>
    {spaces.length > 1 ? <MapEditor rooms={spaces.map((s) => ({ id: s.id, name: names.get(s.id)! }))} links={links} /> : <div className="card grid gap-3 text-center"><p>You need at least two rooms for a map.</p><Link className="btn btn-main" href="/spaces">Add a room</Link></div>}</div>;
}
