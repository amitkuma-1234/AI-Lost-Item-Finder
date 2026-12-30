import { defineConfig } from "@playwright/test";
// Needs a local Supabase (npx supabase start). Only the paid AI service is replaced, by e2e/ai-server.mjs.
export default defineConfig({
  testDir: "e2e", timeout: 60_000, fullyParallel: true, workers: 2, reporter: "list",
  use: { baseURL: "http://localhost:3187", channel: "chrome", colorScheme: "dark", timezoneId: "Asia/Kolkata", permissions: ["camera"],
    launchOptions: { args: ["--disable-gpu", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] }, actionTimeout: 15_000, viewport: { width: 412, height: 860 }, deviceScaleFactor: 2, trace: "retain-on-failure" },
});
