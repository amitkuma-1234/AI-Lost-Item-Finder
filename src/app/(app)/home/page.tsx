import Link from "next/link";
import { Finder } from "@/components/finder";
import { Logo } from "@/components/logo";
import { getContainers, getItems, getPhotos, getSightings, getSpaces } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";
import type { LangSetting } from "@/lib/types";
export const metadata = { title: "Find" };
const STALE = 14;
export default async function Home() {
  const { db, userId } = await requireUser();
  const [profile, spaces, photos, items, sightings, containers] = await Promise.all([db.from("profiles").select("display_name,lang").eq("id", userId).single(), getSpaces(db), getPhotos(db), getItems(db), getSightings(db), getContainers(db)]);
  const pending = new Set(sightings.filter((s) => s.status === "pending").map((s) => s.item_id)).size;
  const newest = new Map<string, number>(); for (const p of photos) newest.set(p.space_id, Math.max(newest.get(p.space_id) ?? 0, Date.parse(p.taken_at)));
  // eslint-disable-next-line react-hooks/purity -- rendered on the server for each request
  const now = Date.now(), old = spaces.map((s) => ({ s, days: Math.floor((now - (newest.get(s.id) ?? now)) / 864e5) })).filter((x) => x.days >= STALE).sort((a, b) => b.days - a.days)[0];
  return <><div className="mb-6 flex justify-center"><Logo className="h-8" /></div>
    {pending > 0 && <Link href="/items" className="card mb-4 block border-violet">{pending === 1 ? "One of your things may have moved." : `${pending} of your things may have moved.`} <b className="text-violet">Check now</b></Link>}
    {old && <Link href={`/spaces/${old.s.id}`} className="card mb-4 block">{old.s.name} was last photographed {old.days} days ago. <b className="text-cyan">Take a new photo</b></Link>}
    {photos.length ? <Finder places={containers} name={profile.data?.display_name.split(" ")[0] ?? ""} setting={(profile.data?.lang ?? "auto") as LangSetting} examples={items.length ? items.slice(0, 3).map((i) => `Meri ${i.name} kahan hai?`) : ["Meri key kahan hai?", "Where is my wallet?", "Mera chashma kahan hai?"]} />
      : <div className="card grid gap-4 p-6 text-center"><h1>Show me your home first</h1><p className="text-soft">Add a place such as Home, then its rooms, and scan each room with the camera. After that you can ask where anything is.</p><Link className="btn btn-main" href="/spaces">Add my first place</Link></div>}</>;
}
