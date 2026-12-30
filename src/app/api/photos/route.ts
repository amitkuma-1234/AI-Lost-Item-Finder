import { NextResponse } from "next/server";
import { fail, guarded, UUID } from "@/lib/api";
import { cleanPhoto } from "@/lib/images";
import { ANGLES } from "@/lib/rooms";

export const maxDuration = 30;
const MAX = 4_400_000; // the browser shrinks photos first; Vercel stops bodies at 4.5 MB

export async function POST(req: Request) {
  return guarded(req, async (db) => {
    if (Number(req.headers.get("content-length") ?? 0) > MAX + 10_000) return fail("This photo is too large.", 413);
    const form = await req.formData().catch(() => null), file = form?.get("file"), space = String(form?.get("space_id") ?? "");
    if (!(file instanceof File) || !UUID.test(space)) return fail("Choose a photo and a room.", 400);
    if (file.size > MAX) return fail("This photo is too large.", 413);
    let img;
    try { img = await cleanPhoto(Buffer.from(await file.arrayBuffer())); } catch { return fail("This file is not a photo we can read. Use JPG, PNG or WebP.", 415); }
    const t = Date.parse(String(form?.get("taken_at") ?? "")), taken = Number.isFinite(t) && t <= Date.now() && t > Date.UTC(2000, 0) ? new Date(t) : new Date();
    const angle = ANGLES.find((a) => a === form?.get("angle")) ?? null;
    const { data: row, error } = await db.from("photos").insert({ space_id: space, width: img.width, height: img.height, taken_at: taken.toISOString(), angle }).select("id,path").single();
    if (error) return fail("You cannot add photos to this room.", 403);
    const up = await db.storage.from("photos").upload(row.path, img.data, { contentType: "image/jpeg" });
    if (up.error) { await db.from("photos").delete().eq("id", row.id); throw up.error; }
    return NextResponse.json({ id: row.id }, { status: 201 });
  });
}
