// Runs the app on this computer with the local Supabase, without any online account. Run: npm run local
// With an AI key in .env.local it uses that service. Without one it uses the offline detector (npm run model), or marking by hand.
import { execSync, spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { createServer } from "node:net";
import { parseEnv } from "node:util";
const saved = existsSync(".env.local") ? parseEnv(readFileSync(".env.local", "utf8")) : {}, has = (k) => (process.env[k] || saved[k] || "").trim();
const offline = has("AI_PROVIDER") === "local" || !(has("ANTHROPIC_API_KEY") || has("GEMINI_API_KEY")), model = existsSync("models/owlv2-base-patch16-ensemble/onnx/model_quantized.onnx");
// The address is 127.0.0.1 because another project may answer on "localhost" at the same port.
const free = (port) => new Promise((ok) => { const s = createServer().once("error", () => ok(false)).once("listening", () => s.close(() => ok(true))); s.listen(port, "127.0.0.1"); });
const pick = async (port) => { while (!(await free(port))) port++; return port; };
const port = await pick(Number(process.env.PORT) || 3000), url = `http://127.0.0.1:${port}`;
const works = (cmd) => { try { execSync(cmd, { stdio: "ignore", timeout: 20_000 }); return true; } catch { return false; } };
if (!works("docker info")) {
  const desktop = [`${process.env.LOCALAPPDATA}/Programs/DockerDesktop`, `${process.env.ProgramFiles}/Docker/Docker`].map((d) => `${d}/Docker Desktop.exe`).find(existsSync);
  if (!desktop) { console.error("Start Docker first, then run this again."); process.exit(1); }
  console.log("Starting Docker. This can take a few minutes."); execSync(`start "" "${desktop}"`, { stdio: "ignore", shell: "cmd.exe" }); // on its own, so that closing this window leaves Docker running
  for (let i = 0; !works("docker info"); i++) { if (i > 60) { console.error("Docker did not start. Open Docker Desktop, then run this again."); process.exit(1); } await new Promise((ok) => setTimeout(ok, 4000)); }
}
console.log("Starting the local database."); execSync("npx supabase start -x realtime,imgproxy,studio,postgres-meta,logflare,vector,edge-runtime,supavisor", { stdio: ["ignore", "ignore", "inherit"] });
execSync("npx supabase migration up --local", { stdio: ["ignore", "ignore", "inherit"] }); // adds new tables, keeps the data
const env = Object.fromEntries(execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").map((l) => l.match(/^(\w+)="?(.*?)"?\r?$/)).filter(Boolean).map((m) => [m[1], m[2]]));
const vars = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: env.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.PUBLISHABLE_KEY, SUPABASE_SECRET_KEY: env.SECRET_KEY, NEXT_PUBLIC_SITE_URL: url };
execSync("npx next build", { stdio: "inherit", env: vars });
const children = [];
if (offline && model) {
  const at = await pick(4020); Object.assign(vars, { AI_PROVIDER: has("GROQ_API_KEY") ? "groq" : "local", LOCAL_DETECTOR_URL: `http://127.0.0.1:${at}` });
  children.push(spawn(process.execPath, ["detector/server.mjs"], { stdio: "inherit", env: { ...process.env, DETECTOR_PORT: String(at) } }));
}
console.log(offline ? (model ? (has("GROQ_API_KEY") ? "Finding things with Groq and the detector on this computer." : "Finding things with the offline detector. It is less accurate than an AI key.") : "No AI key: mark things by hand, or run npm run model first.") : "Finding things with the AI key from .env.local.");
const app = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(port), "-H", "127.0.0.1"], { stdio: "inherit", env: vars });
children.push(app); console.log(`\nOpen ${url}\n`);
if (process.argv.includes("--open") && process.platform === "win32") for (let i = 0; i < 300; i++) { if (await fetch(url).then((x) => x.ok, () => false)) { spawn(`${process.env.SystemRoot ?? "C:/Windows"}/explorer.exe`, [url], { stdio: "ignore" }).on("error", () => {}); break; } await new Promise((ok) => setTimeout(ok, 1000)); }
const stop = () => children.forEach((c) => c.kill());
app.on("exit", stop); process.on("SIGINT", stop); process.on("SIGTERM", stop); process.on("exit", stop);
