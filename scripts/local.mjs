// Runs the app on this computer with the local Supabase, without any online account. Run: npm run local
// Finding things in photos by itself still needs an AI key in .env.local; marking them by hand does not.
import { execSync, spawn } from "node:child_process";
const env = Object.fromEntries(execSync("npx supabase status -o env", { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).split("\n").map((l) => l.match(/^(\w+)="?(.*?)"?\r?$/)).filter(Boolean).map((m) => [m[1], m[2]]));
const vars = { ...process.env, NEXT_PUBLIC_SUPABASE_URL: env.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.PUBLISHABLE_KEY, SUPABASE_SECRET_KEY: env.SECRET_KEY, NEXT_PUBLIC_SITE_URL: "http://localhost:3000" };
execSync("npx next build", { stdio: "inherit", env: vars });
spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3000", "-H", "127.0.0.1"], { stdio: "inherit", env: vars });
