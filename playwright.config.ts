import { defineConfig } from "@playwright/test";
// Needs a local Supabase (npx supabase start). Only the paid AI service is replaced, by e2e/ai-server.mjs.
export default defineConfig({
  testDir: "e2e", timeout: 60_000, workers: 3, reporter: "list",
  use: { baseURL: "http://localhost:3100", channel: "chrome", viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, trace: "retain-on-failure" },
});
