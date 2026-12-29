import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
const at = (p: string) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({ root: at(".."), resolve: { alias: { "server-only": at("../tests/empty.ts"), "@": at("../src") } }, test: { include: ["scripts/accuracy.ts"], testTimeout: 1_800_000, disableConsoleIntercept: true } });
