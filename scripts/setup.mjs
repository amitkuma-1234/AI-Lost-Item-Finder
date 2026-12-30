// Fills .env.local, checks every key and creates the database. Run: npm run setup (or npm run setup -- --check)
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const FILE = ".env.local", checkOnly = process.argv.includes("--check");
const say = (ok, text) => console.log(`${ok ? "  OK  " : "  X   "}${text}`);
let text = existsSync(FILE) ? readFileSync(FILE, "utf8").replace(/^\uFEFF/, "") : readFileSync(".env.example", "utf8");
const get = (k) => { const v = (text.match(new RegExp(`^[ \\t]*${k}[ \\t]*=(.*)$`, "m"))?.[1] ?? "").trim().replace(/^(["'])(.*)\1$/, "$2"); return /YOUR-PROJECT|\.\.\.$/.test(v) ? "" : v; };
const put = (k, v) => { const line = `${k}=${v}`, re = new RegExp(`^[ \\t]*${k}[ \\t]*=.*$`, "m"); text = re.test(text) ? text.replace(re, () => line) : `${text.trimEnd()}\n${line}\n`; writeFileSync(FILE, text); };

const FIELDS = {
  NEXT_PUBLIC_SUPABASE_URL: { ask: "Supabase project URL (https://....supabase.co)", ok: (v) => /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(v) || /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(v), hint: "It looks like https://abcdefghijklmnopqrst.supabase.co" },
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: { ask: "Supabase publishable key (sb_publishable_...)", ok: (v) => /^sb_publishable_\S{10,}$/.test(v), hint: "It starts with sb_publishable_" },
  SUPABASE_SECRET_KEY: { ask: "Supabase secret key (sb_secret_..., hidden while you paste)", ok: (v) => /^sb_secret_\S{10,}$/.test(v), hint: "It starts with sb_secret_", secret: true },
};
const lines = [], waiting = []; let ended = false, hidden = false;
const rl = checkOnly ? null : createInterface({ input: process.stdin, output: process.stdout, terminal: process.stdin.isTTY });
if (rl) {
  const write = rl._writeToOutput?.bind(rl); // hides secrets while they are typed or pasted
  if (write) rl._writeToOutput = (s) => { if (!hidden) write(s); };
  rl.on("line", (l) => { const w = waiting.shift(); if (w) w(l); else lines.push(l); });
  rl.on("close", () => { ended = true; for (const w of waiting) w(null); });
}
async function ask(question, secret) {
  process.stdout.write(`\n${question}\n> `); hidden = Boolean(secret);
  const line = lines.length ? lines.shift() : ended ? null : await new Promise((r) => waiting.push(r));
  hidden = false; if (secret) console.log();
  if (line === null) { console.log("\nStopped. What you entered so far is saved. Run it again to continue."); process.exit(1); }
  return line.trim().replace(/^(["'])(.*)\1$/, "$2").replace(/\/$/, "");
}
const call = async (url, headers) => { try { const r = await fetch(url, { headers, signal: AbortSignal.timeout(15_000) }); return { status: r.status, body: await r.json().catch(() => null) }; } catch { return { status: 0, body: null }; } };
const why = (s) => (s === 0 ? "no connection, or the address is wrong" : s === 401 || s === 403 || s === 400 ? "the key was not accepted" : `error ${s}`);

async function checkKeys() {
  const url = get("NEXT_PUBLIC_SUPABASE_URL"), pub = get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), secret = get("SUPABASE_SECRET_KEY"), bad = [];
  for (const [k, f] of Object.entries(FIELDS)) if (!f.ok(get(k))) { say(false, `${k}: ${get(k) ? "wrong format" : "empty"}. ${f.hint}`); bad.push(k); }
  if (!bad.length) {
    const a = await call(`${url}/auth/v1/settings`, { apikey: pub }), b = await call(`${url}/auth/v1/admin/users?per_page=1`, { apikey: secret });
    say(a.status === 200, `Supabase address and publishable key${a.status === 200 ? "" : `: ${why(a.status)}`}`); if (a.status !== 200) bad.push("NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
    say(b.status === 200, `Supabase secret key${b.status === 200 ? "" : `: ${why(b.status)}`}`); if (b.status !== 200) bad.push("SUPABASE_SECRET_KEY");
  }
  const claude = get("ANTHROPIC_API_KEY"), gemini = get("GEMINI_API_KEY"), groq = get("GROQ_API_KEY");
  if (!claude && !gemini) { say(false, `AI key: empty. Add ANTHROPIC_API_KEY or GEMINI_API_KEY${groq ? ". Groq alone works only on your computer, with npm run local" : ""}`); bad.push("AI"); }
  if (groq) { const r = await call("https://api.groq.com/openai/v1/models", { authorization: `Bearer ${groq}` }); say(r.status === 200, `Groq key${r.status === 200 ? "" : `: ${why(r.status)}`}`); }
  if (claude) { const r = await call("https://api.anthropic.com/v1/models?limit=1", { "x-api-key": claude, "anthropic-version": "2023-06-01" }); say(r.status === 200, `Claude key${r.status === 200 ? "" : `: ${why(r.status)}`}`); if (r.status !== 200) bad.push("AI"); }
  if (gemini) { const r = await call("https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", { "x-goog-api-key": gemini }); say(r.status === 200, `Gemini key${r.status === 200 ? "" : `: ${why(r.status)}`}`); if (r.status !== 200) bad.push("AI"); }
  return bad;
}
async function checkDatabase() {
  const url = get("NEXT_PUBLIC_SUPABASE_URL"), pub = get("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), secret = get("SUPABASE_SECRET_KEY");
  const bucket = await call(`${url}/storage/v1/bucket/photos`, { apikey: secret }), tables = await call(`${url}/rest/v1/photos?select=id&limit=1`, { apikey: pub });
  const made = bucket.status === 200 && tables.status !== 404 && tables.status !== 0;
  say(made, made ? "Database tables and photo storage" : "Database tables are not created yet");
  if (!made) return false;
  const closed = bucket.body?.public === false && (tables.status === 401 || tables.status === 403 || (tables.status === 200 && tables.body?.length === 0));
  say(closed, closed ? "Photos are closed to people who are not logged in" : "Photos may be open to strangers. Do not launch. Check the database rules");
  return closed;
}

console.log("\nBlifark AI setup\n");
async function askMissing() {
  for (const [k, f] of Object.entries(FIELDS)) while (!f.ok(get(k))) { const v = await ask(f.ask, f.secret); if (f.ok(v)) put(k, v); else console.log(`That does not look right. ${f.hint}`); }
  while (!get("ANTHROPIC_API_KEY") && !get("GEMINI_API_KEY")) {
    const v = await ask("One AI key: Claude (sk-ant-...) or Gemini. Hidden while you paste", true);
    if (v.length < 20 || /\s/.test(v) || /^sb_/.test(v)) console.log("That does not look like an AI key."); else put(v.startsWith("sk-ant-") ? "ANTHROPIC_API_KEY" : "GEMINI_API_KEY", v);
  }
}
let bad;
for (;;) {
  if (rl) await askMissing();
  console.log("Checking your keys"); bad = await checkKeys();
  if (!bad.length || !rl) break;
  const again = await ask("Press Enter to type the wrong ones again, or write stop"); if (/^s/i.test(again)) break;
  for (const k of new Set(bad.flatMap((b) => (b === "AI" ? ["ANTHROPIC_API_KEY", "GEMINI_API_KEY"] : [b])))) put(k, "");
}
rl?.close();
if (bad.length) { console.log(`\nFix these lines in ${FILE}, save it, and run this again.`); process.exit(1); }
let ready = await checkDatabase();
const ref = get("NEXT_PUBLIC_SUPABASE_URL").match(/^https:\/\/([a-z0-9]{20})\./)?.[1];
if (!ready && !checkOnly && ref) {
  const cli = (args, quiet) => spawnSync(`npx supabase ${args}`, { shell: true, stdio: quiet ? "ignore" : "inherit" }).status === 0;
  console.log("\nCreating the database. Your browser may open: log in to Supabase and allow it.");
  if ((cli("projects list", true) || cli("login")) && cli(`link --project-ref ${ref}`) && cli("db push --remote")) ready = await checkDatabase();
}
console.log(ready ? "\nEverything is ready. Start the app with: npm run dev" : "\nThe database is not ready. Read the message above and run this again.");
process.exit(ready ? 0 : 1);
