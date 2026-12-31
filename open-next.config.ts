import { defineCloudflareConfig } from "@opennextjs/cloudflare";

const config = { ...defineCloudflareConfig(), buildCommand: "npx next build" }; // not "npm run build", which would start itself again
export default config;
