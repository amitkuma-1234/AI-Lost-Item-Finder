// npm run build. On Cloudflare's build machine (it sets WORKERS_CI) this makes the Cloudflare version, anywhere else the normal one.
import { spawnSync } from "node:child_process";
const cloud = process.env.WORKERS_CI === "1" || process.argv.includes("--cloudflare"), env = { ...process.env };
const need = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"].filter((k) => !env[k]?.trim());
if (cloud && need.length) {
  console.warn(`\nNOTE: missing: ${need.join(", ")}. The site is built, but logging in is switched off until the database is connected.\nAdd them in Cloudflare under your Worker > Settings > Build > Variables and secrets, then press Retry build.\n`);
  env.NEXT_PUBLIC_SUPABASE_URL = "https://not-connected.invalid"; env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "none"; // seen by auth-form.tsx
}
process.exit(spawnSync(cloud ? "npx opennextjs-cloudflare build" : "npx next build", { shell: true, stdio: "inherit", env }).status ?? 1);
