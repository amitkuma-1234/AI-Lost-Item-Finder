import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";

export async function createClient() {
  const store = await cookies();
  return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try { for (const c of list) store.set(c.name, c.value, c.options); } catch { /* Server Components cannot set cookies; proxy.ts refreshes them. */ }
      },
    },
  });
}
export type Db = Awaited<ReturnType<typeof createClient>>;

/** The verified user id, or null. getClaims checks the token's signature; getSession would not. */
export const session = cache(async () => {
  const db = await createClient();
  const { data } = await db.auth.getClaims();
  return { db, userId: (data?.claims.sub as string | undefined) ?? null, email: (data?.claims.email as string | undefined) ?? "" };
});
export async function requireUser() {
  const s = await session();
  if (!s.userId) redirect("/login");
  return { ...s, userId: s.userId };
}
