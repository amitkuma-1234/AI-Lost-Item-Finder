import { notFound } from "next/navigation";
import { Guide } from "@/components/guide";
import { when } from "@/lib/answers";
import { UUID } from "@/lib/api";
import { getContainers, getDetections, getItems, getLinks, getSightings, getSpaces, signedUrls } from "@/lib/data";
import { buildSteps } from "@/lib/navigation";
import { roomNames, SIDE } from "@/lib/rooms";
import { itemHistory, search } from "@/lib/search";
import { requireUser } from "@/lib/supabase/server";
import type { Lang, LangSetting, Photo } from "@/lib/types";
import { contentWords } from "@/lib/words";
export const metadata = { title: "Guide" };
export default async function GuidePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string; from?: string }> }) {
  const { id } = await params, q = await searchParams; if (!UUID.test(id)) notFound();
  const { db, userId } = await requireUser(), [detections, items, sightings, links, spaces, containers, profile] = await Promise.all([getDetections(db), getItems(db), getSightings(db), getLinks(db), getSpaces(db), getContainers(db), db.from("profiles").select("lang").eq("id", userId).single()]);
  const d = detections.find((x) => x.id === id); if (!d) notFound();
  const { data } = await db.from("photos").select("id,path,width,height,angle").eq("id", d.photo_id).single(), photo = data as Pick<Photo, "id" | "path" | "width" | "height" | "angle">;
  const setting = (profile.data?.lang ?? "auto") as LangSetting, lang: Lang = q.lang === "hi" || q.lang === "en" || q.lang === "hinglish" ? q.lang : setting === "auto" ? "en" : setting;
  const item = items.find((i) => sightings.some((s) => s.item_id === i.id && s.detection_id === id && s.status === "confirmed")), rooms = roomNames(spaces, containers), room = (s: string) => rooms.get(s) ?? "";
  const name = item?.name ?? (lang === "hi" && d.label_hi ? d.label_hi : d.label), from = spaces.some((s) => s.id === q.from) ? q.from! : null;
  const steps = buildSteps({ detection: d, name: name[0].toUpperCase() + name.slice(1), room: room(d.space_id), lang, links, from, side: photo.angle && SIDE[photo.angle], others: detections });
  const others = item ? itemHistory(item.id, detections, sightings) : (({ hits, older }) => [...hits, ...older].map((h) => h.detection))(search(contentWords(d.label), detections, items, sightings));
  const linked = new Set(links.map((l) => l.from_space));
  return <Guide key={from ?? "none"} id={id} title={name} seen={when(d.seen_at, lang)} place={room(d.space_id)} sure={d.source === "manual" ? null : d.confidence} steps={steps} lang={lang} setting={setting} from={from} photo={{ url: (await signedUrls(db, [photo])).get(photo.id) ?? null, width: photo.width, height: photo.height }}
    rooms={spaces.filter((s) => linked.has(s.id) && s.id !== d.space_id).map((s) => ({ id: s.id, name: room(s.id) }))} older={others.filter((o) => o.id !== id).slice(0, 6).map((o) => ({ id: o.id, text: `${room(o.space_id)}, ${when(o.seen_at, "en")}` }))} />;
}
