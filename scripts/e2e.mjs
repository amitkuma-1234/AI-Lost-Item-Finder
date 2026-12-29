// Runs the app and the stand-in AI server, then the browser tests. Needs: npx supabase start
import { execSync, spawn } from "node:child_process";
import { connect } from "node:net";
const env = Object.fromEntries(execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").map((l) => l.match(/^(\w+)="?(.*?)"?\r?$/)).filter(Boolean).map((m) => [m[1], m[2]]));
const vars = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: env.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.PUBLISHABLE_KEY ?? env.ANON_KEY, SUPABASE_SECRET_KEY: env.SECRET_KEY ?? env.SERVICE_ROLE_KEY, NEXT_PUBLIC_SITE_URL: "http://localhost:3187", ANTHROPIC_API_KEY: "test", AI_PROVIDER: "anthropic", AI_MODEL: "", ANTHROPIC_BASE_URL: "http://127.0.0.1:4010" };
const sh = (cmd) => execSync(cmd, { stdio: "inherit", env: vars });
for (const port of [3187, 4010]) if (await new Promise((r) => { const c = connect(port, "localhost", () => { c.destroy(); r(true); }).on("error", () => r(false)); })) { console.error(`Port ${port} is used by another program. Close it and try again.`); process.exit(1); }
if (!process.argv.includes("--no-build")) sh("npx next build");
const kids = [spawn(process.execPath, ["e2e/ai-server.mjs"], { stdio: "inherit", env: vars }), spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3187"], { stdio: "inherit", env: vars })];
let code = 0;
try {
  for (let i = 0; ; i++) { try { if ((await fetch("http://localhost:3187/offline")).ok) break; } catch { /* still starting */ } if (i > 60) throw new Error("The app did not start"); await new Promise((r) => setTimeout(r, 500)); }
  sh(`npx playwright test ${process.argv.slice(2).filter((a) => a !== "--no-build").join(" ")}`);
} catch (e) { console.error(e.message); code = 1; } finally { for (const k of kids) k.kill(); }
process.exit(code);
