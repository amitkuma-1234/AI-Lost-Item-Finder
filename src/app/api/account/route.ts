import { createClient as admin } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { fail, guarded } from "@/lib/api";

export const maxDuration = 60;
/** Deletes every file and row of the logged-in user, then the login itself. */
export async function DELETE(req: Request) {
  return guarded(req, async (db, userId) => {
    const key = process.env.SUPABASE_SECRET_KEY;
    if (!key) return fail("Account deletion is not set up on this server.", 503);
    const root = admin(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false, autoRefreshToken: false } });
    // Photos in my spaces (anyone's), and my photos in spaces shared with me.
    const { data: mine, error } = await root.from("spaces").select("id").eq("owner_id", userId);
    if (error) throw error;
    const spaces = (mine ?? []).map((s) => s.id as string);
    for (;;) {
      const q = root.from("photos").select("id,path").limit(500);
      const { data: photos, error: e } = await (spaces.length ? q.or(`owner_id.eq.${userId},space_id.in.(${spaces.join(",")})`) : q.eq("owner_id", userId));
      if (e) throw e;
      if (!photos?.length) break;
      const files = await root.storage.from("photos").remove(photos.map((p) => p.path as string));
      if (files.error) throw files.error; // stop before losing track of files that still exist
      const rows = await root.from("photos").delete().in("id", photos.map((p) => p.id));
      if (rows.error) throw rows.error;
    }
    const { error: gone } = await root.auth.admin.deleteUser(userId);
    if (gone) throw gone;
    await db.auth.signOut({ scope: "local" });
    return NextResponse.json({ ok: true });
  });
}
