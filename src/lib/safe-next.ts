/** Only paths inside this app, so a link cannot send someone to another site after login. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/")) return "/spaces";
  try { const u = new URL(next, "https://app.invalid"); return u.host === "app.invalid" && !next.includes("\\") ? u.pathname + u.search : "/spaces"; } catch { return "/spaces"; }
}
