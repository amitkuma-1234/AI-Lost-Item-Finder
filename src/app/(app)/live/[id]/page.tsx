import { notFound } from "next/navigation";
import { LiveLook } from "@/components/live-look";
import { UUID } from "@/lib/api";
import { requireUser } from "@/lib/supabase/server";
import type { Lang } from "@/lib/types";
export const metadata = { title: "Live look" };
export default async function Live({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ lang?: string }> }) {
  const { id } = await params, { lang } = await searchParams; if (!UUID.test(id)) notFound();
  const { db } = await requireUser(), { data } = await db.from("detections").select("label").eq("id", id).maybeSingle(); if (!data) notFound();
  return <LiveLook id={id} name={data.label as string} lang={(["hi", "en", "hinglish"].includes(lang ?? "") ? lang : "hinglish") as Lang} />;
}
