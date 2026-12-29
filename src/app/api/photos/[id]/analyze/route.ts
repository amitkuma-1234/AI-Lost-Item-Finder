import { NextResponse } from "next/server";
import { AiError, compare, detect, type Img } from "@/lib/ai";
import { fail, guarded, quota, UUID } from "@/lib/api";
import { getDetections, getItems, getSightings } from "@/lib/data";
import { crop } from "@/lib/images";
import { candidates, decide, type Verdict } from "@/lib/matching";
import { itemHistory } from "@/lib/search";
import type { Db } from "@/lib/supabase/server";
import type { Detection, Photo } from "@/lib/types";

export const maxDuration = 120;

async function load(db: Db, p: Pick<Photo, "path" | "width" | "height">): Promise<Img> {
  const { data, error } = await db.storage.from("photos").download(p.path);
  if (error) throw error;
  return { data: Buffer.from(await data.arrayBuffer()), width: p.width, height: p.height };
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(req, async (db) => {
    const { id } = await params;
    if (!UUID.test(id)) return fail("Photo not found.", 404);
    // Claim the photo so two tabs cannot analyse it twice. A claim older than 3 minutes is treated as crashed.
    const stale = new Date(Date.now() - 180_000).toISOString();
    const { data: photo } = await db.from("photos").update({ status: "analyzing", error: null, claimed_at: new Date().toISOString() })
      .eq("id", id).or(`status.in.(pending,failed),and(status.eq.analyzing,claimed_at.lt.${stale})`).select("id,space_id,path,width,height,taken_at,spaces(name)").maybeSingle();
    if (!photo) return fail("This photo is already being checked.", 409);
    const failed = async (error: string) => { await db.from("photos").update({ status: "failed", error }).eq("id", id); };
    try {
      if (!(await quota(db, "detect"))) { const m = "You have reached the photo limit for now. Try again later."; await failed(m); return fail(m, 429); }
      const img = await load(db, photo);
      const room = (photo.spaces as unknown as { name: string } | null)?.name ?? "room";
      const found = await detect(img, room);
      await db.from("detections").delete().eq("photo_id", id).eq("source", "ai");
      let fresh: Detection[] = [];
      if (found.length) {
        const { data, error } = await db.from("detections").insert(found.map((f) => ({ ...f, photo_id: id, space_id: photo.space_id, seen_at: photo.taken_at }))).select();
        if (error) throw error;
        fresh = data as Detection[];
      }
      const moved = await followItems(db, img, fresh, id).catch((e) => { console.error("follow", e); return { moved: 0, ask: 0 }; });
      await db.from("photos").update({ status: "ready" }).eq("id", id);
      return NextResponse.json({ found: found.length, ...moved });
    } catch (e) {
      await failed(e instanceof AiError && e.code === "config" ? "The AI service is not set up correctly." : "Could not check this photo. Tap to try again.");
      throw e;
    }
  });
}

/** Looks for the user's named items among the new detections. */
async function followItems(db: Db, img: Img, fresh: Detection[], photoId: string) {
  const [items, sightings, all] = await Promise.all([getItems(db), getSightings(db), getDetections(db)]);
  const taken = new Set<string>(); let moved = 0, ask = 0;
  for (const item of items) {
    const last = itemHistory(item.id, all, sightings).find((d) => d.photo_id !== photoId);
    if (!last) continue;
    const list = candidates(last, fresh, taken).slice(0, 5);
    if (!list.length) continue;
    const { data: old } = await db.from("photos").select("path,width,height").eq("id", last.photo_id).maybeSingle();
    if (!old) continue;
    const known = await crop(await load(db, old), last);
    const results: { id: string; verdict: Verdict }[] = [];
    for (const c of list) {
      // Without quota we cannot tell, so the user is asked instead.
      const verdict: Verdict = (await quota(db, "compare")) ? await compare(known, await crop(img, c), last.appearance).catch((): Verdict => ({ same: "unsure", confidence: 0.5 })) : { same: "unsure", confidence: 0.5 };
      results.push({ id: c.id, verdict });
    }
    const d = decide(results);
    const rows = d.link ? [{ item_id: item.id, detection_id: d.link, status: "confirmed", score: 1 }] : d.ask.map((a) => ({ item_id: item.id, detection_id: a.id, status: "pending", score: a.score }));
    if (!rows.length) continue;
    const { error } = await db.from("item_sightings").insert(rows);
    if (error) throw new Error(error.message);
    if (d.link) { taken.add(d.link); moved++; } else ask++;
  }
  return { moved, ask };
}
