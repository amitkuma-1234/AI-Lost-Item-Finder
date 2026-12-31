// npm run build. On Cloudflare's build machine (it sets WORKERS_CI) this makes the Cloudflare version, anywhere else the normal one.
import { spawnSync } from "node:child_process";
const cloud = process.env.WORKERS_CI === "1" || process.argv.includes("--cloudflare");
const need = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SITE_URL"].filter((k) => !process.env[k]?.trim());
if (cloud && need.length) {
  console.error(`\nSTOPPED: these are missing: ${need.join(", ")}.\nIn Cloudflare open your Worker > Settings > Build > Variables and secrets, add them, then press Retry build. See "Deploy" in README.md.\n`);
  process.exit(1);
}
process.exit(spawnSync(cloud ? "npx opennextjs-cloudflare build" : "npx next build", { shell: true, stdio: "inherit" }).status ?? 1);
