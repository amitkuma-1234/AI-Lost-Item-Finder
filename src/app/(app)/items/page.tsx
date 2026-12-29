import { ItemCard, MoveQuestion } from "@/components/items";
import { itemPlaces } from "@/lib/places";
import { requireUser } from "@/lib/supabase/server";
export const metadata = { title: "My things" };
export default async function Items() {
  const { db } = await requireUser(), { list, questions } = await itemPlaces(db);
  return <div className="grid gap-5"><h1>My things</h1>{questions.map((q) => <MoveQuestion key={q.item.id + q.now.detection.id} {...q} />)}
    {list.length ? list.map((x) => <ItemCard key={x.item.id} {...x} />) : <div className="card p-6 text-center"><h2>Nothing named yet</h2><p className="mt-2 text-soft">Find something, then tap “Name it” or say “yeh meri car key hai”. Blifark then follows it from photo to photo.</p></div>}</div>;
}
