"use server";
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { confirmSighting, nameDetection } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";

export type Result = { error?: string; value?: string };
const uuid = z.uuid(), unit = z.number().min(0).max(1);
const KINDS = ["bedroom", "kitchen", "office", "car", "living", "study", "bathroom", "other"] as const;
type Db = Awaited<ReturnType<typeof requireUser>>["db"];
/** Runs one change; row-level security decides whether it is allowed. */
async function change(run: (db: Db, userId: string) => Promise<{ error: { message: string } | null } | string | void>): Promise<Result> {
  const { db, userId } = await requireUser();
  try {
    const r = await run(db, userId);
    if (typeof r === "string") return { value: r };
    if (r?.error) { console.error(r.error.message); return { error: "That could not be saved. Please try again." }; }
    revalidatePath("/", "layout");
    return {};
  } catch (e) { console.error(e); return { error: "That could not be saved. Please try again." }; }
}
const title = z.string().trim().min(1).max(40);
export async function addContainer(name: string) {
  return change(async (db) => { const { data, error } = await db.from("containers").insert({ name: title.parse(name) }).select("id").single(); if (error) return { error }; revalidatePath("/", "layout"); return data.id as string; });
}
export async function renameContainer(id: string, name: string) { return change(async (db) => db.from("containers").update({ name: title.parse(name) }).eq("id", uuid.parse(id))); }
export async function addSpace(name: string, kind: string, container: string) { return change(async (db) => db.from("spaces").insert({ name: title.parse(name), kind: z.enum(KINDS).catch("other").parse(kind), container_id: uuid.parse(container) })); }
export async function moveSpace(id: string, container: string) { return change(async (db) => db.from("spaces").update({ container_id: uuid.parse(container) }).eq("id", uuid.parse(id))); }
export async function renameSpace(id: string, name: string) { return change(async (db) => db.from("spaces").update({ name: z.string().trim().min(1).max(40).parse(name) }).eq("id", uuid.parse(id))); }
export async function removePhoto(id: string) {
  return change(async (db) => {
    // Delete the row first: row-level security refuses it for someone else's photo, and then the file stays too.
    const { data, error } = await db.from("photos").delete().eq("id", uuid.parse(id)).select("path").maybeSingle();
    if (error) return { error };
    if (!data) return { error: { message: "not allowed" } };
    return db.storage.from("photos").remove([data.path as string]);
  });
}
/** Files first, then rows, so that no file is left behind without an owner. */
async function deleteRoom(db: Db, id: string): Promise<{ error: { message: string } | null }> {
  for (;;) {
    const { data, error } = await db.from("photos").select("path").eq("space_id", id).limit(500);
    if (error) return { error };
    if (!data.length) break;
    const files = await db.storage.from("photos").remove(data.map((p) => p.path as string));
    if (files.error) return files;
    const rows = await db.from("photos").delete().in("path", data.map((p) => p.path));
    if (rows.error) return rows;
  }
  return db.from("spaces").delete().eq("id", id);
}
export async function removeSpace(id: string, container: string): Promise<Result> {
  const r = await change(async (db) => deleteRoom(db, uuid.parse(id)));
  if (!r.error) redirect(`/containers/${uuid.parse(container)}`);
  return r;
}
export async function removeContainer(id: string): Promise<Result> {
  const r = await change(async (db) => {
    const { data, error } = await db.from("spaces").select("id").eq("container_id", uuid.parse(id));
    if (error) return { error };
    for (const s of data) { const gone = await deleteRoom(db, s.id as string); if (gone.error) return gone; }
    return db.from("containers").delete().eq("id", id);
  });
  if (!r.error) redirect("/spaces");
  return r;
}
export async function leaveSpace(id: string): Promise<Result> { const r = await change(async (db, me) => db.from("space_members").delete().eq("space_id", uuid.parse(id)).eq("user_id", me)); if (!r.error) redirect("/spaces"); return r; }
export async function removeMember(space: string, user: string) { return change(async (db) => db.from("space_members").delete().eq("space_id", uuid.parse(space)).eq("user_id", uuid.parse(user))); }
export async function createInvite(space: string) {
  return change(async (db) => {
    const token = randomBytes(24).toString("base64url"); // only its hash is stored
    const { error } = await db.from("space_invites").insert({ space_id: uuid.parse(space), token_hash: createHash("sha256").update(token).digest("hex") });
    return error ? { error } : `/invite/${token}`;
  });
}
const Det = z.object({ label: z.string().trim().min(1).max(80), box: z.object({ x: unit, y: unit, w: unit.gt(0), h: unit.gt(0) }) });
export async function addDetection(photo: string, input: z.infer<typeof Det>) {
  return change(async (db) => {
    const v = Det.parse(input), { data: p, error } = await db.from("photos").select("id,space_id,taken_at").eq("id", uuid.parse(photo)).single();
    if (error) return { error };
    return db.from("detections").insert({ photo_id: p.id, space_id: p.space_id, label: v.label, ...v.box, source: "manual", confidence: 1, seen_at: p.taken_at });
  });
}
export async function editDetection(id: string, input: z.infer<typeof Det>) {
  return change(async (db) => {
    const v = Det.parse(input), { data: old, error } = await db.from("detections").select("label").eq("id", uuid.parse(id)).single();
    if (error) return { error };
    // A corrected label makes the AI's Hindi name and synonyms wrong, so they go too.
    return db.from("detections").update({ label: v.label, ...v.box, source: "manual", confidence: 1, ...(old.label !== v.label && { label_hi: "", synonyms: [] }) }).eq("id", id);
  });
}
export async function removeDetection(id: string) { return change(async (db) => db.from("detections").delete().eq("id", uuid.parse(id))); }
export async function setItemName(detection: string, name: string) { return change(async (db) => { await nameDetection(db, uuid.parse(detection), name); }); }
export async function editItem(id: string, v: { name?: string; carry?: boolean }) { return change(async (db) => db.from("items").update(z.object({ name: z.string().trim().min(1).max(60).optional(), carry: z.boolean().optional() }).parse(v)).eq("id", uuid.parse(id))); }
export async function removeItem(id: string) { return change(async (db) => db.from("items").delete().eq("id", uuid.parse(id))); }
export async function answerMove(item: string, detection: string, same: boolean) {
  return change(async (db) => {
    if (same) {
      await confirmSighting(db, uuid.parse(item), uuid.parse(detection));
      // Other candidates from the same photo cannot be this item as well.
      const { data } = await db.from("detections").select("photo_id").eq("id", detection).single();
      const { data: rest } = await db.from("detections").select("id").eq("photo_id", data?.photo_id).neq("id", detection);
      return db.from("item_sightings").update({ status: "rejected" }).eq("item_id", item).eq("status", "pending").in("detection_id", (rest ?? []).map((r) => r.id));
    }
    return db.from("item_sightings").update({ status: "rejected" }).eq("item_id", uuid.parse(item)).eq("detection_id", uuid.parse(detection));
  });
}
export async function saveLink(from: string, to: string, hint: string) { return change(async (db) => db.from("space_links").upsert({ from_space: uuid.parse(from), to_space: uuid.parse(to), hint: z.string().trim().min(1).max(160).parse(hint) })); }
export async function removeLink(from: string, to: string) { return change(async (db, me) => db.from("space_links").delete().eq("owner_id", me).eq("from_space", uuid.parse(from)).eq("to_space", uuid.parse(to))); }
export async function saveProfile(display_name: string, lang: string) { return change(async (db, me) => db.from("profiles").update({ display_name: display_name.trim().slice(0, 60), lang: z.enum(["auto", "hi", "en", "hinglish"]).parse(lang) }).eq("id", me)); }
export async function acceptInvite(token: string): Promise<Result> {
  const { db } = await requireUser(), { data, error } = await db.rpc("accept_invite", { token });
  if (error) return { error: "This invite has expired or was already used. Ask for a new link." };
  revalidatePath("/", "layout"); redirect(`/spaces/${data}`);
}
