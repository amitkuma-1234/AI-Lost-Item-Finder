import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const OPEN = ["/", "/login", "/signup", "/forgot", "/auth", "/offline", "/privacy"];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const db = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list, headers) {
        for (const c of list) request.cookies.set(c.name, c.value);
        response = NextResponse.next({ request });
        for (const c of list) response.cookies.set(c.name, c.value, c.options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });
  // Keep this directly after creating the client: it refreshes the login.
  const { data } = await db.auth.getClaims();
  const path = request.nextUrl.pathname, open = OPEN.some((p) => path === p || (p !== "/" && path.startsWith(`${p}/`)));
  if (!data?.claims && !open) {
    if (path.startsWith("/api/")) return NextResponse.json({ error: "login" }, { status: 401 });
    const url = request.nextUrl.clone();
    url.pathname = "/login"; url.search = ""; url.searchParams.set("next", path);
    const to = NextResponse.redirect(url);
    for (const c of response.cookies.getAll()) to.cookies.set(c);
    return to;
  }
  return response;
}
export const config = { matcher: ["/((?!_next/static|_next/image|brand/|icons/|sw\\.js|manifest\\.webmanifest|robots\\.txt|sitemap\\.xml|opengraph-image|favicon\\.ico).*)"] };
