import Link from "next/link";
import { itemPlaces } from "@/lib/places";
import { requireUser } from "@/lib/supabase/server";
export const metadata = { title: "Before I leave" };
export default async function Leaving() {
  const { db } = await requireUser(), carry = (await itemPlaces(db)).list.filter((x) => x.item.carry);
  return <div className="grid gap-5"><div><h1>Before I leave</h1><p className="mt-1 text-soft">Where your everyday things were last seen. Tap one to be guided to it.</p></div>
    {carry.length ? <ul className="grid gap-3">{carry.map(({ item, places: [p] }) => <li key={item.id}>{p ? <Link className="card block" href={`/guide/${p.detection.id}`}><h2>{item.name}</h2><p>{p.room}{p.detection.spot?.en && `: ${p.detection.spot.en}`}</p><p className="text-soft">Seen {p.when}</p></Link> : <div className="card"><h2>{item.name}</h2><p className="text-soft">No photo yet</p></div>}</li>)}</ul>
      : <div className="card grid gap-3 p-6 text-center"><h2>Build your leaving list</h2><p className="text-soft">In My things, tick “I take this when I leave home” for your keys, wallet, ID and glasses.</p><Link className="btn btn-main" href="/items">Open My things</Link></div>}</div>;
}
