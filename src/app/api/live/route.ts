import { NextResponse } from "next/server";
import { locate } from "@/lib/ai";
import { fail, guarded, quota, UUID } from "@/lib/api";
import { cleanPhoto } from "@/lib/images";
import type { Detection } from "@/lib/types";

export const maxDuration = 60;
/** One camera frame. Nothing is stored. */
export async function POST(req: Request) {
  return guarded(req, async (db) => {
    if (Number(req.headers.get("content-length") ?? 0) > 1_000_000) return fail("Frame too large.", 413);
    const form = await req.formData().catch(() => null), file = form?.get("file"), id = String(form?.get("detection_id") ?? "");
    if (!(file instanceof File) || !UUID.test(id)) return fail("Bad request.", 400);
    const { data } = await db.from("detections").select("label,appearance,area,spot").eq("id", id).maybeSingle();
    if (!data) return fail("This item is no longer saved.", 404);
    let img;
    try { img = await cleanPhoto(Buffer.from(await file.arrayBuffer()), 1024); } catch { return fail("Bad frame.", 415); }
    if (!(await quota(db, "live"))) return fail("Live look limit reached. Try again later.", 429);
    const d = data as Pick<Detection, "label" | "appearance" | "area" | "spot">;
    return NextResponse.json(await locate(img, { label: d.label, appearance: d.appearance, area: d.area?.en ?? "", spot: d.spot?.en ?? "" }));
  });
}
