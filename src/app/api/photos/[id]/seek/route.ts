import { NextResponse } from "next/server";
import { z } from "zod";
import { confirms, detect } from "@/lib/ai";
import { fail, guarded, quota, UUID } from "@/lib/api";
import { iou } from "@/lib/boxes";
import { getDetections, loadPhoto } from "@/lib/data";
import { crop } from "@/lib/images";
import { contentWords } from "@/lib/words";

export const maxDuration = 120;
const Body = z.object({ text: z.string().trim().min(1).max(120) });

/** Looks at a photo again, closely, for one thing that was not found. What turns up is saved like any other thing. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guarded(req, async (db) => {
    const { id } = await params, body = Body.safeParse(await req.json().catch(() => null));
    if (!UUID.test(id)) return fail("Photo not found.", 404);
    if (!body.success) return fail("I did not understand that.", 400);
    const { data: photo } = await db.from("photos").select("id,space_id,path,width,height,taken_at,spaces(name)").eq("id", id).eq("status", "ready").maybeSingle();
    if (!photo) return fail("Photo not found.", 404);
    if (!(await quota(db, "chat"))) return fail("You have asked a lot for now. Try again later.", 429);
    const img = await loadPhoto(db, photo), seen = (await detect(img, (photo.spaces as unknown as { name: string } | null)?.name ?? "room", body.data.text)).slice(0, 3), known = seen.length ? await getDetections(db, id) : [];
    // Each find is checked up close, because a wrong place is worse than none.
    const sure = await Promise.all(seen.map(async (f) => confirms(await crop(img, f), await crop(img, { x: Math.max(0, f.x - f.w), y: Math.max(0, f.y - f.h), w: f.w * 3, h: f.h * 3 }), body.data.text, known.filter((d) => iou(d, f) > 0.1).map((d) => d.label))));
    const found = seen.filter((_, i) => sure[i]);
    if (found.length) {
      const asked = contentWords(body.data.text).join(" ").slice(0, 60); // so that the same words find it next time
      const { error } = await db.from("detections").insert(found.map((f) => ({ ...f, synonyms: [...new Set([...f.synonyms, asked])].filter(Boolean), photo_id: id, space_id: photo.space_id, seen_at: photo.taken_at })));
      if (error) throw new Error(error.message);
    }
    return NextResponse.json({ found: found.length });
  });
}
